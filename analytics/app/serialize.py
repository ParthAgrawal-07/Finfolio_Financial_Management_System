"""Turn database rows into JSON-safe dicts.

Money and ratios come back from PostgreSQL as Decimal. They are sent as
strings so no precision is lost in transit, and the same conversion is used
for cached and uncached responses so clients always see one shape.
"""

from collections.abc import Iterable, Mapping
from datetime import date, datetime
from decimal import Decimal
from typing import Any

JsonRow = dict[str, Any]


def to_json_value(value: Any) -> Any:
    if isinstance(value, Decimal):
        return format(value, "f")
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return value


def to_json_rows(rows: Iterable[Mapping[str, Any]]) -> list[JsonRow]:
    return [{key: to_json_value(value) for key, value in row.items()} for row in rows]
