"""Multi-week training blocks on top of a workout plan.

A block is 4, 6 or 8 weeks. Its last week (and week 4 of an 8-week block) is a deload: about half the sets at the
weights you already use, so fatigue drops while strength holds. The other weeks get a short focus for the week. The
weekly sets, reps and weight targets still come from the plan and from lift_service's double progression; the block
only adds structure and the deload. Weeks count from the start date in 7-day steps, so a missed workout doesn't move
the calendar.

Stored on WorkoutPlan.inputs["program"] as {weeks, start_on, deload_weeks}.
"""
from __future__ import annotations

from datetime import date, timedelta

LENGTHS: dict[int, list[int]] = {4: [4], 6: [6], 8: [4, 8]}

PHASES = {
    "settle": ("Find your weights", "Pick weights that leave 2 to 3 reps in the tank on every set. Note what you use."),
    "build": ("Build", "Follow the targets: add a rep or a little weight where it says so. Stop each set with 1 to 2 reps left."),
    "push": ("Push", "Last hard week before the deload. Try to beat last week's numbers on your main lifts."),
    "deload": ("Deload", "About half the sets at your usual weights. You should finish feeling fresh: this is when the work settles in."),
}


class ProgramError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status, self.message = status, message


def make(weeks: int, start: str, today: date) -> dict:
    if weeks not in LENGTHS:
        raise ProgramError(422, "A block is 4, 6 or 8 weeks.")
    start_on = today if start == "today" else today + timedelta(days=(7 - today.weekday()) % 7 or 7)
    return {"weeks": weeks, "start_on": start_on.isoformat(), "deload_weeks": LENGTHS[weeks]}


def phase_of(week: int, weeks: int, deloads: list[int]) -> str:
    if week in deloads:
        return "deload"
    if week == 1:
        return "settle"
    return "push" if week + 1 in deloads else "build"


def state(program: dict | None, today: date) -> dict | None:
    """Where the user is in the block today, and the whole schedule."""
    if not program:
        return None
    weeks, deloads = int(program["weeks"]), list(program["deload_weeks"])
    start_on = date.fromisoformat(program["start_on"])
    end_on = start_on + timedelta(days=7 * weeks - 1)
    schedule = []
    for w in range(1, weeks + 1):
        ph = phase_of(w, weeks, deloads)
        schedule.append({"week": w, "start_on": (start_on + timedelta(days=7 * (w - 1))).isoformat(), "phase": ph, "title": PHASES[ph][0]})
    days_in = (today - start_on).days
    if days_in < 0:
        status, week = "upcoming", None
    elif today > end_on:
        status, week = "finished", None
    else:
        status, week = "active", days_in // 7 + 1
    current = schedule[week - 1] if week else None
    nxt = next((s for s in schedule if s["phase"] == "deload" and (week is None or s["week"] >= week)), None) if status != "finished" else None
    return {
        "weeks": weeks, "start_on": start_on.isoformat(), "end_on": end_on.isoformat(), "deload_weeks": deloads,
        "status": status, "week": week, "starts_in": max(0, -days_in),
        "phase": current["phase"] if current else None,
        "title": current["title"] if current else None,
        "text": PHASES[current["phase"]][1] if current else None,
        "deload": bool(current and current["phase"] == "deload"),
        "next_deload_on": nxt["start_on"] if nxt and not (current and current["phase"] == "deload") else None,
        "schedule": schedule,
    }


def deload_exercise(e: dict) -> dict:
    """Half the working sets (at least 1); keep the weight, aim for the bottom of the rep range, no weight jumps."""
    sets = int(e.get("sets") or 3)
    e["planned_sets"] = sets
    e["sets"] = max(1, sets - sets // 2)
    e["deload"] = True
    t = e.get("target")
    if t:
        kg = t.get("last_kg") if t.get("action") == "add_weight" else t.get("kg")
        lo = t.get("reps")
        if t.get("action") in ("add_reps", "add_weight", "hold"):
            from app.services.lift_service import rep_range
            lo = rep_range(e.get("reps", ""))[0]
        elif t.get("action") in ("add_time", "harder"):
            lo = t.get("last_reps") or lo
        e["target"] = {**t, "action": "deload", "kg": kg, "reps": lo}
    return e
