"""Batch B: patterns from your own logs, buddy challenges and the weekly leaderboard."""
import re
from datetime import date, datetime, timedelta

from app.database import SessionLocal
from app.models import User, WorkoutSession


def _uid(client, h):
    return client.get("/api/auth/me", headers=h).json()["id"]


def _food(client, h, d, kcal=2000, protein=100, meal="lunch"):
    r = client.post("/api/nutrition/entries", json={"eaten_on": d.isoformat(), "meal": meal, "name": "Meal", "quantity_g": 300,
                                                    "calories": kcal, "protein_g": protein, "carbs_g": 200, "fat_g": 60}, headers=h)
    assert r.status_code == 201, r.text


def _workout_on(uid, d, sets=10):
    with SessionLocal() as db:
        started = datetime.combine(d, datetime.min.time()).replace(hour=12)
        db.add(WorkoutSession(user_id=uid, name="Workout", started_at=started, completed_at=started + timedelta(minutes=45),
                              duration_minutes=45, status="completed",
                              exercises=[{"exercise_id": "bench_press", "name": "Bench", "sets": sets, "reps": "8", "completed": True, "sets_done": sets}]))
        db.commit()


def _patterns(client, h, weeks=8):
    return {p["key"]: p for p in client.get(f"/api/progress/patterns?weeks={weeks}", headers=h).json()["patterns"]}


def _past(n):
    """The last n days before today, oldest first."""
    today = date.today()
    return [today - timedelta(days=i) for i in range(n, 0, -1)]


# ---------- patterns ----------

def test_no_patterns_without_data(client, auth):
    r = client.get("/api/progress/patterns", headers=auth).json()
    assert r["patterns"] == [] and r["needs"] and "not what caused" in r["note"]
    assert client.get("/api/progress/patterns?weeks=6", headers=auth).status_code == 422


def test_weekend_pattern(client, auth):
    for d in _past(21):
        _food(client, auth, d, kcal=3000 if d.weekday() >= 5 else 2000)
    p = _patterns(client, auth)["weekends"]
    assert p["tone"] == "watch" and "1,000 kcal more" in p["text"] and p["tip"]
    assert [c["value"] for c in p["compare"]] == [2000, 3000]


def test_protein_on_rest_days(client, auth):
    uid = _uid(client, auth)
    for i, d in enumerate(_past(10)):
        workout = i % 2 == 0
        if workout:
            _workout_on(uid, d)
        _food(client, auth, d, protein=150 if workout else 70)
    p = _patterns(client, auth)["protein_rest_days"]
    assert p["tone"] == "watch" and "150 g" in p["text"] and "70 g" in p["text"]


def test_most_missed_training_day(client, auth):
    uid = _uid(client, auth)
    client.post("/api/workouts/generate", json={"training_days": ["Mon", "Wed", "Fri"]}, headers=auth)
    for d in _past(28):
        if d.weekday() in (0, 2):  # never on Fridays
            _workout_on(uid, d)
    p = _patterns(client, auth, 4)["missed_day"]
    assert p["title"] == "Fridays are hard" and re.search(r"0 of [34] planned Fridays", p["text"]) and "Change days" in p["tip"]
    assert p["compare"][p["focus"]]["label"] == "Fri"  # the bar shown in the warning colour is the missed day


def test_breakfast_protein_share(client, auth):
    for d in _past(6):
        _food(client, auth, d, protein=10, meal="breakfast")
        _food(client, auth, d, protein=90, meal="dinner")
    p = _patterns(client, auth)["breakfast"]
    assert p["tone"] == "watch" and "10%" in p["text"]


def test_sleep_pattern(client, auth):
    uid = _uid(client, auth)
    m = client.post("/api/progress/measures", json={"name": "Sleep", "unit": "h", "better": "up"}, headers=auth).json()
    for i, d in enumerate(_past(12)):
        good = i % 2 == 0
        client.post(f"/api/progress/measures/{m['id']}/entries", json={"value": 8 if good else 5.5, "recorded_on": d.isoformat()}, headers=auth)
        _workout_on(uid, d, sets=20 if good else 10)
    p = _patterns(client, auth)["sleep"]
    assert "20 sets" in p["text"] and "10" in p["text"] and p["tip"]


# ---------- challenges ----------

def _pair(client, a, b):
    code = client.get("/api/buddies", headers=b).json()["code"]
    assert client.post("/api/buddies/join", json={"code": code}, headers=a).status_code == 201


def _train_now(client, h):
    s = client.post("/api/workouts/sessions/start", json={}, headers=h).json()
    client.patch(f"/api/workouts/sessions/{s['id']}", json={"status": "completed", "exercises": [
        {"exercise_id": "bench_press", "name": "Bench", "sets": 3, "reps": "8", "set_log": [{"kg": 40, "reps": 8, "done": True}] * 3}]}, headers=h)


def test_challenge_needs_a_buddy(client, auth):
    r = client.post("/api/buddies/challenges", json={"metric": "workouts", "weeks": 1}, headers=auth)
    assert r.status_code == 422 and "buddy" in r.json()["detail"]


