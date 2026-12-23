from dataclasses import dataclass
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

INDIA = ZoneInfo("Asia/Kolkata")


@dataclass(frozen=True)
class MandiFreshness:
    status: str
    age_days: int | None


def assess_mandi_freshness(observation: datetime | None, *, now: datetime | None = None, max_age_days: int = 7) -> MandiFreshness:
    """Classify a market observation date; retrieval time is never substituted for it."""
    if observation is None or observation.year < 2000:
        return MandiFreshness("unknown", None)
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    # Mandi records carry a calendar date in India, so "today" is India's date.
    age = (now.astimezone(INDIA).date() - observation.date()).days
    if age < 0:
        return MandiFreshness("future", age)
    if age > max_age_days:
        return MandiFreshness("stale", age)
    return MandiFreshness("current", age)
