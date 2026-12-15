from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, Field


class EventType(StrEnum):
    """Supported interaction types matching @kovexo/shared UserEventType."""

    VIEW = "VIEW"
    ADD_TO_CART = "ADD_TO_CART"
    PURCHASE = "PURCHASE"


EVENT_WEIGHTS: dict[EventType, float] = {
    EventType.VIEW: 1.0,
    EventType.ADD_TO_CART: 3.0,
    EventType.PURCHASE: 5.0,
}


class RecommendationStrategy(StrEnum):
    """Strategy labels aligned with @kovexo/shared RecommendationStrategySchema."""

    COLLABORATIVE_HYBRID = "COLLABORATIVE_HYBRID"
    COLD_START_TRENDING = "COLD_START_TRENDING"
    CONTENT_BASED = "CONTENT_BASED"
    COLLABORATIVE_FILTERING = "COLLABORATIVE_FILTERING"
    POPULAR_FALLBACK = "POPULAR_FALLBACK"
    POPULARITY_FALLBACK = "POPULARITY_FALLBACK"
    CATEGORY_FALLBACK = "CATEGORY_FALLBACK"
    HYBRID = "HYBRID"


class ProductRecord(BaseModel):
    """Active in-stock product row extracted from PostgreSQL."""

    id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    description: str = ""
    tags: list[str] = Field(default_factory=list)
    category_name: str = Field(min_length=1, alias="categoryName")
    stock: int = Field(ge=0, default=1)

    model_config = {"populate_by_name": True}


class UserEventRecord(BaseModel):
    """Interaction row extracted from PostgreSQL UserEvent."""

    user_id: str | None = Field(default=None, alias="userId")
    session_id: str = Field(default="anonymous", min_length=1, alias="sessionId")
    product_id: str = Field(min_length=1, alias="productId")
    event_type: EventType = Field(alias="eventType")
    weight: float | None = Field(default=None, gt=0)
    created_at: datetime | None = Field(default=None, alias="createdAt")

    model_config = {"populate_by_name": True}


class TrainResponse(BaseModel):
    """Metrics snapshot returned after fitting collaborative + TF-IDF matrices."""

    model_version: str = Field(alias="modelVersion")
    num_users: int = Field(ge=0, alias="numUsers")
    num_products: int = Field(ge=0, alias="numProducts")
    num_interactions: int = Field(ge=0, alias="numInteractions")
    matrix_sparsity: float = Field(ge=0.0, le=1.0, alias="matrixSparsity")
    training_duration_ms: float = Field(ge=0.0, alias="trainingDurationMs")
    trained_at: datetime = Field(alias="trainedAt")

    model_config = {"populate_by_name": True}


class RecommendationItem(BaseModel):
    """Single recommended product with normalized confidence score and Spanish explanation."""

    product_id: str = Field(alias="productId")
    score: float = Field(ge=0.0)
    reason: str

    model_config = {"populate_by_name": True}


class RecommendationResponse(BaseModel):
    """Recommendation response aligned with @kovexo/shared RecommendationResponseDTO."""

    user_id: str | None = Field(default=None, alias="userId")
    session_id: str | None = Field(default=None, alias="sessionId")
    strategy: RecommendationStrategy
    model_version: str = Field(alias="modelVersion")
    generated_at: datetime = Field(alias="generatedAt")
    recommendations: list[RecommendationItem]

    model_config = {"populate_by_name": True}


class HealthResponse(BaseModel):
    """Health and readiness snapshot."""

    service: str
    status: str
    model_version: str = Field(alias="modelVersion")
    is_trained: bool = Field(alias="isTrained")
    trained_at: datetime | None = Field(default=None, alias="trainedAt")
    num_products: int = Field(ge=0, alias="numProducts")
    num_interactions: int = Field(ge=0, alias="numInteractions")

    model_config = {"populate_by_name": True}
