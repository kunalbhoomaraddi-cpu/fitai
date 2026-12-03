"""Intermittent fasting: start and end fasts, fix their times, and see how they went.

Times are stored as naive UTC. A fast's goal is 10 to 24 hours (FitAI doesn't coach longer fasts),
and fasts can't overlap, so the history stays honest."""
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Fast

MIN_GOAL_H, MAX_GOAL_H = 10, 24
BACKDATE_LIMIT = timedelta(hours=36)  # "I started earlier" can go back this far
MAX_LENGTH = timedelta(hours=72)      # anything longer is almost certainly a forgotten timer
MIN_KEEP = timedelta(minutes=5)   # shorter than this and "End fast" cancels instead
HISTORY = 30


class FastError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def to_utc(t: datetime | None) -> datetime | None:
    """Accept times with or without a zone; store naive UTC."""
    if t is None:
        return None
    return t.astimezone(UTC).replace(tzinfo=None) if t.tzinfo else t


def iso(t: datetime | None) -> str | None:
    return t.isoformat(timespec="seconds") + "Z" if t else None


def hours(f: Fast, at: datetime | None = None) -> float:
    end = f.ended_at or at or now()
    return round(max(0.0, (end - f.started_at).total_seconds() / 3600), 2)


def out(f: Fast) -> dict:
    h = hours(f)
    return {"id": f.id, "started_at": iso(f.started_at), "ended_at": iso(f.ended_at), "target_hours": f.target_hours,
            "goal_at": iso(f.started_at + timedelta(hours=f.target_hours)), "hours": h,
            "goal_met": h >= f.target_hours, "active": f.ended_at is None}


def active(db: Session, user_id: int) -> Fast | None:
    return db.scalar(select(Fast).where(Fast.user_id == user_id, Fast.ended_at.is_(None)).order_by(Fast.id.desc()))


def _overlaps(db: Session, user_id: int, start: datetime, end: datetime | None, skip: int | None = None) -> bool:
    end = end or now()
    for f in db.scalars(select(Fast).where(Fast.user_id == user_id, Fast.id != (skip or -1))):
        f_end = f.ended_at or now()
        if start < f_end and f.started_at < end:
            return True
    return False


def _check_goal(h: int) -> None:
    if not MIN_GOAL_H <= h <= MAX_GOAL_H:
        raise FastError(422, f"Choose a goal between {MIN_GOAL_H} and {MAX_GOAL_H} hours.")


def start(db: Session, user_id: int, target_hours: int, started_at: datetime | None = None) -> Fast:
    _check_goal(target_hours)
    if active(db, user_id):
        raise FastError(409, "You're already fasting. End that fast first.")
    t = to_utc(started_at) or now()
    if t > now() + timedelta(minutes=1):
        raise FastError(422, "A fast can't start in the future.")
    if t < now() - BACKDATE_LIMIT:
        raise FastError(422, "That's more than 36 hours ago. Pick a later start time.")
    if _overlaps(db, user_id, t, None):
        raise FastError(422, "That start time overlaps a fast you've already logged.")
    f = Fast(user_id=user_id, started_at=t, target_hours=target_hours)
    db.add(f)
    db.commit()
    db.refresh(f)
    return f


def end(db: Session, user_id: int, ended_at: datetime | None = None) -> Fast | None:
    f = active(db, user_id)
    if f is None:
        raise FastError(404, "You're not fasting right now.")
    t = to_utc(ended_at) or now()
    if ended_at is None and t - to_utc(f.started_at) < MIN_KEEP:
        # Ended moments after starting: almost always a mis-tap, so cancel it rather than log a 0-minute fast.
        db.delete(f)
        db.commit()
        return None
    _check_times(f.started_at, t)
    f.ended_at = t
    db.commit()
    return f


def _check_times(start_t: datetime, end_t: datetime | None) -> None:
    if start_t > now() + timedelta(minutes=1):
        raise FastError(422, "A fast can't start in the future.")
    if end_t is not None:
        if end_t > now() + timedelta(minutes=1):
            raise FastError(422, "A fast can't end in the future.")
        if end_t <= start_t:
            raise FastError(422, "The end has to be after the start.")
        if end_t - start_t > MAX_LENGTH:
            raise FastError(422, "That's longer than 72 hours. Check the times.")


def update(db: Session, user_id: int, fast_id: int, started_at: datetime | None = None,
           ended_at: datetime | None = None, target_hours: int | None = None) -> Fast:
    f = db.get(Fast, fast_id)
    if f is None or f.user_id != user_id:
        raise FastError(404, "Fast not found.")
    new_start = to_utc(started_at) or f.started_at
    new_end = to_utc(ended_at) if ended_at is not None else f.ended_at
    if target_hours is not None:
        _check_goal(target_hours)
        f.target_hours = target_hours
    _check_times(new_start, new_end)
    if _overlaps(db, user_id, new_start, new_end, skip=f.id):
        raise FastError(422, "Those times overlap another fast you've logged.")
    f.started_at, f.ended_at = new_start, new_end
    db.commit()
    return f


def delete(db: Session, user_id: int, fast_id: int) -> None:
    f = db.get(Fast, fast_id)
    if f is None or f.user_id != user_id:
        raise FastError(404, "Fast not found.")
    db.delete(f)
    db.commit()


def overview(db: Session, user_id: int) -> dict:
    a = active(db, user_id)
    done = list(db.scalars(select(Fast).where(Fast.user_id == user_id, Fast.ended_at.is_not(None))
                           .order_by(Fast.started_at.desc()).limit(HISTORY)))
    month = [f for f in done if f.ended_at >= now() - timedelta(days=30)]
    lengths = [hours(f) for f in done[:10]]
    return {"active": out(a) if a else None, "history": [out(f) for f in done],
            "stats": {"fasts_30d": len(month), "goals_met_30d": sum(hours(f) >= f.target_hours for f in month),
                      "longest_hours": max((hours(f) for f in done), default=0),
                      "average_hours": round(sum(lengths) / len(lengths), 1) if lengths else 0},
            "limits": {"min_goal": MIN_GOAL_H, "max_goal": MAX_GOAL_H}}


def export_rows(db: Session, user_id: int) -> list[dict]:
    return [out(f) for f in db.scalars(select(Fast).where(Fast.user_id == user_id).order_by(Fast.started_at))]
