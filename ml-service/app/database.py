from datetime import datetime
from typing import Any, cast
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import psycopg
from psycopg.rows import dict_row

from app.config import settings
from app.schemas import EventType, ProductRecord, UserEventRecord

PRODUCTS_QUERY = """
SELECT
    p."id",
    p."name",
    p."description",
    p."tags",
    p."stock",
    c."name" AS "categoryName"
FROM "Product" p
INNER JOIN "Category" c ON c."id" = p."categoryId"
WHERE p."isActive" = true AND p."stock" > 0
ORDER BY p."createdAt" DESC
"""

USER_EVENTS_QUERY = """
SELECT
    e."userId",
    e."sessionId",
    e."productId",
    e."eventType"::text AS "eventType",
    e."weight",
    e."createdAt"
FROM "UserEvent" e
ORDER BY e."createdAt" ASC
"""


def normalize_postgres_dsn(database_url: str) -> str:
    """Strip Prisma-only query parameters (such as ?schema=public) for libpq/psycopg."""
    parts = urlsplit(database_url)
    query_pairs = parse_qsl(parts.query, keep_blank_values=True)
    filtered_pairs: list[tuple[str, str]] = []
    schema_name: str | None = None

    for key, value in query_pairs:
        if key == "schema":
            schema_name = value
            continue
        filtered_pairs.append((key, value))

    if schema_name and schema_name != "public":
        filtered_pairs.append(("options", f"-csearch_path={schema_name},public"))

    return urlunsplit(
        (
            parts.scheme,
            parts.netloc,
            parts.path,
            urlencode(filtered_pairs),
            parts.fragment,
        )
    )


def fetch_training_data(
    database_url: str | None = None,
) -> tuple[list[ProductRecord], list[UserEventRecord]]:
    """Fetch active in-stock products and historical UserEvent interactions from PostgreSQL."""
    dsn = normalize_postgres_dsn(database_url or settings.database_url)

    with psycopg.connect(dsn, connect_timeout=5, row_factory=dict_row) as conn:
        with conn.cursor() as cur:
            cur.execute(PRODUCTS_QUERY)
            product_rows = cast(list[dict[str, Any]], cur.fetchall())  # type: ignore[redundant-cast]

            cur.execute(USER_EVENTS_QUERY)
            event_rows = cast(list[dict[str, Any]], cur.fetchall())  # type: ignore[redundant-cast]

    products: list[ProductRecord] = []
    for row in product_rows:
        raw_tags = row.get("tags")
        tags: list[str] = [str(tag) for tag in raw_tags] if isinstance(raw_tags, list) else []
        products.append(
            ProductRecord(
                id=str(row["id"]),
                name=str(row["name"]),
                description=str(row.get("description") or ""),
                tags=tags,
                categoryName=str(row["categoryName"]),
                stock=int(row["stock"]),
            )
        )

    events: list[UserEventRecord] = []
    for row in event_rows:
        raw_user_id = row.get("userId")
        raw_created_at = row.get("createdAt")
        created_at = raw_created_at if isinstance(raw_created_at, datetime) else None
        events.append(
            UserEventRecord(
                userId=str(raw_user_id) if raw_user_id is not None else None,
                sessionId=str(row.get("sessionId") or "anonymous"),
                productId=str(row["productId"]),
                eventType=EventType(str(row["eventType"])),
                weight=float(row["weight"]) if row.get("weight") is not None else None,
                createdAt=created_at,
            )
        )

    return products, events
