"""Muscle map: sets per muscle, weekly targets, recovery, and the week-by-week history."""
from datetime import datetime, timedelta

from app.services.muscle_service import session_load


def _done(n, kg=50):
    return [{"kg": kg, "reps": 8, "done": True} for _ in range(n)]


def _finish(client, auth, exercises):
    s = client.post("/api/workouts/sessions/start", json={}, headers=auth).json()
    r = client.patch(f"/api/workouts/sessions/{s['id']}", json={"exercises": exercises, "status": "completed"}, headers=auth)
    assert r.status_code == 200, r.text


def test_helpers_count_half():
    load = session_load([{"exercise_id": "bench_press", "set_log": _done(4) + [{"kg": 60, "reps": 3, "done": False}]}])
    assert load == {"chest": 4, "triceps": 2, "shoulders": 2}  # unticked set ignored, muscles from the library


def test_ticked_exercise_without_sets_counts_planned_sets():
    assert session_load([{"exercise_id": "back_squat", "muscle": "quads", "secondary": ["glutes"], "sets": 3, "completed": True}]) == {"quads": 3, "glutes": 1.5}
    assert session_load([{"exercise_id": "back_squat", "muscle": "quads", "sets": 3, "completed": False}]) == {}
    assert session_load([{"exercise_id": "jog", "muscle": "cardio", "sets": 3, "completed": True}]) == {}  # cardio isn't on the map


def test_empty_map(client, auth):
    m = client.get("/api/workouts/muscles", headers=auth).json()
    assert len(m["muscles"]) == 10 and m["total_sets"] == 0
    assert all(x["status"] == "none" and x["recovery"] == "fresh" for x in m["muscles"])
    assert "No workouts" in m["summary"]


def test_map_after_a_workout(client, auth):
    _finish(client, auth, [{"exercise_id": "bench_press", "name": "Bench", "sets": 4, "reps": "8", "set_log": _done(4)},
                           {"exercise_id": "lateral_raise", "name": "Raise", "sets": 2, "reps": "12", "set_log": _done(2, 8)}])
    m = {x["muscle"]: x for x in client.get("/api/workouts/muscles", headers=auth).json()["muscles"]}
    assert m["chest"]["sets"] == 4 and m["shoulders"]["sets"] == 4 and m["triceps"]["sets"] == 2
    assert m["chest"]["status"] == "low"  # 4 sets is under the 10-set target for an intermediate
    assert m["chest"]["recovery"] == "recovering" and m["chest"]["ready_at"].endswith("Z")
    assert m["triceps"]["recovery"] == "recovering"  # 2 helper sets: a light touch, so a shorter wait
    assert m["quads"]["recovery"] == "fresh" and m["quads"]["sets"] == 0


def test_recovery_windows(client, auth):
    from app.database import SessionLocal
    from app.models import WorkoutSession
    from app.services import muscle_service
    _finish(client, auth, [{"exercise_id": "back_squat", "name": "Squat", "sets": 3, "reps": "5", "set_log": _done(3, 80)}])
    with SessionLocal() as db:
        s = db.query(WorkoutSession).order_by(WorkoutSession.id.desc()).first()
        uid, ended = s.user_id, s.completed_at
        later = {x["muscle"]: x for x in muscle_service.muscle_map(db, uid, now=ended + timedelta(hours=50))["muscles"]}
        assert later["quads"]["recovery"] == "recovering"  # big muscle: 72 hours after a full session
        assert later["hamstrings"]["recovery"] in ("ready", "fresh")
        much_later = {x["muscle"]: x for x in muscle_service.muscle_map(db, uid, now=ended + timedelta(hours=73))["muscles"]}
        assert much_later["quads"]["recovery"] == "ready"


def test_targets_follow_experience(client, auth):
    from app.database import SessionLocal
    from app.services import muscle_service
    with SessionLocal() as db:
        assert muscle_service.muscle_map(db, 0, "beginner", now=datetime(2030, 1, 1))["muscles"][0]["target_low"] == 6
        assert muscle_service.muscle_map(db, 0, "advanced", now=datetime(2030, 1, 1))["muscles"][0]["target_high"] == 22


def test_weekly_history(client, auth):
    _finish(client, auth, [{"exercise_id": "bench_press", "name": "Bench", "sets": 2, "reps": "8", "set_log": _done(2, 50)}])
    weeks = client.get("/api/workouts/weekly?weeks=8", headers=auth).json()
    assert len(weeks) == 8 and weeks[-1]["workouts"] == 1
    assert weeks[-1]["sets"] == 2 and weeks[-1]["volume_kg"] == 800 and weeks[-1]["muscles"]["chest"] == 2
    assert client.get("/api/workouts/weekly?weeks=2", headers=auth).status_code == 422


def test_lifts_and_weights_take_a_range(client, auth):
    assert client.get("/api/workouts/lifts?weeks=260", headers=auth).status_code == 200
    assert client.get("/api/workouts/lifts?weeks=9999", headers=auth).status_code == 422
    assert client.get("/api/progress/weights?days=3650", headers=auth).status_code == 200
    assert client.get("/api/progress/weights?days=1", headers=auth).status_code == 422
