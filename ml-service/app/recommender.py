from dataclasses import dataclass
from datetime import UTC, datetime
from threading import RLock
from time import perf_counter

import numpy as np
import pandas as pd
from numpy.typing import NDArray
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.config import settings
from app.schemas import (
    EVENT_WEIGHTS,
    EventType,
    ProductRecord,
    RecommendationItem,
    RecommendationResponse,
    RecommendationStrategy,
    TrainResponse,
    UserEventRecord,
)

COLLAB_WEIGHT = 0.70
CONTENT_WEIGHT = 0.30
PURCHASED_PENALTY = 0.10


@dataclass(frozen=True)
class _ModelSnapshot:
    """Immutable fitted state swapped atomically under RLock."""

    products: tuple[ProductRecord, ...]
    product_ids: tuple[str, ...]
    product_to_idx: dict[str, int]
    actor_to_idx: dict[str, int]
    actor_item_matrix: NDArray[np.float64]
    collab_sim: NDArray[np.float64]
    tfidf_sim: NDArray[np.float64]
    hybrid_sim: NDArray[np.float64]
    has_collab_history: NDArray[np.bool_]
    popularity_scores: NDArray[np.float64]
    user_interaction_counts: dict[str, int]
    user_purchased_indices: dict[str, frozenset[int]]
    user_top_category: dict[str, str]
    num_users: int
    num_interactions: int
    matrix_sparsity: float
    trained_at: datetime


