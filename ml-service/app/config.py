from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration for the Kovexo ML recommendation service."""

    model_config = SettingsConfigDict(env_file=".env", env_prefix="ML_", extra="ignore")

    database_url: str = Field(
        default="postgresql://postgres:postgres@localhost:5433/kovexo?schema=public",
        validation_alias=AliasChoices("DATABASE_URL", "ML_DATABASE_URL"),
    )
    host: str = "0.0.0.0"
    port: int = 8000
    default_top_k: int = 6
    default_similar_limit: int = 4
    min_user_interactions: int = 3
    model_version: str = "2.0.0"


settings = Settings()
