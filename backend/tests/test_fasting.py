"""Intermittent fasting: start, end, edit, history, limits and privacy."""
from datetime import UTC, datetime, timedelta

from app.services import fasting_service as svc


def _iso(t: datetime) -> str:
    return t.replace(microsecond=0).isoformat()


def ago(**kw) -> str:
    return _iso(datetime.now(UTC) - timedelta(**kw))


def test_start_and_end_a_fast(client, auth):
    r = client.post("/api/fasting/start", json={"target_hours": 16, "started_at": ago(hours=17)}, headers=auth)
    assert r.status_code == 201
    a = r.json()["active"]
    assert a["target_hours"] == 16 and a["active"] and a["goal_met"] and 16.9 < a["hours"] < 17.1
    assert a["started_at"].endswith("Z") and a["goal_at"] > a["started_at"]
    o = client.post("/api/fasting/end", headers=auth).json()
    assert o["active"] is None and len(o["history"]) == 1
    h = o["history"][0]
    assert h["goal_met"] and not h["active"] and h["ended_at"]
    assert o["stats"] == {"fasts_30d": 1, "goals_met_30d": 1, "longest_hours": h["hours"], "average_hours": round(h["hours"], 1)}


def test_ending_right_away_cancels(client, auth):
    client.post("/api/fasting/start", json={"target_hours": 16}, headers=auth)
    o = client.post("/api/fasting/end", headers=auth).json()
    assert o["active"] is None and o["history"] == []


def test_one_fast_at_a_time(client, auth):
    client.post("/api/fasting/start", json={"target_hours": 14}, headers=auth)
    r = client.post("/api/fasting/start", json={"target_hours": 14}, headers=auth)
    assert r.status_code == 409


def test_goal_and_time_limits(client, auth):
    assert client.post("/api/fasting/start", json={"target_hours": 36}, headers=auth).status_code == 422
    assert client.post("/api/fasting/start", json={"target_hours": 8}, headers=auth).status_code == 422
    r = client.post("/api/fasting/start", json={"target_hours": 16, "started_at": ago(hours=40)}, headers=auth)
    assert r.status_code == 422 and "36 hours" in r.json()["detail"]
    r = client.post("/api/fasting/start", json={"target_hours": 16, "started_at": ago(hours=-2)}, headers=auth)
    assert r.status_code == 422 and "future" in r.json()["detail"]
    assert client.post("/api/fasting/end", headers=auth).status_code == 404


def test_ending_before_it_started_is_refused(client, auth):
    client.post("/api/fasting/start", json={"target_hours": 16, "started_at": ago(hours=2)}, headers=auth)
    r = client.post("/api/fasting/end", json={"ended_at": ago(hours=3)}, headers=auth)
    assert r.status_code == 422 and "after the start" in r.json()["detail"]


def test_edit_times_and_no_overlaps(client, auth):
    client.post("/api/fasting/start", json={"target_hours": 16, "started_at": ago(hours=30)}, headers=auth)
    first = client.post("/api/fasting/end", json={"ended_at": ago(hours=14)}, headers=auth).json()["history"][0]
    assert 15.9 < first["hours"] < 16.1 and first["goal_met"]
    client.post("/api/fasting/start", json={"target_hours": 12, "started_at": ago(hours=10)}, headers=auth)
    o = client.get("/api/fasting", headers=auth).json()
    # moving the current fast's start into the earlier fast is refused
    r = client.patch(f"/api/fasting/{o['active']['id']}", json={"started_at": ago(hours=20)}, headers=auth)
    assert r.status_code == 422 and "overlap" in r.json()["detail"]
    # a real correction is fine, and so is a new goal
    r = client.patch(f"/api/fasting/{o['active']['id']}", json={"started_at": ago(hours=12), "target_hours": 18}, headers=auth)
    assert r.status_code == 200 and r.json()["active"]["target_hours"] == 18 and not r.json()["active"]["goal_met"]
    r = client.patch(f"/api/fasting/{first['id']}", json={"ended_at": ago(hours=25)}, headers=auth)
    assert r.json()["history"][0]["hours"] < 6 and not r.json()["history"][0]["goal_met"]


def test_delete_and_privacy(client, auth, second_user):
    client.post("/api/fasting/start", json={"target_hours": 16, "started_at": ago(hours=5)}, headers=auth)
    fid = client.post("/api/fasting/end", headers=auth).json()["history"][0]["id"]
    assert client.patch(f"/api/fasting/{fid}", json={"target_hours": 12}, headers=second_user).status_code == 404
    assert client.delete(f"/api/fasting/{fid}", headers=second_user).status_code == 404
    assert client.get("/api/fasting", headers=second_user).json()["history"] == []
    assert client.delete(f"/api/fasting/{fid}", headers=auth).status_code == 204
    assert client.get("/api/fasting", headers=auth).json()["history"] == []


def test_times_with_a_zone_are_stored_in_utc():
    t = datetime(2026, 11, 27, 20, 0, tzinfo=UTC).astimezone()
    assert svc.to_utc(t) == datetime(2026, 11, 27, 20, 0)
    assert svc.iso(datetime(2026, 11, 27, 20, 0)) == "2026-11-27T20:00:00Z"


def test_export_includes_fasts(client, auth):
    import io
    import json
    import zipfile
    client.post("/api/fasting/start", json={"target_hours": 16, "started_at": ago(hours=3)}, headers=auth)
    data = json.loads(zipfile.ZipFile(io.BytesIO(client.get("/api/settings/export", headers=auth).content)).read("fitai-data.json"))
    assert len(data["fasts"]) == 1 and data["fasts"][0]["active"]
