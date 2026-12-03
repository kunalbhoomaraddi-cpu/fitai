"""Batch A: repeat foods, your own macro targets and rest-day carbs, the printable report, and richer set logging."""
from datetime import date, timedelta

from app.services import macro_service, workout_service

FOOD = {"meal": "breakfast", "name": "Masala chai", "quantity_g": 150, "calories": 90, "protein_g": 3, "carbs_g": 12, "fat_g": 3}


def _log(client, auth, **kw):
    r = client.post("/api/nutrition/entries", json={**FOOD, **kw}, headers=auth)
    assert r.status_code == 201, r.text
    return r.json()


def _day(client, auth, d=None):
    return client.get("/api/nutrition/day" + (f"?date={d.isoformat()}" if d else ""), headers=auth).json()


# ---------- repeat foods ----------

def test_repeat_from_today_is_not_doubled(client, auth):
    e = _log(client, auth)
    r = client.post("/api/nutrition/repeats", json={"entry_id": e["id"]}, headers=auth)
    assert r.status_code == 201 and r.json()["days_text"] == "Every day"
    day = _day(client, auth)
    assert [x["name"] for x in day["entries"]].count("Masala chai") == 1
    assert day["repeat_ids"] == {str(e["id"]): r.json()["id"]}
    assert client.post("/api/nutrition/repeats", json={"entry_id": e["id"]}, headers=auth).status_code == 409


def test_repeat_fills_days_and_deleted_day_stays_deleted(client, auth):
    from app.database import SessionLocal
    from app.models import RepeatFood
    from app.services import repeat_service
    e = _log(client, auth)
    rid = client.post("/api/nutrition/repeats", json={"entry_id": e["id"]}, headers=auth).json()["id"]
    with SessionLocal() as db:  # pretend the repeat started 3 days ago and the app wasn't opened since
        r = db.get(RepeatFood, rid)
        r.start_on = date.today() - timedelta(days=3)
        db.commit()
        uid = r.user_id
        assert repeat_service.catch_up(db, uid) == 3
        assert repeat_service.catch_up(db, uid) == 0  # never twice
    y = _day(client, auth, date.today() - timedelta(days=1))
    chai = [x for x in y["entries"] if x["name"] == "Masala chai"]
    assert len(chai) == 1 and chai[0]["source"] == "repeat"
    client.delete(f"/api/nutrition/entries/{chai[0]['id']}", headers=auth)
    assert not [x for x in _day(client, auth, date.today() - timedelta(days=1))["entries"] if x["name"] == "Masala chai"]


def test_repeat_weekdays_pause_stop_and_privacy(client, auth, second_user):
    e = _log(client, auth, name="Whey shake", meal="snack")
    r = client.post("/api/nutrition/repeats", json={"entry_id": e["id"], "weekdays": [0, 2, 4]}, headers=auth).json()
    assert r["days_text"] == "Mon, Wed, Fri"
    assert client.post("/api/nutrition/repeats", json={"entry_id": e["id"], "weekdays": []}, headers=auth).status_code in (409, 422)
    assert client.patch(f"/api/nutrition/repeats/{r['id']}", json={"weekdays": []}, headers=auth).status_code == 422
    assert client.patch(f"/api/nutrition/repeats/{r['id']}", json={"active": False}, headers=auth).json()["active"] is False
    assert client.patch(f"/api/nutrition/repeats/{r['id']}", json={"active": False}, headers=second_user).status_code == 404
    assert client.post("/api/nutrition/repeats", json={"entry_id": e["id"]}, headers=second_user).status_code == 404
    assert client.delete(f"/api/nutrition/repeats/{r['id']}", headers=auth).status_code == 204
    assert any(x["name"] == "Whey shake" for x in _day(client, auth)["entries"])  # stopping keeps what was logged


# ---------- macro targets ----------

