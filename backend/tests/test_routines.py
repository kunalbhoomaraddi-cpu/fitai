"""Your own exercises and routines: create, edit, start, save a workout as a routine, privacy."""


def _custom(client, auth, **kw):
    body = {"name": "Landmine Press", "muscle": "shoulders", "secondary": ["chest", "triceps", "shoulders"], "kind": "weighted", "equipment": ["barbell"], **kw}
    return client.post("/api/workouts/custom-exercises", json=body, headers=auth)


def test_custom_exercise_rules(client, auth):
    r = _custom(client, auth)
    assert r.status_code == 201
    c = r.json()
    assert c["exercise_id"] == f"c{c['id']}" and c["secondary"] == ["chest", "triceps"]  # main muscle not repeated as a helper
    assert _custom(client, auth, name="landmine press").status_code == 409  # same name, any case
    assert _custom(client, auth, name="Barbell Bench Press").status_code == 409  # clashes with the library
    assert _custom(client, auth, name="Thing", muscle="ears").status_code == 422
    bw = _custom(client, auth, name="Ring Dip", muscle="triceps", kind="bodyweight", equipment=["barbell"]).json()
    assert bw["equipment"] == ["bodyweight"]
    ed = client.put(f"/api/workouts/custom-exercises/{c['id']}", json={"name": "Landmine Press (1 arm)", "muscle": "shoulders", "kind": "weighted"}, headers=auth)
    assert ed.status_code == 200 and ed.json()["equipment"] == ["machines"]
    cat = client.get("/api/workouts/catalogue", headers=auth).json()
    assert cat[0]["custom"] and cat[0]["name"] == "Landmine Press (1 arm)" and any(x["exercise_id"] == "bench_press" for x in cat)


def test_routine_build_start_and_log(client, auth):
    c = _custom(client, auth, name="Hip Thrust Machine", muscle="glutes", secondary=["hamstrings"]).json()
    plank = {"exercise_id": "plank", "sets": 3, "reps": "45"}
    r = client.post("/api/workouts/routines", json={"name": "Leg day", "exercises": [
        {"exercise_id": "back_squat", "sets": 4, "reps": "5-8", "rest_seconds": 150}, {"exercise_id": c["exercise_id"], "sets": 3, "reps": "10 sec"}, plank]}, headers=auth)
    assert r.status_code == 201, r.text
    rt = r.json()
    assert [x["reps"] for x in rt["exercises"]] == ["5–8", "10", "45 sec"]  # dash tidied, seconds only for timed moves
    assert rt["muscles"][:2] == ["quads", "glutes"] and rt["sets"] == 10 and rt["minutes"] >= 15
    assert client.post("/api/workouts/routines", json={"name": "leg DAY", "exercises": [plank]}, headers=auth).status_code == 409
    assert client.post("/api/workouts/routines", json={"name": "X", "exercises": [{"exercise_id": "nope"}]}, headers=auth).status_code == 422

    s = client.post("/api/workouts/sessions/start", json={"routine_id": rt["id"]}, headers=auth).json()
    assert s["name"] == "Leg day" and s["plan_id"] is None and len(s["exercises"]) == 3
    mine = s["exercises"][1]
    assert mine["exercise_id"] == c["exercise_id"] and mine["custom"] and mine["equipment"] == ["barbell"]
    mine["set_log"] = [{"kg": 80, "reps": 10, "done": True}]
    client.patch(f"/api/workouts/sessions/{s['id']}", json={"exercises": s["exercises"], "status": "completed"}, headers=auth)
    lifts = client.get("/api/workouts/lifts", headers=auth).json()
    assert any(x["exercise_id"] == c["exercise_id"] and x["best"]["kg"] == 80 for x in lifts)  # custom lifts get charts and records
    muscles = {m["muscle"]: m["sets"] for m in client.get("/api/workouts/muscles", headers=auth).json()["muscles"]}
    assert muscles["glutes"] == 1 and muscles["hamstrings"] == 0.5
    assert client.get("/api/workouts/routines", headers=auth).json()[0]["last_used_at"]


def test_save_workout_as_routine_and_deleted_exercises(client, auth):
    c = _custom(client, auth, name="Neck Curl", muscle="core").json()
    s = client.post("/api/workouts/sessions/start", json={}, headers=auth).json()
    ex = [{"exercise_id": "bench_press", "name": "Bench", "sets": 4, "reps": "8", "rest_seconds": 120, "set_log": [{"kg": 50, "reps": 8, "done": True}] * 3},
          {"exercise_id": c["exercise_id"], "name": "Neck Curl", "sets": 2, "reps": "15", "completed": True},
          {"exercise_id": "back_squat", "name": "Squat", "sets": 3, "reps": "5"}]  # not done: left out
    client.patch(f"/api/workouts/sessions/{s['id']}", json={"exercises": ex, "status": "completed"}, headers=auth)
    r = client.post("/api/workouts/routines/from-session", json={"session_id": s["id"], "name": "Monday"}, headers=auth).json()
    assert [(x["exercise_id"], x["sets"]) for x in r["exercises"]] == [("bench_press", 3), (c["exercise_id"], 2)]
    again = client.post("/api/workouts/routines/from-session", json={"session_id": s["id"], "name": "Monday"}, headers=auth).json()
    assert again["name"] == "Monday (2)"
    client.delete(f"/api/workouts/custom-exercises/{c['id']}", headers=auth)
    kept = next(x for x in client.get("/api/workouts/routines", headers=auth).json() if x["id"] == r["id"])
    assert kept["exercises"][1]["missing"] and kept["exercises"][1]["name"] == "Neck Curl"  # history isn't lost
    st = client.post("/api/workouts/sessions/start", json={"routine_id": r["id"]}, headers=auth).json()
    assert st["exercises"][1]["name"] == "Neck Curl"  # still startable from the stored copy


def test_routines_are_private(client, auth, second_user):
    c = _custom(client, auth, name="Secret Move", muscle="back").json()
    r = client.post("/api/workouts/routines", json={"name": "Mine", "exercises": [{"exercise_id": c["exercise_id"]}]}, headers=auth).json()
    assert client.post("/api/workouts/sessions/start", json={"routine_id": r["id"]}, headers=second_user).status_code == 404
    assert client.delete(f"/api/workouts/routines/{r['id']}", headers=second_user).status_code == 404
    assert client.delete(f"/api/workouts/custom-exercises/{c['id']}", headers=second_user).status_code == 404
    assert client.post("/api/workouts/routines", json={"name": "Steal", "exercises": [{"exercise_id": c["exercise_id"]}]}, headers=second_user).status_code == 422
    assert client.delete(f"/api/workouts/routines/{r['id']}", headers=auth).status_code == 204


def test_export_includes_routines_and_measures(client, auth):
    import io
    import json
    import zipfile
    _custom(client, auth, name="Export Move", muscle="back")
    m = client.post("/api/progress/measures", json={"name": "Sleep", "unit": "h", "better": "up"}, headers=auth).json()
    client.post(f"/api/progress/measures/{m['id']}/entries", json={"value": 7.5}, headers=auth)
    z = zipfile.ZipFile(io.BytesIO(client.get("/api/settings/export", headers=auth).content))
    data = json.loads(z.read("fitai-data.json"))
    assert data["custom_exercises"][0]["name"] == "Export Move" and data["routines"] == []
    assert data["health_measures"][0]["readings"][0]["value"] == 7.5
