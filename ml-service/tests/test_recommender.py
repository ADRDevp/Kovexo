from fastapi.testclient import TestClient
from pytest import MonkeyPatch

from app import main as app_main
from app.database import normalize_postgres_dsn
from app.recommender import HybridRecommender
from app.schemas import (
    EventType,
    ProductRecord,
    RecommendationStrategy,
    UserEventRecord,
)


def _sample_catalog() -> list[ProductRecord]:
    return [
        ProductRecord(
            id="audio-1",
            name="Auriculares Studio ANC Pro",
            description="Auriculares inalámbricos estudio cancelación activa de ruido hi-fi",
            tags=["audio", "anc", "estudio", "wireless"],
            categoryName="Audio & Estudio",
            stock=15,
        ),
        ProductRecord(
            id="audio-2",
            name="Micrófono Dinámico Studio XLR",
            description="Micrófono profesional para grabación estudio podcast y streaming",
            tags=["audio", "estudio", "podcast", "xlr"],
            categoryName="Audio & Estudio",
            stock=12,
        ),
        ProductRecord(
            id="audio-3",
            name="Interfaz Audio USB Estudio 2x2",
            description="Interfaz de grabación estudio baja latencia previos hi-fi",
            tags=["audio", "estudio", "grabacion", "usb"],
            categoryName="Audio & Estudio",
            stock=10,
        ),
        ProductRecord(
            id="audio-new",
            name="Auriculares Monitor Estudio Hi-Fi",
            description="Auriculares estudio cableados precisión acústica hi-fi mezcla",
            tags=["audio", "estudio", "hi-fi", "mezcla"],
            categoryName="Audio & Estudio",
            stock=8,
        ),
        ProductRecord(
            id="gaming-1",
            name="Teclado Mecánico Esports RGB 75%",
            description="Teclado gaming switches táctiles aluminio baja latencia",
            tags=["gaming", "teclado", "esports", "rgb"],
            categoryName="Gaming & Setup",
            stock=20,
        ),
        ProductRecord(
            id="gaming-2",
            name="Mouse Ultraligero Esports 4K",
            description="Ratón gaming sensor óptico precisión competitiva esports",
            tags=["gaming", "mouse", "esports", "4k"],
            categoryName="Gaming & Setup",
            stock=18,
        ),
        ProductRecord(
            id="mobility-1",
            name="Mochila Tech Impermeable 24L",
            description="Mochila urbana viaje portátil acolchado nylon balístico",
            tags=["movilidad", "mochila", "viaje", "urbana"],
            categoryName="Movilidad Urbana",
            stock=25,
        ),
        ProductRecord(
            id="mobility-2",
            name="Power Bank Viaje 140W USB-C",
            description="Batería externa carga rápida cabina viaje movilidad urbana",
            tags=["movilidad", "bateria", "viaje", "usb-c"],
            categoryName="Movilidad Urbana",
            stock=30,
        ),
    ]


def _sample_events() -> list[UserEventRecord]:
    return [
        # Cluster Audio: u1 and u2 interact heavily with audio-1, audio-2, audio-3
        UserEventRecord(
            userId="u1", sessionId="s1", productId="audio-1", eventType=EventType.PURCHASE
        ),
        UserEventRecord(
            userId="u1", sessionId="s1", productId="audio-2", eventType=EventType.PURCHASE
        ),
        UserEventRecord(
            userId="u1", sessionId="s1", productId="audio-3", eventType=EventType.ADD_TO_CART
        ),
        UserEventRecord(
            userId="u2", sessionId="s2", productId="audio-1", eventType=EventType.VIEW
        ),
        UserEventRecord(
            userId="u2", sessionId="s2", productId="audio-2", eventType=EventType.PURCHASE
        ),
        UserEventRecord(
            userId="u2", sessionId="s2", productId="audio-3", eventType=EventType.PURCHASE
        ),
        # Target personalized user u3 (>= 3 interactions in Audio; bought audio-1)
        UserEventRecord(
            userId="u3", sessionId="s3", productId="audio-1", eventType=EventType.VIEW
        ),
        UserEventRecord(
            userId="u3", sessionId="s3", productId="audio-1", eventType=EventType.ADD_TO_CART
        ),
        UserEventRecord(
            userId="u3", sessionId="s3", productId="audio-1", eventType=EventType.PURCHASE
        ),
        # Sparse user u_sparse (< 3 interactions -> cold start)
        UserEventRecord(
            userId="u_sparse", sessionId="s4", productId="gaming-1", eventType=EventType.VIEW
        ),
        # Gaming cluster
        UserEventRecord(
            userId="u5", sessionId="s5", productId="gaming-1", eventType=EventType.PURCHASE
        ),
        UserEventRecord(
            userId="u5", sessionId="s5", productId="gaming-2", eventType=EventType.PURCHASE
        ),
        # Mobility cluster
        UserEventRecord(
            userId="u6", sessionId="s6", productId="mobility-1", eventType=EventType.PURCHASE
        ),
        UserEventRecord(
            userId="u6", sessionId="s6", productId="mobility-2", eventType=EventType.PURCHASE
        ),
    ]


