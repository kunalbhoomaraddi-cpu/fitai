"""Sentences the server writes use the user's own units (lb for imperial users)."""
from datetime import date, timedelta

from app.services import checkin_service as cs
from app.utils import units as U


def test_weight_helper():
    assert U.weight(80.7, "metric") == "80.7 kg"
    assert U.weight(80.7, "imperial") == "177.9 lb"
    assert U.weight(-0.48, "imperial", 2, signed=True) == "-1.06 lb"
    assert U.weight(-0.48, None, 2, signed=True) == "-0.48 kg"


def _weigh(client, auth, start=82.0, days=28):
    for i in range(days):
        d = (date.today() - timedelta(days=days - 1 - i)).isoformat()
        client.post("/api/progress/weights", json={"recorded_on": d, "weight_kg": round(start - i * 0.07, 1)}, headers=auth)


def test_progress_insights_in_pounds(client, auth):
    _weigh(client, auth)
    metric = client.get("/api/progress/analysis", headers=auth).json()["insights"]
    assert any("kg a week" in i["text"] for i in metric)
    client.put("/api/settings", json={"unit_system": "imperial"}, headers=auth)
    insights = client.get("/api/progress/analysis", headers=auth).json()["insights"]
    trend = next(i["text"] for i in insights if i["title"].startswith("Weight trend"))
    goal = next(i["text"] for i in insights if i["title"] == "Goal progress")
    assert "lb a week" in trend and " kg" not in trend
    assert goal.count(" lb") == 2 and " kg" not in goal
    ach = client.get("/api/progress/achievements", headers=auth).json()
    first_kg = next(a for a in (ach["achievements"] if isinstance(ach, dict) else ach) if a["code"] == "first_kg")
    assert "2.2 lb" in first_kg["description"]
    rule = client.post("/api/progress/ai-analysis", json={}, headers=auth).json()
    assert " kg" not in rule["summary"]


def test_checkin_rule_text_in_pounds():
    f = {"goal": "weight_loss", "units": "imperial", "achievements": [],
         "workouts": {"done": 3, "planned": 3, "minutes": 120},
         "nutrition": {"days_logged": 6, "protein_days": 5, "avg_protein_g": 140, "protein_target_g": 140},
         "weight": {"change_kg": -0.5, "losing_too_fast": False, "weigh_ins": 5}, "score": 90}
    wins = " ".join(cs.rule_summary(f)["wins"])
    assert "dropped 1.1 lb" in wins
    fast = {**f, "weight": {"change_kg": -1.4, "losing_too_fast": True, "weigh_ins": 5}}
    assert any("3.1 lb" in x for x in cs.rule_summary(fast)["focus"])
