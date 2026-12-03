"""The user's own exercises and routines.

A custom exercise gets the id "c<id>" inside workouts, so logged sets, lift charts, records and the muscle map
treat it exactly like a library exercise. A routine stores each exercise's id plus a copy of its name and muscles,
so it still works if a custom exercise is later deleted; renames show up because names are refreshed on read.
"""
from __future__ import annotations

import re

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.exercises import EXERCISES
from app.models._mixins import utcnow
from app.models.training import CustomExercise, Routine
from app.models.workout import WorkoutSession
from app.services.muscle_service import MUSCLES, sets_done

LIB = {e["id"]: e for e in EXERCISES}
TARGETS = MUSCLES + ["cardio"]  # what a custom exercise can work (cardio stays off the muscle map)
KINDS = ("weighted", "bodyweight", "timed")
GEAR = ("barbell", "dumbbells", "kettlebell", "machines", "cables", "bands", "bodyweight")
MAX_CUSTOM, MAX_ROUTINES, MAX_IN_ROUTINE = 100, 50, 20


class RoutineError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status, self.message = status, message


def _clean(text: str, n: int) -> str:
    return re.sub(r"\s+", " ", text or "").strip()[:n]


# ---------- custom exercises ----------

def custom_id(c: CustomExercise) -> str:
    return f"c{c.id}"


def custom_out(c: CustomExercise) -> dict:
    return {"id": c.id, "exercise_id": custom_id(c), "name": c.name, "muscle": c.muscle, "secondary": c.secondary or [],
            "kind": c.kind, "equipment": c.equipment or [], "notes": c.notes, "custom": True}


def list_custom(db: Session, user_id: int) -> list[CustomExercise]:
    return list(db.scalars(select(CustomExercise).where(CustomExercise.user_id == user_id).order_by(func.lower(CustomExercise.name))))


def _check_custom(db: Session, user_id: int, name: str, muscle: str, secondary: list[str], kind: str,
                  equipment: list[str], skip: int | None = None) -> tuple[str, list[str], list[str]]:
    name = _clean(name, 80)
    if len(name) < 2:
        raise RoutineError(422, "Give the exercise a name.")
    if muscle not in TARGETS:
        raise RoutineError(422, "Pick the main muscle it works.")
    if kind not in KINDS:
        raise RoutineError(422, "Pick how you log it: weight and reps, reps only, or time.")
    q = select(CustomExercise.id).where(CustomExercise.user_id == user_id, func.lower(CustomExercise.name) == name.lower())
    if skip:
        q = q.where(CustomExercise.id != skip)
    if db.scalar(q) or any(e["name"].lower() == name.lower() for e in EXERCISES):
        raise RoutineError(409, f"There's already an exercise called {name}.")
    helpers = [m for m in dict.fromkeys(secondary or []) if m in MUSCLES and m != muscle][:3]
    if kind == "weighted":
        gear = [g for g in dict.fromkeys(equipment or []) if g in GEAR and g != "bodyweight"] or ["machines"]
    else:
        gear = ["bodyweight"]
    return name, helpers, gear


def add_custom(db: Session, user_id: int, name: str, muscle: str, secondary: list[str], kind: str,
               equipment: list[str], notes: str | None) -> CustomExercise:
    if len(list_custom(db, user_id)) >= MAX_CUSTOM:
        raise RoutineError(422, f"You can keep up to {MAX_CUSTOM} of your own exercises. Delete one you no longer use.")
    name, helpers, gear = _check_custom(db, user_id, name, muscle, secondary, kind, equipment)
    c = CustomExercise(user_id=user_id, name=name, muscle=muscle, secondary=helpers, kind=kind, equipment=gear,
                       notes=_clean(notes or "", 500) or None)
    db.add(c)
    db.commit()
    return c


def _own_custom(db: Session, user_id: int, cid: int) -> CustomExercise:
    c = db.get(CustomExercise, cid)
    if not c or c.user_id != user_id:
        raise RoutineError(404, "Exercise not found.")
    return c


def edit_custom(db: Session, user_id: int, cid: int, name: str, muscle: str, secondary: list[str], kind: str,
                equipment: list[str], notes: str | None) -> CustomExercise:
    c = _own_custom(db, user_id, cid)
    name, helpers, gear = _check_custom(db, user_id, name, muscle, secondary, kind, equipment, skip=cid)
    c.name, c.muscle, c.secondary, c.kind, c.equipment = name, muscle, helpers, kind, gear
    c.notes = _clean(notes or "", 500) or None
    db.commit()
    return c