def test_custom_macros_replace_calculated(client, auth):
    before = client.get("/api/profile/targets", headers=auth).json()
    r = client.put("/api/profile/macros", json={"custom": {"protein_g": 160, "carbs_g": 220, "fat_g": 70}}, headers=auth)
    assert r.status_code == 200, r.text
    t = r.json()
    assert t["macros"]["protein_g"] == 160 and t["calories"]["calorie_target"] == 160 * 4 + 220 * 4 + 70 * 9
    assert t["calories"]["calculated_target"] == before["calories"]["calorie_target"]
    day = _day(client, auth)["targets"]
    assert day["protein_g"] == 160 and day["custom"] is True
    low = client.put("/api/profile/macros", json={"custom": {"protein_g": 60, "carbs_g": 60, "fat_g": 30}}, headers=auth)
    assert low.status_code == 422 and "1200" in low.json()["detail"]
    back = client.put("/api/profile/macros", json={"custom": None, "rest_day_carbs_pct": 0}, headers=auth).json()
    assert back["calories"]["calorie_target"] == before["calories"]["calorie_target"] and "macro_plan" not in back


def test_rest_day_carbs_keep_the_weekly_total(client, auth):
    client.post("/api/workouts/generate", json={"training_days": ["Mon", "Wed", "Fri"]}, headers=auth)
    base = client.get("/api/profile/targets", headers=auth).json()
    t = client.put("/api/profile/macros", json={"rest_day_carbs_pct": 25}, headers=auth).json()
    cc = t["carb_cycle"]
    assert cc["training_days"] == ["Mon", "Wed", "Fri"]
    assert cc["rest_carbs_g"] < cc["average_carbs_g"] < cc["training_carbs_g"]
    assert abs((3 * cc["training_carbs_g"] + 4 * cc["rest_carbs_g"]) - 7 * cc["average_carbs_g"]) <= 3  # same week total
    monday = date.today() - timedelta(days=date.today().weekday())
    tuesday = monday + timedelta(days=1)
    assert _day(client, auth, monday)["targets"]["day_type"] == "training"
    tue = _day(client, auth, tuesday)["targets"]
    assert tue["day_type"] == "rest" and tue["carbs_g"] == cc["rest_carbs_g"]
    assert tue["calories"] == base["calories"]["calorie_target"] - (cc["average_carbs_g"] - cc["rest_carbs_g"]) * 4
    assert client.put("/api/profile/macros", json={"rest_day_carbs_pct": 60}, headers=auth).status_code == 422


def test_macro_plan_rules():
    assert macro_service.clean(None, 0) is None
    assert macro_service.clean({"protein_g": 150, "carbs_g": 200, "fat_g": 60}, 0)["custom"]["protein_g"] == 150
    for bad in ({"protein_g": 10, "carbs_g": 200, "fat_g": 60}, {"protein_g": 150, "carbs_g": 200, "fat_g": 5}):
        try:
            macro_service.clean(bad, 0)
            raise AssertionError("should refuse")
        except macro_service.MacroError:
            pass


# ---------- set logging ----------

def test_set_details_are_kept_and_warmups_left_out(client, auth):
    s = client.post("/api/workouts/sessions/start", json={}, headers=auth).json()
    ex = [{"exercise_id": "bench_press", "name": "Bench", "sets": 3, "reps": "8", "note": "  Seat   at 4  ", "superset_next": True,
           "set_log": [{"kg": 40, "reps": 8, "done": True, "kind": "warmup"}, {"kg": 60, "reps": 8, "done": True, "rpe": 8.3},
                       {"kg": 50, "reps": 10, "done": True, "kind": "drop", "rpe": 11}, {"kg": 1, "reps": 1, "done": False, "kind": "silly"}]},
          {"exercise_id": "barbell_row", "name": "Row", "sets": 1, "reps": "8", "set_log": [{"kg": 50, "reps": 8, "done": True}]}]
    out = client.patch(f"/api/workouts/sessions/{s['id']}", json={"exercises": ex, "status": "completed"}, headers=auth).json()
    b = out["exercises"][0]
    assert b["note"] == "Seat at 4" and b["superset_next"] is True
    assert [st.get("kind") for st in b["set_log"]] == ["warmup", None, "drop", None]
    assert [st.get("rpe") for st in b["set_log"]] == [None, 8.5, None, None]
    muscles = {m["muscle"]: m["sets"] for m in client.get("/api/workouts/muscles", headers=auth).json()["muscles"]}
    assert muscles["chest"] == 2  # the warm-up doesn't count
    lift = next(x for x in client.get("/api/workouts/lifts", headers=auth).json() if x["exercise_id"] == "bench_press")
    assert lift["best"]["kg"] == 60  # the 40 kg warm-up never counts as a record