def test_normalize_postgres_dsn_strips_prisma_schema_param() -> None:
    raw = "postgresql://postgres:postgres@localhost:5433/kovexo?schema=public"
    assert normalize_postgres_dsn(raw) == "postgresql://postgres:postgres@localhost:5433/kovexo"


def test_hybrid_similar_uses_collaborative_plus_tfidf_and_zero_history_falls_back_to_tfidf() -> (
    None
):
    model = HybridRecommender(model_version="2.0.0")
    metrics = model.fit(_sample_catalog(), _sample_events())

    assert metrics.num_products == 8
    assert metrics.num_interactions == len(_sample_events())
    assert 0.0 <= metrics.matrix_sparsity <= 1.0

    # audio-1 has collaborative history -> hybrid strategy favoring audio peers
    sim_audio = model.recommend_similar("audio-1", limit=3)
    assert sim_audio.strategy == RecommendationStrategy.COLLABORATIVE_HYBRID
    top_ids = [item.product_id for item in sim_audio.recommendations]
    assert "audio-1" not in top_ids
    assert set(top_ids[:2]).issubset({"audio-2", "audio-3", "audio-new"})
    assert any("Frecuentemente comprado" in item.reason for item in sim_audio.recommendations)

    # audio-new has ZERO interactions -> 100% TF-IDF content similarity recommends audio products
    sim_new = model.recommend_similar("audio-new", limit=3)
    assert sim_new.strategy == RecommendationStrategy.CONTENT_BASED
    new_top_ids = [item.product_id for item in sim_new.recommendations]
    assert all(pid.startswith("audio-") for pid in new_top_ids)
    assert all(
        item.reason == "Características y categoría similares" for item in sim_new.recommendations
    )


def test_personalized_recommendations_demote_purchased_and_contextualize_reason() -> None:
    model = HybridRecommender(model_version="2.0.0", min_user_interactions=3)
    model.fit(_sample_catalog(), _sample_events())

    response = model.recommend_for_user("u3", limit=4)
    recommended_ids = [item.product_id for item in response.recommendations]

    assert response.strategy == RecommendationStrategy.COLLABORATIVE_HYBRID
    # audio-2 / audio-3 / audio-new should rank ahead of already-purchased audio-1
    assert recommended_ids[0] in {"audio-2", "audio-3", "audio-new"}
    assert "audio-2" in recommended_ids[:2]
    assert "Auriculares Studio ANC Pro" in response.recommendations[0].reason


def test_cold_start_trending_enforces_category_diversity() -> None:
    catalog = _sample_catalog()
    model = HybridRecommender(model_version="2.0.0", min_user_interactions=3)
    model.fit(catalog, _sample_events())

    cat_by_id = {p.id: p.category_name for p in catalog}

    # Both brand-new user and sparse user (<3 interactions) receive COLD_START_TRENDING
    for uid in ("brand-new-user", "u_sparse"):
        response = model.recommend_for_user(uid, limit=3)
        assert response.strategy == RecommendationStrategy.COLD_START_TRENDING
        assert len(response.recommendations) == 3
        categories = {cat_by_id[item.product_id] for item in response.recommendations}
        # First 3 picks cover all 3 distinct categories via round-robin diversity
        assert len(categories) == 3


def test_fastapi_endpoints_health_train_and_recommendations(monkeypatch: MonkeyPatch) -> None:
    catalog = _sample_catalog()
    events = _sample_events()
    monkeypatch.setattr(app_main, "load_training_data", lambda: (catalog, events))

    with TestClient(app_main.app) as client:
        health_res = client.get("/health")
        assert health_res.status_code == 200
        health_json = health_res.json()
        assert health_json["status"] == "ok"
        assert health_json["isTrained"] is True
        assert health_json["numProducts"] == len(catalog)
        assert health_json["numInteractions"] == len(events)
        assert health_json["trainedAt"] is not None

        train_res = client.post("/train")
        assert train_res.status_code == 200
        train_json = train_res.json()
        assert train_json["numProducts"] == len(catalog)
        assert train_json["numInteractions"] == len(events)
        assert train_json["numUsers"] == 6
        assert "matrixSparsity" in train_json
        assert "trainingDurationMs" in train_json

        user_res = client.get("/recommendations/user/u3?limit=4")
        assert user_res.status_code == 200
        user_json = user_res.json()
        assert user_json["strategy"] == "COLLABORATIVE_HYBRID"
        assert len(user_json["recommendations"]) == 4
        assert "productId" in user_json["recommendations"][0]

        sim_res = client.get("/recommendations/similar/audio-1?limit=3")
        assert sim_res.status_code == 200
        sim_json = sim_res.json()
        assert sim_json["strategy"] == "COLLABORATIVE_HYBRID"
        assert len(sim_json["recommendations"]) == 3

        not_found_res = client.get("/recommendations/similar/non-existent-id?limit=3")
        assert not_found_res.status_code == 404
