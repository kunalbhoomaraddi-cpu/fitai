from datetime import date, timedelta


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_sign_up_requires_accepting_the_terms(client):
    body = {"full_name": "Consent Test", "email": "consent@example.com", "password": "secret123"}
    r = client.post("/api/auth/register", json=body)
    assert r.status_code == 400 and "Privacy Policy" in r.json()["detail"]
    r = client.post("/api/auth/register", json={**body, "accept_terms": True})
    assert r.status_code == 201 and r.json()["user"]["needs_consent"] is False


def test_existing_accounts_are_asked_once(client, auth):
    from app.database import SessionLocal
    from app.models import User
    me = client.get("/api/auth/me", headers=auth).json()
    with SessionLocal() as db:  # an account from before the policy existed
        u = db.get(User, me["id"])
        u.consent_version = None
        u.consented_at = None
        db.commit()
    assert client.get("/api/auth/me", headers=auth).json()["needs_consent"] is True
    assert client.post("/api/auth/consent", headers=auth).json()["needs_consent"] is False
    assert client.get("/api/auth/me", headers=auth).json()["needs_consent"] is False
    demo = client.post("/api/auth/demo").json()
    assert demo["user"]["needs_consent"] is False  # demo copies hold no personal data


def test_register_validation_and_duplicate(client):
    assert client.post("/api/auth/register", json={"full_name": "A", "email": "bad", "password": "x", "accept_terms": True}).status_code == 422
    body = {"full_name": "Dup User", "email": "dup@example.com", "password": "secret123", "accept_terms": True}
    assert client.post("/api/auth/register", json=body).status_code == 201
    assert client.post("/api/auth/register", json=body).status_code == 409


def test_login(client):
    from tests.conftest import LOGIN_CODES, verify
    r = client.post("/api/auth/register", json={"full_name": "Log In", "email": "login@example.com", "password": "secret123", "accept_terms": True})
    verify(client, {"Authorization": f"Bearer {r.json()['access_token']}"}, "login@example.com")
    assert client.post("/api/auth/login", json={"email": "login@example.com", "password": "wrong999"}).status_code == 401
    r = client.post("/api/auth/login", json={"email": "LOGIN@example.com", "password": "secret123"})
    assert r.status_code == 200 and r.json()["otp_required"] is True and "access_token" not in r.json()
    r = client.post("/api/auth/login/verify", json={"otp_token": r.json()["otp_token"], "code": LOGIN_CODES["login@example.com"]})
    assert r.status_code == 200 and r.json()["access_token"]