def delete_custom(db: Session, user_id: int, cid: int) -> None:
    """Past workouts and routines keep their copy of the exercise, so history is never lost."""
    db.delete(_own_custom(db, user_id, cid))
    db.commit()


# ---------- the exercise picker ----------

def catalogue(db: Session, user_id: int) -> list[dict]:
    """Everything a routine can use: the user's own exercises first, then the library."""
    mine = [custom_out(c) for c in list_custom(db, user_id)]
    lib = [{"exercise_id": e["id"], "name": e["name"], "muscle": e["muscle"], "secondary": e["secondary"],
            "kind": "timed" if e["id"] in ("plank", "side_plank") or e["type"] == "conditioning"
            else "bodyweight" if e["equipment"] == ["bodyweight"] or e["equipment"] == ["pullup_bar"] else "weighted",
            "equipment": e["equipment"], "custom": False} for e in sorted(EXERCISES, key=lambda x: x["name"])]
    return mine + lib


def _source(db: Session, user_id: int, exercise_id: str) -> dict | None:
    if exercise_id in LIB:
        e = LIB[exercise_id]
        return {"exercise_id": e["id"], "name": e["name"], "muscle": e["muscle"], "secondary": e["secondary"],
                "equipment": e["equipment"], "instructions": e["instructions"], "custom": False,
                "timed": e["id"] in ("plank", "side_plank") or e["type"] == "conditioning"}
    m = re.fullmatch(r"c(\d+)", exercise_id or "")
    if m:
        c = db.get(CustomExercise, int(m.group(1)))
        if c and c.user_id == user_id:
            return {"exercise_id": custom_id(c), "name": c.name, "muscle": c.muscle, "secondary": c.secondary or [],
                    "equipment": c.equipment or [], "instructions": c.notes or "Your own exercise.", "custom": True,
                    "timed": c.kind == "timed"}
    return None


# ---------- routines ----------

def _reps(text: str, timed: bool) -> str:
    r = _clean(str(text or ""), 12).replace("-", "–")
    if not r:
        r = "30 sec" if timed else "8–12"
    if timed and "sec" not in r.lower():
        r = f"{r} sec"
    if not timed:
        r = re.sub(r"\s*sec\w*", "", r, flags=re.I) or "8–12"
    return r


def _build_items(db: Session, user_id: int, items: list[dict]) -> list[dict]:
    if not items:
        raise RoutineError(422, "Add at least one exercise.")
    if len(items) > MAX_IN_ROUTINE:
        raise RoutineError(422, f"A routine can have up to {MAX_IN_ROUTINE} exercises.")
    out = []
    for it in items:
        src = _source(db, user_id, str(it.get("exercise_id") or ""))
        if not src:
            raise RoutineError(422, "One of the exercises no longer exists. Remove it and try again.")
        sets = it.get("sets")
        rest = it.get("rest_seconds")
        out.append({"exercise_id": src["exercise_id"], "name": src["name"], "muscle": src["muscle"], "secondary": src["secondary"],
                    "custom": src["custom"], "timed": src["timed"],
                    "sets": int(sets) if isinstance(sets, (int, float)) and 1 <= sets <= 10 else 3,
                    "reps": _reps(it.get("reps", ""), src["timed"]),
                    "rest_seconds": int(rest) if isinstance(rest, (int, float)) and 0 <= rest <= 600 else 90,
                    "superset_next": bool(it.get("superset_next"))})
    if out:
        out[-1]["superset_next"] = False  # the last exercise has nothing after it to pair with
    return out


def _fresh(db: Session, user_id: int, items: list[dict]) -> list[dict]:
    """Routine items with names and muscles from the current exercise, falling back to the stored copy."""
    out = []
    for it in items or []:
        src = _source(db, user_id, str(it.get("exercise_id") or ""))
        out.append({**it, **({k: src[k] for k in ("name", "muscle", "secondary")} if src else {}), "missing": src is None})
    return out


def routine_out(db: Session, r: Routine) -> dict:
    items = _fresh(db, r.user_id, r.exercises)
    return {"id": r.id, "name": r.name, "exercises": items, "muscles": list(dict.fromkeys(i["muscle"] for i in items)),
            "sets": sum(i["sets"] for i in items),
            "minutes": estimate_minutes(items),
            "last_used_at": r.last_used_at.isoformat(timespec="minutes") + "Z" if r.last_used_at else None,
            "created_at": r.created_at.isoformat() if r.created_at else None}


