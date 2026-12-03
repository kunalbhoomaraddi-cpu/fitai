"""Buddy challenges and the weekly leaderboard.

A challenge is a friendly competition over 1, 2 or 4 weeks on one workout number: workouts finished, sets done
(warm-ups don't count) or minutes trained. Like everything buddies see, it never touches food, weight or photos.
The creator's buddies can see and join it. Someone who has switched "Share my workouts" off still appears, but
their number stays hidden from others (they see their own).
"""
from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import BuddyChallenge, ChallengeMember, User, WorkoutSession
from app.services import buddy_service as bs
from app.services.muscle_service import sets_done
from app.utils.clock import local_today

METRICS = {"workouts": ("Most workouts", "workouts"), "sets": ("Most sets", "sets"), "minutes": ("Most minutes trained", "min")}
WEEKS = (1, 2, 4)
MAX_ACTIVE = 3          # challenges one person can be running at once
SHOW_FINISHED_DAYS = 14  # finished challenges stay visible this long, so everyone sees the result


class ChallengeError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status, self.message = status, message


def score(db: Session, u: User, metric: str, start: date, end: date) -> int:
    """The member's number between start and end, counted on their own clock."""
    tz = bs._their_tz(u)
    total = 0
    for s in db.scalars(select(WorkoutSession).where(WorkoutSession.user_id == u.id, WorkoutSession.status == "completed")):
        d = s.started_at.replace(tzinfo=UTC).astimezone(tz).date()
        if not start <= d <= end:
            continue
        if metric == "workouts":
            total += 1
        elif metric == "sets":
            total += sum(sets_done(ex) for ex in s.exercises or [] if isinstance(ex, dict))
        else:
            total += s.duration_minutes or 0
    return total


def status(c: BuddyChallenge, today: date) -> str:
    return "upcoming" if today < c.start_on else "finished" if today > c.end_on else "active"


def _members(db: Session, cid: int) -> list[User]:
    ids = db.scalars(select(ChallengeMember.user_id).where(ChallengeMember.challenge_id == cid).order_by(ChallengeMember.id))
    return [u for u in (db.get(User, i) for i in ids) if u]


def _own(db: Session, user: User, cid: int) -> BuddyChallenge:
    c = db.get(BuddyChallenge, cid)
    if not c or not can_see(db, user, c):
        raise ChallengeError(404, "Challenge not found.")
    return c


def can_see(db: Session, user: User, c: BuddyChallenge) -> bool:
    if c.creator_id == user.id or db.scalar(select(ChallengeMember.id).where(ChallengeMember.challenge_id == c.id, ChallengeMember.user_id == user.id)):
        return True
    return c.creator_id in bs.buddy_ids(db, user.id)


def create(db: Session, user: User, metric: str, weeks: int, start: str = "today", title: str | None = None) -> BuddyChallenge:
    if metric not in METRICS:
        raise ChallengeError(422, "Pick what to compete on: workouts, sets or minutes.")
    if weeks not in WEEKS:
        raise ChallengeError(422, "A challenge lasts 1, 2 or 4 weeks.")
    if not bs.buddy_ids(db, user.id):
        raise ChallengeError(422, "Add a workout buddy first, then challenge them.")
    today = local_today()
    running = [c for c in db.scalars(select(BuddyChallenge).where(BuddyChallenge.creator_id == user.id)) if status(c, today) != "finished"]
    if len(running) >= MAX_ACTIVE:
        raise ChallengeError(422, f"You can run up to {MAX_ACTIVE} challenges at once.")
    begin = today if start == "today" else today + timedelta(days=7 - today.weekday())
    name = " ".join((title or "").split())[:60] or METRICS[metric][0]
    c = BuddyChallenge(creator_id=user.id, title=name, metric=metric, start_on=begin, end_on=begin + timedelta(days=7 * weeks - 1))
    db.add(c)
    db.flush()
    db.add(ChallengeMember(challenge_id=c.id, user_id=user.id))
    db.commit()
    return c


def join(db: Session, user: User, cid: int) -> BuddyChallenge:
    c = _own(db, user, cid)
    if status(c, local_today()) == "finished":
        raise ChallengeError(409, "That challenge has finished.")
    if not db.scalar(select(ChallengeMember.id).where(ChallengeMember.challenge_id == cid, ChallengeMember.user_id == user.id)):
        db.add(ChallengeMember(challenge_id=cid, user_id=user.id))
        db.commit()
    return c


def leave(db: Session, user: User, cid: int) -> None:
    """Leave a challenge. When its creator leaves, the challenge ends for everyone."""
    c = _own(db, user, cid)
    if c.creator_id == user.id:
        db.delete(c)
    else:
        m = db.scalar(select(ChallengeMember).where(ChallengeMember.challenge_id == cid, ChallengeMember.user_id == user.id))
        if not m:
            raise ChallengeError(404, "You're not in that challenge.")
        db.delete(m)
    db.commit()