class HybridRecommender:
    """Thread-safe hybrid recommender (item-item collaborative + TF-IDF content + cold start)."""

    def __init__(
        self,
        model_version: str = settings.model_version,
        min_user_interactions: int = settings.min_user_interactions,
    ) -> None:
        self.model_version = model_version
        self.min_user_interactions = min_user_interactions
        self._lock = RLock()
        self._snapshot: _ModelSnapshot | None = None

    @property
    def is_trained(self) -> bool:
        """Return True once the model has been fitted with at least one product."""
        with self._lock:
            return self._snapshot is not None and len(self._snapshot.product_ids) > 0

    @property
    def trained_at(self) -> datetime | None:
        """Return UTC timestamp of the last successful fit."""
        with self._lock:
            return self._snapshot.trained_at if self._snapshot is not None else None

    @property
    def num_products(self) -> int:
        """Return number of active indexed products."""
        with self._lock:
            return len(self._snapshot.product_ids) if self._snapshot is not None else 0

    @property
    def num_interactions(self) -> int:
        """Return number of processed interactions in the active snapshot."""
        with self._lock:
            return self._snapshot.num_interactions if self._snapshot is not None else 0

    @staticmethod
    def _actor_key(user_id: str | None, session_id: str) -> str:
        return f"user:{user_id}" if user_id else f"session:{session_id}"

    @staticmethod
    def _build_tfidf_similarity(products: list[ProductRecord]) -> NDArray[np.float64]:
        n_products = len(products)
        if n_products == 0:
            return np.zeros((0, 0), dtype=np.float64)

        corpus = [
            f"{p.name} {p.description} {' '.join(p.tags)} {p.category_name}".strip()
            for p in products
        ]
        try:
            vectorizer = TfidfVectorizer(lowercase=True, ngram_range=(1, 2), min_df=1)
            tfidf_matrix = vectorizer.fit_transform(corpus)
            tfidf_sim: NDArray[np.float64] = cosine_similarity(tfidf_matrix).astype(np.float64)
        except ValueError:
            tfidf_sim = np.zeros((n_products, n_products), dtype=np.float64)

        np.fill_diagonal(tfidf_sim, 0.0)
        return tfidf_sim

    def fit(
        self,
        products: list[ProductRecord],
        events: list[UserEventRecord],
    ) -> TrainResponse:
        """Compute collaborative + TF-IDF similarity matrices and swap model state atomically."""
        start_time = perf_counter()
        n_products = len(products)
        product_ids = tuple(p.id for p in products)
        product_to_idx = {p.id: idx for idx, p in enumerate(products)}

        tfidf_sim = self._build_tfidf_similarity(products)

        rows: list[dict[str, str | float]] = []
        user_interaction_counts: dict[str, int] = {}
        user_purchased_raw: dict[str, set[int]] = {}
        user_category_weights: dict[str, dict[str, float]] = {}
        distinct_user_ids: set[str] = set()

        for event in events:
            prod_idx = product_to_idx.get(event.product_id)
            if prod_idx is None:
                continue

            weight = float(
                event.weight if event.weight is not None else EVENT_WEIGHTS[event.event_type]
            )
            actor = self._actor_key(event.user_id, event.session_id)
            rows.append(
                {
                    "actor": actor,
                    "product_id": event.product_id,
                    "weight": weight,
                }
            )

            if event.user_id:
                distinct_user_ids.add(event.user_id)
                user_interaction_counts[event.user_id] = (
                    user_interaction_counts.get(event.user_id, 0) + 1
                )
                if event.event_type == EventType.PURCHASE:
                    if event.user_id not in user_purchased_raw:
                        user_purchased_raw[event.user_id] = set()
                    user_purchased_raw[event.user_id].add(prod_idx)

                cat_name = products[prod_idx].category_name
                if event.user_id not in user_category_weights:
                    user_category_weights[event.user_id] = {}
                cat_map = user_category_weights[event.user_id]
                cat_map[cat_name] = cat_map.get(cat_name, 0.0) + weight

        actor_to_idx: dict[str, int] = {}
        actor_item_matrix: NDArray[np.float64]
        collab_sim: NDArray[np.float64]
        popularity_scores: NDArray[np.float64]
        has_collab_history: NDArray[np.bool_]
        matrix_sparsity: float

        if rows and n_products > 0:
            df = pd.DataFrame(rows)
            pivot = df.pivot_table(
                index="actor",
                columns="product_id",
                values="weight",
                aggfunc="sum",
                fill_value=0.0,
            ).reindex(columns=list(product_ids), fill_value=0.0)

            actor_to_idx = {str(actor): idx for idx, actor in enumerate(pivot.index)}
            actor_item_matrix = pivot.to_numpy(dtype=np.float64)
            collab_sim = cosine_similarity(actor_item_matrix.T).astype(np.float64)
            np.fill_diagonal(collab_sim, 0.0)
            popularity_scores = actor_item_matrix.sum(axis=0).astype(np.float64)
            has_collab_history = (popularity_scores > 0.0) & (collab_sim.max(axis=1) > 0.0)

            total_cells = actor_item_matrix.size
            nonzero_cells = int(np.count_nonzero(actor_item_matrix))
            matrix_sparsity = (
                round(max(0.0, min(1.0, 1.0 - (nonzero_cells / total_cells))), 4)
                if total_cells > 0
                else 1.0
            )
        else:
            actor_item_matrix = np.zeros((0, n_products), dtype=np.float64)
            collab_sim = np.zeros((n_products, n_products), dtype=np.float64)
            popularity_scores = np.zeros((n_products,), dtype=np.float64)
            has_collab_history = np.zeros((n_products,), dtype=np.bool_)
            matrix_sparsity = 1.0

        hybrid_sim = np.zeros((n_products, n_products), dtype=np.float64)
        for i in range(n_products):
            if bool(has_collab_history[i]):
                hybrid_sim[i] = COLLAB_WEIGHT * collab_sim[i] + CONTENT_WEIGHT * tfidf_sim[i]
            else:
                hybrid_sim[i] = tfidf_sim[i]
        np.fill_diagonal(hybrid_sim, 0.0)

        user_top_category: dict[str, str] = {}
        for uid, cat_map in user_category_weights.items():
            if cat_map:
                user_top_category[uid] = max(cat_map.items(), key=lambda pair: pair[1])[0]

        user_purchased_indices: dict[str, frozenset[int]] = {
            uid: frozenset(indices) for uid, indices in user_purchased_raw.items()
        }
        num_users = len(distinct_user_ids) if distinct_user_ids else len(actor_to_idx)
        trained_at = datetime.now(UTC)

        snapshot = _ModelSnapshot(
            products=tuple(products),
            product_ids=product_ids,
            product_to_idx=product_to_idx,
            actor_to_idx=actor_to_idx,
            actor_item_matrix=actor_item_matrix,
            collab_sim=collab_sim,
            tfidf_sim=tfidf_sim,
            hybrid_sim=hybrid_sim,
            has_collab_history=has_collab_history,
            popularity_scores=popularity_scores,
            user_interaction_counts=user_interaction_counts,
            user_purchased_indices=user_purchased_indices,
            user_top_category=user_top_category,
            num_users=num_users,
            num_interactions=len(rows),
            matrix_sparsity=matrix_sparsity,
            trained_at=trained_at,
        )

        with self._lock:
            self._snapshot = snapshot

        duration_ms = round((perf_counter() - start_time) * 1000.0, 2)
        return TrainResponse(
            modelVersion=self.model_version,
            numUsers=num_users,
            numProducts=n_products,
            numInteractions=len(rows),
            matrixSparsity=matrix_sparsity,
            trainingDurationMs=duration_ms,
            trainedAt=trained_at,
        )

    def _get_snapshot(self) -> _ModelSnapshot | None:
        with self._lock:
            return self._snapshot

    def recommend_similar(
        self,
        product_id: str,
        *,
        limit: int = settings.default_similar_limit,
    ) -> RecommendationResponse:
        """Return top similar products blending 70% collaborative + 30% TF-IDF (or 100% TF-IDF)."""
        now = datetime.now(UTC)
        state = self._get_snapshot()

        if state is None or len(state.product_ids) == 0:
            return RecommendationResponse(
                userId=None,
                sessionId=None,
                strategy=RecommendationStrategy.CONTENT_BASED,
                modelVersion=self.model_version,
                generatedAt=now,
                recommendations=[],
            )

        anchor_idx = state.product_to_idx.get(product_id)
        if anchor_idx is None:
            raise KeyError(product_id)

        use_hybrid = bool(state.has_collab_history[anchor_idx])
        if use_hybrid:
            scores = (
                COLLAB_WEIGHT * state.collab_sim[anchor_idx]
                + CONTENT_WEIGHT * state.tfidf_sim[anchor_idx]
            )
            strategy = RecommendationStrategy.COLLABORATIVE_HYBRID
        else:
            scores = state.tfidf_sim[anchor_idx].copy()
            strategy = RecommendationStrategy.CONTENT_BASED

        candidate_indices = [idx for idx in range(len(state.product_ids)) if idx != anchor_idx]
        candidate_indices.sort(
            key=lambda idx: (float(scores[idx]), float(state.popularity_scores[idx])),
            reverse=True,
        )

        selected = candidate_indices[: max(0, limit)]
        max_score = float(scores[selected[0]]) if selected else 0.0

        recommendations: list[RecommendationItem] = []
        for idx in selected:
            raw_val = max(0.0, float(scores[idx]))
            normalized = round(raw_val / max_score, 4) if max_score > 0.0 else 0.0
            collab_val = float(state.collab_sim[anchor_idx, idx])
            if use_hybrid and collab_val >= 0.15:
                reason = "Frecuentemente comprado junto con este artículo"
            else:
                reason = "Características y categoría similares"

            recommendations.append(
                RecommendationItem(
                    productId=state.product_ids[idx],
                    score=normalized,
                    reason=reason,
                )
            )

        return RecommendationResponse(
            userId=None,
            sessionId=None,
            strategy=strategy,
            modelVersion=self.model_version,
            generatedAt=now,
            recommendations=recommendations,
        )

    def recommend_for_user(
        self,
        user_id: str,
        *,
        limit: int = settings.default_top_k,
        session_id: str | None = None,
    ) -> RecommendationResponse:
        """Return personalized hybrid recommendations or category-diverse cold-start trending."""
        now = datetime.now(UTC)
        state = self._get_snapshot()

        if state is None or len(state.product_ids) == 0 or limit <= 0:
            return RecommendationResponse(
                userId=user_id,
                sessionId=session_id,
                strategy=RecommendationStrategy.COLD_START_TRENDING,
                modelVersion=self.model_version,
                generatedAt=now,
                recommendations=[],
            )

        interaction_count = state.user_interaction_counts.get(user_id, 0)
        actor_idx = state.actor_to_idx.get(f"user:{user_id}")

        if interaction_count < self.min_user_interactions or actor_idx is None:
            return RecommendationResponse(
                userId=user_id,
                sessionId=session_id,
                strategy=RecommendationStrategy.COLD_START_TRENDING,
                modelVersion=self.model_version,
                generatedAt=now,
                recommendations=self._cold_start_trending(state, limit=limit),
            )

        user_vector = state.actor_item_matrix[actor_idx]
        contributions = state.hybrid_sim * user_vector[:, np.newaxis]
        raw_scores: NDArray[np.float64] = contributions.sum(axis=0).astype(np.float64)

        empty_purchased: frozenset[int] = frozenset()
        purchased_indices = state.user_purchased_indices.get(user_id, empty_purchased)
        for p_idx in purchased_indices:
            raw_scores[p_idx] *= PURCHASED_PENALTY

        max_score = float(np.max(raw_scores)) if raw_scores.size > 0 else 0.0
        if max_score <= 0.0:
            return RecommendationResponse(
                userId=user_id,
                sessionId=session_id,
                strategy=RecommendationStrategy.COLD_START_TRENDING,
                modelVersion=self.model_version,
                generatedAt=now,
                recommendations=self._cold_start_trending(state, limit=limit),
            )

        ranked_indices = sorted(
            range(len(state.product_ids)),
            key=lambda idx: (float(raw_scores[idx]), float(state.popularity_scores[idx])),
            reverse=True,
        )[:limit]

        top_category = state.user_top_category.get(user_id)
        recommendations: list[RecommendationItem] = []

        for idx in ranked_indices:
            normalized = round(max(0.0, float(raw_scores[idx])) / max_score, 4)
            col_contrib = contributions[:, idx]
            best_source_idx = int(np.argmax(col_contrib))
            if float(col_contrib[best_source_idx]) > 0.0:
                src = state.products[best_source_idx]
                reason = f"Porque te interesó {src.name} ({src.category_name})"
            elif top_category:
                reason = f"Recomendado por tu afinidad con {top_category}"
            else:
                reason = f"Destacado en {state.products[idx].category_name}"

            recommendations.append(
                RecommendationItem(
                    productId=state.product_ids[idx],
                    score=normalized,
                    reason=reason,
                )
            )

        return RecommendationResponse(
            userId=user_id,
            sessionId=session_id,
            strategy=RecommendationStrategy.COLLABORATIVE_HYBRID,
            modelVersion=self.model_version,
            generatedAt=now,
            recommendations=recommendations,
        )

    @staticmethod
    def _cold_start_trending(
        state: _ModelSnapshot,
        *,
        limit: int,
    ) -> list[RecommendationItem]:
        """Global weighted popularity ranking diversified round-robin across categories."""
        buckets: dict[str, list[int]] = {}
        for idx, product in enumerate(state.products):
            if product.category_name not in buckets:
                buckets[product.category_name] = []
            buckets[product.category_name].append(idx)

        for indices in buckets.values():
            indices.sort(key=lambda idx: float(state.popularity_scores[idx]), reverse=True)

        ordered_categories = sorted(
            buckets.keys(),
            key=lambda cat: float(state.popularity_scores[buckets[cat][0]]),
            reverse=True,
        )

        selected: list[int] = []
        round_idx = 0
        while len(selected) < limit:
            added_in_round = False
            for category in ordered_categories:
                cat_indices = buckets[category]
                if round_idx < len(cat_indices):
                    selected.append(cat_indices[round_idx])
                    added_in_round = True
                    if len(selected) >= limit:
                        break
            if not added_in_round:
                break
            round_idx += 1

        max_pop = (
            float(np.max(state.popularity_scores)) if state.popularity_scores.size > 0 else 0.0
        )
        recommendations: list[RecommendationItem] = []
        for rank, idx in enumerate(selected):
            pop = float(state.popularity_scores[idx])
            if max_pop > 0.0:
                score = round(max(0.05, pop / max_pop), 4)
            else:
                score = round(max(0.1, 1.0 - rank * 0.08), 4)
            recommendations.append(
                RecommendationItem(
                    productId=state.product_ids[idx],
                    score=score,
                    reason=f"Tendencia popular en {state.products[idx].category_name}",
                )
            )
        return recommendations