def test_protected_requires_token(client):
    assert client.get("/api/dashboard").status_code == 401
    assert client.get("/api/dashboard", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_profile_persists_and_targets(client, auth):
    p = client.get("/api/profile", headers=auth).json()
    assert p["goal"] == "weight_loss" and p["start_weight_kg"] == 70
    t = client.get("/api/profile/targets", headers=auth).json()
    assert t["calories"]["calorie_target"] >= 1200
    assert client.get("/api/auth/me", headers=auth).json()["onboarding_complete"] is True


def test_dashboard(client, auth):
    r = client.get("/api/dashboard", headers=auth)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["weight"]["current_kg"] == 70 and d["targets"]["calories"] > 0
    assert d["quote"]["text"] and d["recommendation"]["text"]


def test_nutrition_crud_and_isolation(client, auth):
    e = {"meal": "breakfast", "name": "Oats", "quantity_g": 60, "calories": 233, "protein_g": 10, "carbs_g": 40, "fat_g": 4}
    r = client.post("/api/nutrition/entries", json=e, headers=auth)
    assert r.status_code == 201
    eid = r.json()["id"]
    day = client.get("/api/nutrition/day", headers=auth).json()
    assert day["totals"]["calories"] == 233 and day["by_meal"]["breakfast"]["count"] == 1
    assert client.patch(f"/api/nutrition/entries/{eid}", json={"calories": 300}, headers=auth).json()["calories"] == 300
    # another user cannot touch it
    r2 = client.post("/api/auth/register", json={"full_name": "Other", "email": "other@example.com", "password": "secret123", "accept_terms": True})
    h2 = {"Authorization": f"Bearer {r2.json()['access_token']}"}
    from tests.conftest import verify
    verify(client, h2, "other@example.com")
    assert client.delete(f"/api/nutrition/entries/{eid}", headers=h2).status_code == 404
    assert client.delete(f"/api/nutrition/entries/{eid}", headers=auth).status_code == 204
    assert client.post("/api/nutrition/entries", json={**e, "calories": -5}, headers=auth).status_code == 422


def test_food_search_offline_fallback(client, auth):
    r = client.get("/api/nutrition/search", params={"q": "paneer"}, headers=auth).json()
    assert r["source"] == "reference" and any("Paneer" in x["name"] for x in r["results"])


def test_weight_tracking_and_analysis(client, auth):
    for i, w in enumerate([69.6, 69.4, 69.0]):
        d = (date.today() - timedelta(days=6 - i * 3)).isoformat()
        assert client.post("/api/progress/weights", json={"weight_kg": w, "recorded_on": d}, headers=auth).status_code == 201
    a = client.get("/api/progress/analysis", headers=auth).json()
    assert a["weight"]["current_weight_kg"] == 69.0
    assert a["weight"]["goal_progress_pct"] > 0
    assert client.post("/api/progress/weights", json={"weight_kg": 10}, headers=auth).status_code == 422
    ai = client.post("/api/progress/ai-analysis", headers=auth).json()
    assert ai["is_real_llm"] is False and ai["summary"]


def test_measurements(client, auth):
    assert client.post("/api/progress/measurements", json={"waist_cm": 80}, headers=auth).status_code == 201
    assert client.post("/api/progress/measurements", json={}, headers=auth).status_code == 400


def test_diet_plan_generation_respects_restrictions(client, auth):
    r = client.post("/api/diet/generate", json={"meals_per_day": 4}, headers=auth)
    assert r.status_code == 201, r.text
    plan = r.json()
    assert len(plan["meals"]) == 4 and plan["generated_by"] == "reference_engine"
    keys = [i["food_key"] for m in plan["meals"] for i in m["items"]]
    assert not {"chicken_breast", "fish", "salmon", "egg", "almonds", "peanut_butter"} & set(keys)
    assert 0.75 < plan["totals"]["calories"] / plan["targets"]["calorie_target"] < 1.25
    pid = plan["id"]
    assert client.post(f"/api/diet/plans/{pid}/regenerate-meal", json={"slot": 1}, headers=auth).status_code == 200
    assert client.post(f"/api/diet/plans/{pid}/save", headers=auth).json()["is_saved"] is True
    done = client.post(f"/api/diet/plans/{pid}/complete-meal", json={"slot": 0}, headers=auth).json()
    assert done["meals"][0]["completed"] is True
    assert client.get("/api/nutrition/day", headers=auth).json()["by_meal"]["breakfast"]["count"] >= 1


def test_workout_plan_and_session(client, auth):
    r = client.post("/api/workouts/generate", json={"days_per_week": 3}, headers=auth)
    assert r.status_code == 201, r.text
    plan = r.json()
    assert len(plan["days"]) == 3
    for d in plan["days"]:
        for e in d["exercises"]:
            assert set(e["equipment"]) <= {"dumbbells", "bodyweight"}
    s = client.post("/api/workouts/sessions/start", json={"plan_id": plan["id"], "day_index": 0}, headers=auth).json()
    ex = [{**e, "completed": True} for e in s["exercises"]]
    done = client.patch(f"/api/workouts/sessions/{s['id']}", json={"exercises": ex, "status": "completed"}, headers=auth).json()
    assert done["status"] == "completed" and done["duration_minutes"] >= 1
    assert "first_workout" in done["new_achievements"]
    assert client.get("/api/workouts/stats", headers=auth).json()["total_completed"] == 1


def test_finishing_lists_only_newly_earned_achievements(client, auth):
    plan = client.post("/api/workouts/generate", json={"days_per_week": 3}, headers=auth).json()
    first = []
    for _ in range(2):
        s = client.post("/api/workouts/sessions/start", json={"plan_id": plan["id"], "day_index": 0}, headers=auth).json()
        first.append(client.patch(f"/api/workouts/sessions/{s['id']}", json={"status": "completed"}, headers=auth).json()["new_achievements"])
    assert "first_workout" in first[0]
    assert "first_workout" not in first[1]  # already earned, even though the user never opened it


def test_session_keeps_logged_sets(client, auth):
    """Weights and reps typed during a workout are saved and come back in history ("Last time")."""
    plan = client.post("/api/workouts/generate", json={"days_per_week": 3}, headers=auth).json()
    s = client.post("/api/workouts/sessions/start", json={"plan_id": plan["id"], "day_index": 0}, headers=auth).json()
    log = [{"kg": 20, "reps": 10, "done": True}, {"kg": 22.5, "reps": 8, "done": True}]
    ex = [{**s["exercises"][0], "set_log": log, "sets_done": 2}, *s["exercises"][1:]]
    r = client.patch(f"/api/workouts/sessions/{s['id']}", json={"exercises": ex, "status": "completed"}, headers=auth)
    assert r.status_code == 200, r.text
    hist = client.get("/api/workouts/sessions", headers=auth).json()
    assert hist[0]["exercises"][0]["set_log"] == log
    too_many = client.patch(f"/api/workouts/sessions/{s['id']}", json={"exercises": [{}] * 41}, headers=auth)
    assert too_many.status_code == 422


def test_demo_history_has_set_weights(client):
    tok = client.post("/api/auth/demo").json()["access_token"]
    hist = client.get("/api/workouts/sessions", headers={"Authorization": f"Bearer {tok}"}).json()
    logs = [x["set_log"] for w in hist for x in w["exercises"] if x.get("set_log")]
    assert logs and all(st["done"] and 1 <= st["reps"] <= 60 for log in logs for st in log)
    assert any(st["kg"] for log in logs for st in log)


def test_coach_demo_mode_uses_tools(client, auth):
    st = client.get("/api/coach/status", headers=auth).json()
    assert st["active_provider"] == "mock" and st["is_real_llm"] is False
    r = client.post("/api/coach/chat", json={"message": "How many calories should I consume?"}, headers=auth)
    assert r.status_code == 200, r.text
    msg = r.json()["message"]
    assert "calculate_calorie_target" in msg["tools_used"]
    assert "built-in rules" in msg["content"] and msg["provider"].startswith("mock")
    cid = r.json()["conversation_id"]
    r2 = client.post("/api/coach/chat", json={"message": "What workout should I do today?", "conversation_id": cid}, headers=auth)
    assert "generate_workout" in r2.json()["message"]["tools_used"]
    conv = client.get(f"/api/coach/conversations/{cid}", headers=auth).json()
    assert len(conv["messages"]) == 4


def test_demo_account(client):
    r = client.post("/api/auth/demo")
    assert r.status_code == 200 and r.json()["user"]["is_demo"]
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    d = client.get("/api/dashboard", headers=h).json()
    assert d["user"]["is_demo"] and len(d["weight"]["series"]) > 10 and d["workouts"]["total_completed"] > 10
    assert any(a["unlocked"] for a in d["achievements"])


def test_settings_and_password(client, auth):
    assert client.put("/api/settings", json={"unit_system": "imperial", "ai_provider_pref": "mock"}, headers=auth).json()["unit_system"] == "imperial"
    assert client.post("/api/settings/password", json={"current_password": "bad", "new_password": "newpass123"}, headers=auth).status_code == 400
    r = client.post("/api/settings/password", json={"current_password": "secret123", "new_password": "newpass123"}, headers=auth)
    assert r.status_code == 200
    assert client.get("/api/auth/me", headers=auth).status_code == 401  # old session signed out
    auth.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    assert client.get("/api/auth/me", headers=auth).status_code == 200


def test_recent_foods_are_distinct_and_newest_first(client, auth):
    base = {"meal": "lunch", "quantity_g": 150, "calories": 200, "protein_g": 10, "carbs_g": 20, "fat_g": 5, "source": "custom"}
    for name, day in [("Dal", "2026-11-01"), ("Roti", "2026-11-02"), ("dal", "2026-11-03")]:
        assert client.post("/api/nutrition/entries", json={**base, "name": name, "eaten_on": day}, headers=auth).status_code == 201
    names = [r["name"] for r in client.get("/api/nutrition/recent", headers=auth).json()]
    assert names == ["dal", "Roti"]
    assert client.get("/api/nutrition/recent").status_code == 401


def test_security_headers(client):
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["referrer-policy"] == "strict-origin-when-cross-origin"