def test_challenge_join_score_and_leaderboard(client, auth, second_user, make_user):
    _pair(client, auth, second_user)
    c = client.post("/api/buddies/challenges", json={"metric": "sets", "weeks": 2}, headers=auth).json()
    assert c["title"] == "Most sets" and c["status"] == "active" and c["joined"] and c["days_left"] == 14
    seen = client.get("/api/buddies", headers=second_user).json()["challenges"]
    assert seen[0]["id"] == c["id"] and not seen[0]["joined"] and seen[0]["creator"] == "Test"
    assert client.post(f"/api/buddies/challenges/{c['id']}/join", headers=second_user).json()["joined"]
    _train_now(client, second_user)
    board = client.get("/api/buddies", headers=auth).json()
    ch = board["challenges"][0]
    assert [(m["name"], m["value"], m["rank"]) for m in ch["members"]] == [("Other", 3, 1), ("You", 0, 2)]
    assert ch["leaders"] == ["Other"]
    lb = board["leaderboard"]
    assert lb[0]["name"] == "Other" and lb[0]["workouts"] == 1 and lb[0]["sets"] == 3 and lb[1]["you"]
    stranger = make_user()
    assert client.post(f"/api/buddies/challenges/{c['id']}/join", headers=stranger).status_code == 404
    assert client.get("/api/buddies", headers=stranger).json()["challenges"] == []


def test_sharing_off_hides_numbers(client, auth, second_user):
    _pair(client, auth, second_user)
    c = client.post("/api/buddies/challenges", json={"metric": "workouts", "weeks": 1}, headers=auth).json()
    client.post(f"/api/buddies/challenges/{c['id']}/join", headers=second_user)
    client.put("/api/buddies/sharing", json={"sharing": False}, headers=second_user)
    _train_now(client, second_user)
    other = next(m for m in client.get("/api/buddies", headers=auth).json()["challenges"][0]["members"] if not m["you"])
    assert other["hidden"] and other["value"] is None and "rank" not in other
    mine = next(m for m in client.get("/api/buddies", headers=second_user).json()["challenges"][0]["members"] if m["you"])
    assert mine["value"] == 1  # you always see your own number
    assert all(not r["name"] == "Other" for r in client.get("/api/buddies", headers=auth).json()["leaderboard"])


def test_upcoming_limits_and_leaving(client, auth, second_user):
    _pair(client, auth, second_user)
    up = client.post("/api/buddies/challenges", json={"metric": "minutes", "weeks": 4, "start": "monday", "title": "  June   push "}, headers=auth).json()
    assert up["status"] == "upcoming" and up["title"] == "June push" and up["members"][0]["value"] is None and up["starts_in"] >= 1
    for _ in range(2):
        client.post("/api/buddies/challenges", json={"metric": "workouts"}, headers=auth)
    assert client.post("/api/buddies/challenges", json={"metric": "workouts"}, headers=auth).status_code == 422  # 3 at once
    assert client.post("/api/buddies/challenges", json={"metric": "steps"}, headers=auth).status_code == 422
    client.post(f"/api/buddies/challenges/{up['id']}/join", headers=second_user)
    assert client.post(f"/api/buddies/challenges/{up['id']}/leave", headers=second_user).status_code == 204
    assert client.post(f"/api/buddies/challenges/{up['id']}/leave", headers=auth).status_code == 204  # the creator ends it
    assert all(x["id"] != up["id"] for x in client.get("/api/buddies", headers=second_user).json()["challenges"])


def test_finished_challenge_names_the_winner(client, auth, second_user):
    from app.models import BuddyChallenge
    _pair(client, auth, second_user)
    c = client.post("/api/buddies/challenges", json={"metric": "workouts", "weeks": 1}, headers=auth).json()
    _train_now(client, auth)
    with SessionLocal() as db:
        ch = db.get(BuddyChallenge, c["id"])
        ch.start_on, ch.end_on = date.today() - timedelta(days=8), date.today() - timedelta(days=1)
        db.commit()
        uid = db.query(User).filter(User.id == _uid(client, auth)).one().id
    _workout_on(uid, date.today() - timedelta(days=3))
    done = client.get("/api/buddies", headers=auth).json()["challenges"][0]
    assert done["status"] == "finished" and done["winners"] == ["You"] and done["members"][0]["value"] == 1  # today's workout is after the end
    assert client.post(f"/api/buddies/challenges/{c['id']}/join", headers=second_user).status_code == 409


def test_demo_sees_a_sample_and_cannot_create(client):
    h = {"Authorization": "Bearer " + client.post("/api/auth/demo").json()["access_token"]}
    b = client.get("/api/buddies", headers=h).json()
    assert b["challenges"][0]["creator"] == "Priya" and {r["name"] for r in b["leaderboard"]} == {"You", "Priya"}
    assert client.post("/api/buddies/challenges", json={"metric": "workouts"}, headers=h).status_code == 403
