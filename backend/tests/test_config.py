import pytest
from sqlalchemy.engine import make_url

from app.core.config import Settings


def test_existing_access_gate_and_new_settings_precedence(monkeypatch):
    monkeypatch.delenv("ANVYRITH_API_KEY", raising=False)
    monkeypatch.delenv("ANVYRITH_API_URL", raising=False)
    monkeypatch.setenv("SHODH_API_KEY", "old-value")
    monkeypatch.setenv("SHODH_API_URL", "https://old.example")
    before = Settings(_env_file=None)
    assert before.anvyrith_api_key == "old-value"
    assert before.anvyrith_api_url == "https://old.example"
    monkeypatch.setenv("ANVYRITH_API_KEY", "new-value")
    monkeypatch.setenv("ANVYRITH_API_URL", "https://new.example")
    after = Settings(_env_file=None)
    assert after.anvyrith_api_key == "new-value"
    assert after.anvyrith_api_url == "https://new.example"


def test_database_url_is_built_with_escaped_password():
    settings = Settings(postgres_user="dev", postgres_password="p@ss:/#word", postgres_host="postgres")

    parsed = make_url(settings.database_url)

    assert parsed.username == "dev"
    assert parsed.password == "p@ss:/#word"
    assert parsed.host == "postgres"


def test_explicit_database_url_override_is_preserved():
    settings = Settings(database_url="postgresql+asyncpg://alice:secret@db.example:5432/research")

    assert settings.database_url == "postgresql+asyncpg://alice:secret@db.example:5432/research"


@pytest.mark.parametrize("url", [
    "postgres://alice:secret@db.example:5432/research",
    "postgresql://alice:secret@db.example:5432/research",
])
def test_hosted_postgres_urls_are_normalized_for_async_driver(url):
    settings = Settings(database_url=url)

    assert settings.database_url == "postgresql+asyncpg://alice:secret@db.example:5432/research"


@pytest.mark.parametrize(
    "override",
    [
        {"hybrid_alpha": -0.1},
        {"hybrid_alpha": 1.1},
        {"chunk_size": 0},
        {"chunk_overlap": -1},
        {"embed_batch_size": 0},
        {"max_upload_mb": 0},
    ],
)
def test_invalid_runtime_ranges_are_rejected(override):
    with pytest.raises(ValueError):
        Settings(**override)