def test_clean_session_exercises_drops_junk():
    out = workout_service.clean_session_exercises([{"note": "x" * 500, "set_log": [{"kg": 1, "reps": 1, "done": True, "evil": 1}] * 30}, "junk"])
    assert len(out) == 1 and len(out[0]["note"]) == 300 and len(out[0]["set_log"]) == 20 and "evil" not in out[0]["set_log"][0]


def test_routine_supersets(client, auth):
    r = client.post("/api/workouts/routines", json={"name": "Arms", "exercises": [
        {"exercise_id": "bench_press", "superset_next": True}, {"exercise_id": "barbell_row", "superset_next": True}]}, headers=auth).json()
    assert [x["superset_next"] for x in r["exercises"]] == [True, False]  # the last one can't pair with nothing
    s = client.post("/api/workouts/sessions/start", json={"routine_id": r["id"]}, headers=auth).json()
    assert s["exercises"][0].get("superset_next") is True and not s["exercises"][1].get("superset_next")


# ---------- report ----------

def test_report(client, auth):
    _log(client, auth, calories=2000, protein_g=150)
    client.post("/api/progress/weights", json={"weight_kg": 80}, headers=auth)
    s = client.post("/api/workouts/sessions/start", json={}, headers=auth).json()
    client.patch(f"/api/workouts/sessions/{s['id']}", json={"status": "completed", "exercises": [
        {"exercise_id": "bench_press", "name": "Bench", "sets": 2, "reps": "8", "set_log": [{"kg": 60, "reps": 8, "done": True}] * 2}]}, headers=auth)
    m = client.post("/api/progress/measures", json={"name": "Sleep", "unit": "h", "better": "up"}, headers=auth).json()
    client.post(f"/api/progress/measures/{m['id']}/entries", json={"value": 7}, headers=auth)
    r = client.get("/api/progress/report?weeks=8", headers=auth).json()
    assert r["weeks"] == 8 and r["weight"]["weigh_ins"] >= 1 and r["weight"]["last"] == 80  # onboarding also logs a weigh-in
    assert r["food"]["days_logged"] == 1 and r["food"]["calories"] == 2000 and r["food"]["days_total"] == 56
    assert r["training"]["workouts"] == 1 and r["training"]["sets"] == 2 and r["training"]["volume_kg"] == 960
    assert r["training"]["lifts"][0]["name"] == "Bench" and r["health"][0]["average"] == 7
    assert "not a medical document" in r["note"]
    assert client.get("/api/progress/report?weeks=6", headers=auth).status_code == 422


def test_repeat_catch_up_survives_a_race(client, auth, monkeypatch):
    """Two requests adding the same day's repeat at once: the loser hits the unique rule and backs off quietly."""
    from sqlalchemy import select as sel

    from app.database import SessionLocal
    from app.models import FoodEntry, RepeatFood, RepeatLog
    from app.services import repeat_service
    e = _log(client, auth, name="Banana", meal="snack")
    rid = client.post("/api/nutrition/repeats", json={"entry_id": e["id"]}, headers=auth).json()["id"]
    y = date.today() - timedelta(days=1)
    with SessionLocal() as a, SessionLocal() as b:
        r = a.get(RepeatFood, rid)
        r.start_on = y
        a.commit()
        uid = r.user_id
        real = a.scalars
        # Request "a" reads which days are done before request "b" writes yesterday's entry.
        monkeypatch.setattr(a, "scalars", lambda q, *k, **kw: iter([]) if "repeat_logs.on_date" in str(q) else real(q, *k, **kw))
        b.add(RepeatLog(repeat_id=rid, on_date=y))
        b.commit()
        assert repeat_service.catch_up(a, uid) == 0
        monkeypatch.undo()
        bananas = a.scalars(sel(FoodEntry).where(FoodEntry.user_id == uid, FoodEntry.eaten_on == y, FoodEntry.name == "Banana")).all()
        assert bananas == []  # the losing attempt left nothing behind
    assert client.get("/api/nutrition/day", headers=auth).status_code == 200