def estimate_minutes(items: list[dict]) -> int:
    """About 45 seconds a set plus the rest after it, and a minute to set up each exercise."""
    secs = sum(i["sets"] * (45 + i["rest_seconds"]) + 60 for i in items)
    return max(5, round(secs / 60 / 5) * 5)


def list_routines(db: Session, user_id: int) -> list[Routine]:
    rows = db.scalars(select(Routine).where(Routine.user_id == user_id))
    return sorted(rows, key=lambda r: (r.last_used_at or r.created_at), reverse=True)


def _check_name(db: Session, user_id: int, name: str, skip: int | None = None) -> str:
    name = _clean(name, 80)
    if not name:
        raise RoutineError(422, "Give the routine a name.")
    q = select(Routine.id).where(Routine.user_id == user_id, func.lower(Routine.name) == name.lower())
    if skip:
        q = q.where(Routine.id != skip)
    if db.scalar(q):
        raise RoutineError(409, f"You already have a routine called {name}.")
    return name


def create_routine(db: Session, user_id: int, name: str, items: list[dict]) -> Routine:
    if len(list_routines(db, user_id)) >= MAX_ROUTINES:
        raise RoutineError(422, f"You can keep up to {MAX_ROUTINES} routines. Delete one you no longer use.")
    r = Routine(user_id=user_id, name=_check_name(db, user_id, name), exercises=_build_items(db, user_id, items))
    db.add(r)
    db.commit()
    return r


def own_routine(db: Session, user_id: int, rid: int) -> Routine:
    r = db.get(Routine, rid)
    if not r or r.user_id != user_id:
        raise RoutineError(404, "Routine not found.")
    return r


def update_routine(db: Session, user_id: int, rid: int, name: str, items: list[dict]) -> Routine:
    r = own_routine(db, user_id, rid)
    r.name = _check_name(db, user_id, name, skip=rid)
    r.exercises = _build_items(db, user_id, items)
    db.commit()
    return r


def delete_routine(db: Session, user_id: int, rid: int) -> None:
    db.delete(own_routine(db, user_id, rid))
    db.commit()


def from_session(db: Session, user_id: int, sid: int, name: str | None) -> Routine:
    """Save a finished workout as a routine: the exercises that were done, with the number of sets done."""
    s = db.get(WorkoutSession, sid)
    if not s or s.user_id != user_id:
        raise RoutineError(404, "Workout not found.")
    items = []
    for ex in s.exercises or []:
        n = sets_done(ex)
        if n:
            items.append({"exercise_id": ex.get("exercise_id"), "sets": n, "reps": ex.get("reps", ""), "rest_seconds": ex.get("rest_seconds", 90),
                          "superset_next": bool(ex.get("superset_next"))})
    items = [i for i in items if _source(db, user_id, str(i["exercise_id"] or ""))]
    if not items:
        raise RoutineError(422, "Nothing was logged in that workout, so there's nothing to save.")
    base = _clean(name or s.name, 70) or "My routine"
    taken = {r.name.lower() for r in list_routines(db, user_id)}
    final, n = base, 2
    while final.lower() in taken:
        final, n = f"{base} ({n})", n + 1
    return create_routine(db, user_id, final, items)


def session_exercises(db: Session, r: Routine) -> list[dict]:
    """The routine as workout entries, the same shape the plan engine produces."""
    out = []
    for it in _fresh(db, r.user_id, r.exercises):
        src = _source(db, r.user_id, str(it.get("exercise_id") or "")) or {}
        out.append({"exercise_id": it["exercise_id"], "name": it["name"], "muscle": it["muscle"], "secondary": it.get("secondary", []),
                    "equipment": src.get("equipment") or (["bodyweight"] if it.get("timed") else ["machines"]),
                    "instructions": src.get("instructions") or "Your own exercise.", "image": f"muscle-{it['muscle']}",
                    "sets": it["sets"], "reps": it["reps"], "rest_seconds": it["rest_seconds"], "completed": False,
                    **({"superset_next": True} if it.get("superset_next") else {}),
                    **({"custom": True} if it.get("custom") else {})})
    r.last_used_at = utcnow()
    return out


def export_rows(db: Session, user_id: int) -> dict:
    return {"custom_exercises": [custom_out(c) for c in list_custom(db, user_id)],
            "routines": [{"name": r.name, "exercises": r.exercises} for r in list_routines(db, user_id)]}
