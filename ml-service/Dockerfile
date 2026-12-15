FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Install production runtime dependencies only
RUN pip install --upgrade pip && \
    pip install \
      "fastapi>=0.115.0" \
      "uvicorn[standard]>=0.32.0" \
      "pydantic>=2.10.0" \
      "pydantic-settings>=2.7.0" \
      "scikit-learn>=1.6.0" \
      "pandas>=2.2.3" \
      "numpy>=2.2.0" \
      "psycopg[binary]>=3.2.0"

COPY app ./app

RUN useradd --create-home --shell /bin/bash appuser && \
    chown -R appuser:appuser /app

USER appuser

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
