"""Repeat foods: things you eat on a schedule (morning chai, a daily protein shake) logged for you.

A repeat is made from a food you already logged. From then on, each chosen weekday gets one entry, added the next
time you open the app (going back up to 14 days, so a day you didn't open the app still counts). The day's entry is
an ordinary food entry: edit or delete it like any other; a deleted one is not added back.
"""
from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import FoodEntry, RepeatFood, RepeatLog
from app.utils.clock import local_today

CATCH_UP_DAYS = 14
MAX_REPEATS = 30
WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


class RepeatError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status, self.message = status, message


def _days(weekdays: list[int] | None) -> list[int]:
    days = sorted({int(d) for d in (weekdays if weekdays is not None else range(7)) if isinstance(d, int) and 0 <= d <= 6})
    if not days:
        raise RepeatError(422, "Pick at least one day.")
    return days


def out(r: RepeatFood) -> dict:
    return {"id": r.id, "meal": r.meal, "name": r.name, "quantity_g": r.quantity_g, "calories": r.calories,
            "protein_g": r.protein_g, "carbs_g": r.carbs_g, "fat_g": r.fat_g, "weekdays": r.weekdays,
            "days_text": "Every day" if len(r.weekdays) == 7 else ", ".join(WEEK[d] for d in r.weekdays),
            "start_on": r.start_on.isoformat(), "active": r.active}


def list_repeats(db: Session, user_id: int) -> list[RepeatFood]:
    return list(db.scalars(select(RepeatFood).where(RepeatFood.user_id == user_id).order_by(RepeatFood.id)))


def _own(db: Session, user_id: int, rid: int) -> RepeatFood:
    r = db.get(RepeatFood, rid)
    if not r or r.user_id != user_id:
        raise RepeatError(404, "Repeat not found.")
    return r


def create_from_entry(db: Session, user_id: int, entry_id: int, weekdays: list[int] | None = None) -> RepeatFood:
    e = db.get(FoodEntry, entry_id)
    if not e or e.user_id != user_id:
        raise RepeatError(404, "Food entry not found.")
    if len(list_repeats(db, user_id)) >= MAX_REPEATS:
        raise RepeatError(422, f"You can have up to {MAX_REPEATS} repeat foods. Stop one you no longer eat.")
    for r in list_repeats(db, user_id):
        if r.active and r.name.lower() == e.name.lower() and r.meal == e.meal:
            raise RepeatError(409, f"{e.name} already repeats at {e.meal}.")
    today = local_today()
    r = RepeatFood(user_id=user_id, meal=e.meal, name=e.name, quantity_g=e.quantity_g, calories=e.calories, protein_g=e.protein_g,
                   carbs_g=e.carbs_g, fat_g=e.fat_g, source_id=e.source_id, weekdays=_days(weekdays),
                   start_on=e.eaten_on if e.eaten_on >= today else today, active=True)
    db.add(r)
    db.flush()
    if e.eaten_on == r.start_on:  # the entry it came from is that day's copy
        db.add(RepeatLog(repeat_id=r.id, on_date=e.eaten_on, entry_id=e.id))
    db.commit()
    catch_up(db, user_id)
    return r


def update(db: Session, user_id: int, rid: int, weekdays: list[int] | None, active: bool | None) -> RepeatFood:
    r = _own(db, user_id, rid)
    if weekdays is not None:
        r.weekdays = _days(weekdays)
    if active is not None:
        if active and not r.active:
            r.start_on = max(r.start_on, local_today())  # restarting doesn't fill in the days it was paused
        r.active = active
    db.commit()
    return r


def delete(db: Session, user_id: int, rid: int) -> None:
    """Stops the repeat. Foods it already logged stay in your log."""
    db.delete(_own(db, user_id, rid))
    db.commit()


def catch_up(db: Session, user_id: int, today: date | None = None) -> int:
    """Add any repeat foods due from the last 14 days up to today. Returns how many entries were added."""
    today = today or local_today()
    try:
        return _catch_up(db, user_id, today)
    except IntegrityError:
        # Two requests at once (the food log loads today and yesterday together): the other one already added
        # these days. Undo this attempt; nothing is lost or doubled.
        db.rollback()
        return 0


def _catch_up(db: Session, user_id: int, today: date) -> int:
    added = 0
    for r in list_repeats(db, user_id):
        if not r.active:
            continue
        done = set(db.scalars(select(RepeatLog.on_date).where(RepeatLog.repeat_id == r.id, RepeatLog.on_date >= today - timedelta(days=CATCH_UP_DAYS))))
        d = max(r.start_on, today - timedelta(days=CATCH_UP_DAYS - 1))
        while d <= today:
            if d.weekday() in r.weekdays and d not in done:
                e = FoodEntry(user_id=user_id, eaten_on=d, meal=r.meal, name=r.name, quantity_g=r.quantity_g, calories=r.calories,
                              protein_g=r.protein_g, carbs_g=r.carbs_g, fat_g=r.fat_g, source="repeat", source_id=r.source_id)
                db.add(e)
                db.flush()
                db.add(RepeatLog(repeat_id=r.id, on_date=d, entry_id=e.id))
                added += 1
            d += timedelta(days=1)
    if added:
        db.commit()
    return added


def entry_repeats(db: Session, user_id: int, d: date) -> dict[int, int]:
    """For a day's log: which entries came from (or started) a repeat, as {entry_id: repeat_id}."""
    rows = db.execute(select(RepeatLog.entry_id, RepeatLog.repeat_id).join(RepeatFood, RepeatFood.id == RepeatLog.repeat_id)
                      .where(RepeatFood.user_id == user_id, RepeatLog.on_date == d, RepeatLog.entry_id.is_not(None)))
    return {e: r for e, r in rows}


def export_rows(db: Session, user_id: int) -> list[dict]:
    return [out(r) for r in list_repeats(db, user_id)]
