"""Health measures the user chooses to track (resting heart rate, sleep, steps, anything else) and their readings."""
from __future__ import annotations

import re
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.training import HealthMeasure, MeasureEntry
from app.utils.clock import local_today

# Quick picks. Ranges catch typos (a heart rate of 650), not medical judgement.
PRESETS = [
    {"key": "resting_hr", "name": "Resting heart rate", "unit": "bpm", "better": "down", "min": 25, "max": 220},
    {"key": "sleep", "name": "Sleep", "unit": "h", "better": "up", "min": 0, "max": 24},
    {"key": "steps", "name": "Steps", "unit": "steps", "better": "up", "min": 0, "max": 150000},
    {"key": "body_fat", "name": "Body fat", "unit": "%", "better": "down", "min": 2, "max": 70},
    {"key": "glucose", "name": "Fasting blood sugar", "unit": "mg/dL", "better": "none", "min": 20, "max": 600},
    {"key": "bp_sys", "name": "Blood pressure (top number)", "unit": "mmHg", "better": "none", "min": 60, "max": 260},
    {"key": "bp_dia", "name": "Blood pressure (bottom number)", "unit": "mmHg", "better": "none", "min": 30, "max": 160},
    {"key": "energy", "name": "Energy (1–10)", "unit": "/10", "better": "up", "min": 1, "max": 10},
]
_LIMITS = {p["name"].lower(): (p["min"], p["max"]) for p in PRESETS}
MAX_MEASURES, MAX_ENTRIES = 20, 3000
RANGES = {"1m": 31, "3m": 92, "6m": 183, "1y": 366, "all": None}


class MeasureError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status, self.message = status, message


def _clean(text: str, n: int) -> str:
    return re.sub(r"\s+", " ", text or "").strip()[:n]


def list_measures(db: Session, user_id: int) -> list[HealthMeasure]:
    return list(db.scalars(select(HealthMeasure).where(HealthMeasure.user_id == user_id).order_by(HealthMeasure.id)))


def own(db: Session, user_id: int, mid: int) -> HealthMeasure:
    m = db.get(HealthMeasure, mid)
    if not m or m.user_id != user_id:
        raise MeasureError(404, "Measure not found.")
    return m


def _check(db: Session, user_id: int, name: str, unit: str, better: str, skip: int | None = None) -> tuple[str, str, str]:
    name, unit = _clean(name, 40), _clean(unit, 12)
    if len(name) < 2:
        raise MeasureError(422, "Give the measure a name.")
    if better not in ("up", "down", "none"):
        better = "none"
    q = select(HealthMeasure.id).where(HealthMeasure.user_id == user_id, func.lower(HealthMeasure.name) == name.lower())
    if skip:
        q = q.where(HealthMeasure.id != skip)
    if db.scalar(q):
        raise MeasureError(409, f"You're already tracking {name}.")
    return name, unit, better


def add(db: Session, user_id: int, name: str, unit: str, better: str) -> HealthMeasure:
    if len(list_measures(db, user_id)) >= MAX_MEASURES:
        raise MeasureError(422, f"You can track up to {MAX_MEASURES} measures. Remove one you no longer use.")
    name, unit, better = _check(db, user_id, name, unit, better)
    m = HealthMeasure(user_id=user_id, name=name, unit=unit, better=better)
    db.add(m)
    db.commit()
    return m


def edit(db: Session, user_id: int, mid: int, name: str, unit: str, better: str) -> HealthMeasure:
    m = own(db, user_id, mid)
    m.name, m.unit, m.better = _check(db, user_id, name, unit, better, skip=mid)
    db.commit()
    return m


def remove(db: Session, user_id: int, mid: int) -> None:
    db.delete(own(db, user_id, mid))
    db.commit()


def log(db: Session, user_id: int, mid: int, value: float, on: date | None = None) -> MeasureEntry:
    m = own(db, user_id, mid)
    on = on or local_today()
    if on > local_today():
        raise MeasureError(422, "That date is in the future.")
    if on < local_today() - timedelta(days=3650):
        raise MeasureError(422, "That date is more than 10 years ago.")
    lo, hi = _LIMITS.get(m.name.lower(), (-1_000_000, 1_000_000))
    if not lo <= value <= hi:
        raise MeasureError(422, f"{m.name} is usually between {lo:g} and {hi:g}{' ' + m.unit if m.unit else ''}. Check the number.")
    if db.scalar(select(func.count(MeasureEntry.id)).where(MeasureEntry.measure_id == m.id)) >= MAX_ENTRIES:
        raise MeasureError(422, "This measure is full. Delete some old readings first.")
    e = MeasureEntry(measure_id=m.id, user_id=user_id, recorded_on=on, value=round(float(value), 2))
    db.add(e)
    db.commit()
    return e


def delete_entry(db: Session, user_id: int, mid: int, eid: int) -> None:
    own(db, user_id, mid)
    e = db.get(MeasureEntry, eid)
    if not e or e.measure_id != mid:
        raise MeasureError(404, "Reading not found.")
    db.delete(e)
    db.commit()


def _entries(db: Session, mid: int, since: date | None = None) -> list[MeasureEntry]:
    q = select(MeasureEntry).where(MeasureEntry.measure_id == mid)
    if since:
        q = q.where(MeasureEntry.recorded_on >= since)
    return list(db.scalars(q.order_by(MeasureEntry.recorded_on, MeasureEntry.id)))


def summary(db: Session, m: HealthMeasure) -> dict:
    """The measure with its latest reading, the 30-day change and a small trend line."""
    rows = _entries(db, m.id)
    latest = rows[-1] if rows else None
    cut = local_today() - timedelta(days=30)
    older = [r for r in rows if r.recorded_on <= cut]
    base = older[-1] if older else (rows[0] if len(rows) > 1 else None)
    change = round(latest.value - base.value, 2) if latest and base and base is not latest else None
    trend = "flat" if change is None or abs(change) < 1e-9 else ("up" if change > 0 else "down")
    good = None if m.better == "none" or trend == "flat" else trend == m.better
    spark = [r.value for r in rows if r.recorded_on > local_today() - timedelta(days=90)][-30:]
    return {"id": m.id, "name": m.name, "unit": m.unit, "better": m.better, "count": len(rows),
            "latest": {"value": latest.value, "on": latest.recorded_on.isoformat()} if latest else None,
            "change_30d": change, "trend": trend, "good": good, "spark": spark}


def detail(db: Session, user_id: int, mid: int, rng: str = "3m") -> dict:
    m = own(db, user_id, mid)
    days = RANGES.get(rng, 92)
    rows = _entries(db, m.id, local_today() - timedelta(days=days) if days else None)
    values = [r.value for r in rows]
    return {**summary(db, m), "range": rng if rng in RANGES else "3m",
            "points": [{"id": r.id, "date": r.recorded_on.isoformat(), "value": r.value} for r in rows],
            "stats": {"min": min(values), "max": max(values), "average": round(sum(values) / len(values), 1)} if values else None}


def export_rows(db: Session, user_id: int) -> list[dict]:
    return [{"name": m.name, "unit": m.unit, "readings": [{"date": r.recorded_on.isoformat(), "value": r.value} for r in _entries(db, m.id)]}
            for m in list_measures(db, user_id)]
