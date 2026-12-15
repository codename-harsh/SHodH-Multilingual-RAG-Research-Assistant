from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str
    postgres_user: str = "anvyrith"
    postgres_password: str = "anvyrith"
    postgres_host: str = "localhost"
    postgres_port: int = Field(default=5432, ge=1, le=65535)
    postgres_db: str = "anvyrith"
    redis_url: str = "redis://localhost:6379/0"
    qdrant_url: str = "http://localhost:6333"
    qdrant_api_key: str = ""
    qdrant_collection: str = "anvyrith_docs"
    cohere_api_key: str = ""
    cohere_embed_model: str = "embed-multilingual-v3.0"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.1-flash-lite"
    gemini_eval_model: str = "gemini-3.1-flash-lite"
    gemini_eval_embed_model: str = "models/gemini-embedding-001"
    # Existing environments must never silently lose their access gate.
    anvyrith_api_key: str = Field(
        default="", validation_alias=AliasChoices("anvyrith_api_key", "shodh_api_key")
    )
    anvyrith_api_url: str = Field(
        default="http://localhost:8000",
        validation_alias=AliasChoices("anvyrith_api_url", "shodh_api_url"),
    )
    chunk_size: int = Field(default=512, gt=0)
    chunk_overlap: int = Field(default=128, ge=0)
    embed_batch_size: int = Field(default=96, gt=0)
    hybrid_alpha: float = Field(default=0.7, ge=0.0, le=1.0)
    max_upload_mb: int = Field(default=25, gt=0)
    cors_origins: str = "http://localhost:3000"
    upload_storage_backend: Literal["local", "s3"] = "local"
    s3_bucket: str = ""
    s3_endpoint_url: str = ""
    s3_region: str = "auto"
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @model_validator(mode="before")
    @classmethod
    def resolve_database_url(cls, values):
        if not isinstance(values, dict):
            return values
        explicit_url = values.get("database_url")
        if explicit_url:
            if explicit_url.startswith("postgres://"):
                values["database_url"] = "postgresql+asyncpg://" + explicit_url[len("postgres://") :]
            elif explicit_url.startswith("postgresql://"):
                values["database_url"] = "postgresql+asyncpg://" + explicit_url[len("postgresql://") :]
            return values
        values["database_url"] = URL.create(
            "postgresql+asyncpg",
            username=values.get("postgres_user", "anvyrith"),
            password=values.get("postgres_password", "anvyrith"),
            host=values.get("postgres_host", "localhost"),
            port=int(values.get("postgres_port", 5432)),
            database=values.get("postgres_db", "anvyrith"),
        ).render_as_string(hide_password=False)
        return values

    @model_validator(mode="after")
    def validate_hosted_storage(self):
        if self.app_env.lower() in {"production", "prod"}:
            if self.upload_storage_backend == "s3" and not all(
                (self.s3_bucket, self.s3_access_key_id, self.s3_secret_access_key)
            ):
                raise ValueError("S3 bucket and credentials are required when S3 upload storage is enabled")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