def rank(rows: list[dict], key: str = "value") -> list[dict]:
    """Highest first; equal scores share a place (1, 1, 3)."""
    rows = sorted(rows, key=lambda r: -r[key])
    for i, r in enumerate(rows):
        r["rank"] = 1 if i == 0 else (rows[i - 1]["rank"] if r[key] == rows[i - 1][key] else i + 1)
    return rows


def board(db: Session, user: User, c: BuddyChallenge) -> dict:
    today = local_today()
    st = status(c, today)
    rows = []
    for m in _members(db, c.id):
        hidden = m.id != user.id and not m.buddy_sharing
        rows.append({"id": m.id, "name": "You" if m.id == user.id else bs.first_name(m), "you": m.id == user.id,
                     "value": None if hidden or st == "upcoming" else score(db, m, c.metric, c.start_on, min(c.end_on, today)), "hidden": hidden})
    ranked = rank([r for r in rows if r["value"] is not None])
    rows = ranked + [r for r in rows if r["value"] is None]
    joined = any(r["you"] for r in rows)
    top = ranked[0]["value"] if ranked else 0
    leaders = [r["name"] for r in ranked if r["value"] == top and top > 0]
    return {"id": c.id, "title": c.title, "metric": c.metric, "unit": METRICS[c.metric][1], "start_on": c.start_on.isoformat(),
            "end_on": c.end_on.isoformat(), "status": st, "days_left": max(0, (c.end_on - today).days + 1) if st != "finished" else 0,
            "starts_in": (c.start_on - today).days if st == "upcoming" else 0, "creator": "You" if c.creator_id == user.id else bs.first_name(db.get(User, c.creator_id)),
            "is_creator": c.creator_id == user.id, "joined": joined, "members": rows,
            "leaders": leaders, "winners": leaders if st == "finished" else []}


def visible(db: Session, user: User) -> list[dict]:
    """Challenges you're in, and ones your buddies started that you could join."""
    today = local_today()
    mine = set(db.scalars(select(ChallengeMember.challenge_id).where(ChallengeMember.user_id == user.id)))
    creators = set(bs.buddy_ids(db, user.id)) | {user.id}
    rows = db.scalars(select(BuddyChallenge).where(BuddyChallenge.creator_id.in_(creators))).all()
    rows += [c for c in db.scalars(select(BuddyChallenge).where(BuddyChallenge.id.in_(mine))) if c not in rows]
    keep = [c for c in rows if c.end_on >= today - timedelta(days=SHOW_FINISHED_DAYS)]
    order = {"active": 0, "upcoming": 1, "finished": 2}
    keep.sort(key=lambda c: (order[status(c, today)], c.end_on))
    return [board(db, user, c) for c in keep]


def weekly_leaderboard(db: Session, user: User) -> list[dict]:
    """You and your buddies this week (Monday to Sunday): workouts and sets. Buddies sharing nothing aren't listed."""
    out = []
    people = [user] + [u for u in (db.get(User, i) for i in bs.buddy_ids(db, user.id)) if u and u.buddy_sharing]
    for u in people:
        today = local_today() if u.id == user.id else datetime.now(bs._their_tz(u)).date()
        monday = today - timedelta(days=today.weekday())
        out.append({"id": u.id, "name": "You" if u.id == user.id else bs.first_name(u), "you": u.id == user.id,
                    "workouts": score(db, u, "workouts", monday, today), "sets": score(db, u, "sets", monday, today)})
    out.sort(key=lambda r: (-r["workouts"], -r["sets"]))
    for i, r in enumerate(out):
        r["rank"] = i + 1
    return out


def demo(db: Session, user: User) -> dict:
    """The demo's made-up buddy Priya: a sample challenge and leaderboard with your real demo numbers."""
    today = local_today()
    monday = today - timedelta(days=today.weekday())
    sample = bs.demo_overview(today)["buddies"][0]["activity"]
    yours_w, yours_s = score(db, user, "workouts", monday, today), score(db, user, "sets", monday, today)
    board_rows = sorted([{"id": user.id, "name": "You", "you": True, "workouts": yours_w, "sets": yours_s},
                         {"id": 0, "name": "Priya", "you": False, "workouts": sample["workouts_this_week"], "sets": sample["workouts_this_week"] * 16}],
                        key=lambda r: (-r["workouts"], -r["sets"]))
    for i, r in enumerate(board_rows):
        r["rank"] = i + 1
    mine = score(db, user, "workouts", monday, today)
    members = rank([{"id": user.id, "name": "You", "you": True, "value": mine, "hidden": False},
                    {"id": 0, "name": "Priya", "you": False, "value": sample["workouts_this_week"], "hidden": False}])
    top = members[0]["value"]
    chall = {"id": 0, "title": "Most workouts this week", "metric": "workouts", "unit": "workouts", "start_on": monday.isoformat(),
             "end_on": (monday + timedelta(days=6)).isoformat(), "status": "active", "days_left": 7 - today.weekday(), "starts_in": 0,
             "creator": "Priya", "is_creator": False, "joined": True, "members": members,
             "leaders": [m["name"] for m in members if m["value"] == top and top > 0], "winners": []}
    return {"leaderboard": board_rows, "challenges": [chall]}
