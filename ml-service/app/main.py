import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Query

from app.config import settings
from app.database import fetch_training_data
from app.recommender import HybridRecommender
from app.schemas import (
    HealthResponse,
    RecommendationResponse,
    TrainResponse,
)

logger = logging.getLogger("kovexo.ml")

load_training_data = fetch_training_data
recommender = HybridRecommender(
    model_version=settings.model_version,
    min_user_interactions=settings.min_user_interactions,
)


def train_from_database() -> TrainResponse:
    """Load active products and UserEvent rows from PostgreSQL and refit the hybrid engine."""
    products, events = load_training_data()
    return recommender.fit(products, events)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Train the hybrid recommender on startup when PostgreSQL is reachable."""
    try:
        metrics = train_from_database()
        logger.info(
            "Startup ML training complete: %d products, %d interactions, %.2f ms",
            metrics.num_products,
            metrics.num_interactions,
            metrics.training_duration_ms,
        )
    except Exception as exc:
        logger.warning(
            "Skipping startup ML training because PostgreSQL could not be queried: %s",
            exc,
        )
    yield


app = FastAPI(
    title="Kovexo ML Recommendation Service",
    version=settings.model_version,
    description="Hybrid collaborative filtering + TF-IDF recommendation engine for Kovexo.",
    lifespan=lifespan,
)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Return service liveness, model version, and active training counts."""
    return HealthResponse(
        service="kovexo-ml-service",
        status="ok",
        modelVersion=recommender.model_version,
        isTrained=recommender.is_trained,
        trainedAt=recommender.trained_at,
        numProducts=recommender.num_products,
        numInteractions=recommender.num_interactions,
    )


@app.post("/train", response_model=TrainResponse)
def train_model() -> TrainResponse:
    """Re-query PostgreSQL, rebuild collaborative + TF-IDF matrices, and return metrics."""
    try:
        return train_from_database()
    except Exception as exc:
        logger.exception("Failed to retrain ML model from PostgreSQL")
        raise HTTPException(
            status_code=503,
            detail=f"Failed to train model from database: {exc}",
        ) from exc


@app.get("/recommendations/user/{user_id}", response_model=RecommendationResponse)
def get_user_recommendations(
    user_id: str,
    limit: int = Query(default=settings.default_top_k, ge=1, le=50),
    top_k: int | None = Query(default=None, ge=1, le=50, alias="topK"),
    session_id: str | None = Query(default=None, alias="sessionId"),
) -> RecommendationResponse:
    """Return personalized hybrid recommendations or cold-start trending items."""
    effective_limit = top_k if top_k is not None else limit
    return recommender.recommend_for_user(
        user_id=user_id,
        limit=effective_limit,
        session_id=session_id,
    )


@app.get("/recommendations/similar/{product_id}", response_model=RecommendationResponse)
def get_similar_recommendations(
    product_id: str,
    limit: int = Query(default=settings.default_similar_limit, ge=1, le=50),
    top_k: int | None = Query(default=None, ge=1, le=50, alias="topK"),
) -> RecommendationResponse:
    """Return similar products using hybrid collaborative + TF-IDF similarity."""
    effective_limit = top_k if top_k is not None else limit
    try:
        return recommender.recommend_similar(product_id=product_id, limit=effective_limit)
    except KeyError as exc:
        raise HTTPException(
            status_code=404,
            detail=f"Product '{product_id}' not found in active catalog",
        ) from exc
