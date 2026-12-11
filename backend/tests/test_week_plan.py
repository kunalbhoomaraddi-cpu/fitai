"""Weekly meal plans: variety and meal-prep styles, day targets, prep guide, grocery list, privacy."""
from datetime import date


def _week(client, h, **kw):
    r = client.post("/api/diet/week", json=kw, headers=h)
    assert r.status_code == 201, r.text
    return r.json()


def _lunch_dinner(day):
    return [m["template_id"] for m in day["plan"]["meals"] if m["meal_type"] in ("lunch", "dinner")]


def test_variety_week(client, auth):
    w = _week(client, auth)
    assert w["style"] == "variety" and len(w["days"]) == 7 and w["days"][0]["date"] == date.today().isoformat()
    for i in range(1, 7):  # a lunch or dinner isn't repeated on back-to-back days when there's a choice
        assert not set(_lunch_dinner(w["days"][i])) & set(_lunch_dinner(w["days"][i - 1]))
    assert w["dishes"] >= 12  # 13 to 18 across 60 start dates (usually 15-16); seeded by user and date
    t = client.get("/api/profile/targets", headers=auth).json()["calories"]["calorie_target"]
    for d in w["days"]:
        assert abs(d["plan"]["totals"]["calories"] - t) <= t * 0.04  # each day within ~3% of its target


def test_prep_week_repeats_lunch_and_dinner_in_two_batches(client, auth):
    w = _week(client, auth, style="prep", start="monday")
    first = date.fromisoformat(w["days"][0]["date"])
    assert first.weekday() == 0 and first > date.today()
    a = [_lunch_dinner(d) for d in w["days"]]
    assert a[0] == a[1] == a[2] and a[3] == a[4] == a[5] == a[6] and a[0] != a[3]
    batches = w["prep"]
    assert [b["covers"] for b in batches] == [["Mon", "Tue", "Wed"], ["Thu", "Fri", "Sat", "Sun"]]
    assert batches[0]["cook_day"] == "Sun" and batches[1]["cook_day"] == "Wed"
    assert all(len(r["days"]) >= 2 and r["grams"] > 0 for b in batches for r in b["cook"])
    assert "3 to 4 days" in w["safety"] and "rice" in w["safety"].lower()


def test_week_starting_today_cooks_today(client, auth):
    w = _week(client, auth, style="prep")
    assert w["prep"][0]["cook_day"] == "Today"


def test_rest_days_get_their_own_targets(client, auth):
    client.post("/api/workouts/generate", json={"training_days": ["Mon", "Wed", "Fri"]}, headers=auth)
    client.put("/api/profile/macros", json={"rest_day_carbs_pct": 30}, headers=auth)
    w = _week(client, auth, start="monday")
    by_type = {d["weekday"]: d for d in w["days"]}
    assert by_type["Mon"]["day_type"] == "training" and by_type["Tue"]["day_type"] == "rest"
    assert by_type["Mon"]["plan"]["targets"]["calorie_target"] > by_type["Tue"]["plan"]["targets"]["calorie_target"]


def test_vegan_week_stays_vegan(client, auth):
    w = _week(client, auth, diet_preference="vegan")
    banned = {"paneer", "curd", "milk", "egg", "egg_white", "chicken_breast", "fish", "ghee", "greek_yogurt", "whey", "salmon", "turkey", "cottage_cheese"}
    assert not {it["food_key"] for d in w["days"] for m in d["plan"]["meals"] for it in m["items"]} & banned


def test_days_work_like_day_plans_and_grocery(client, auth):
    w = _week(client, auth)
    day = w["days"][2]["plan"]
    r = client.post(f"/api/diet/plans/{day['id']}/regenerate-meal", json={"slot": 1}, headers=auth)
    assert r.status_code == 200
    assert client.delete(f"/api/diet/plans/{day['id']}", headers=auth).status_code == 409  # delete the week instead
    assert all(p["id"] != day["id"] for p in client.get("/api/diet/plans", headers=auth).json())  # week days stay out of the day list
    g = client.get(f"/api/diet/week/{w['id']}/grocery", headers=auth).json()
    assert g["days"] == 7 and sum(len(x["items"]) for x in g["groups"]) >= 10
    assert client.get("/api/diet/week/latest", headers=auth).json()["id"] == w["id"]


def test_week_privacy_and_delete(client, auth, second_user):
    w = _week(client, auth)
    assert client.get(f"/api/diet/week/{w['id']}", headers=second_user).status_code == 404
    assert client.get(f"/api/diet/week/{w['id']}/grocery", headers=second_user).status_code == 404
    assert client.delete(f"/api/diet/week/{w['id']}", headers=second_user).status_code == 404
    assert client.delete(f"/api/diet/week/{w['id']}", headers=auth).status_code == 204
    assert client.get(f"/api/diet/plans/{w['days'][0]['plan']['id']}", headers=auth).status_code == 404
    assert client.get("/api/diet/week/latest", headers=auth).json() is None
    assert client.post("/api/diet/week", json={"style": "chaos"}, headers=auth).status_code == 422
