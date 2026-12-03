"""Health measures you choose to track: add, log, ranges, typo checks, privacy."""
from datetime import date, timedelta


def _add(client, auth, **kw):
    return client.post("/api/progress/measures", json={"name": "Resting heart rate", "unit": "bpm", "better": "down", **kw}, headers=auth)


def test_presets_and_add(client, auth):
    r = client.get("/api/progress/measures", headers=auth).json()
    assert r["measures"] == [] and any(p["name"] == "Sleep" for p in r["presets"])
    m = _add(client, auth)
    assert m.status_code == 201 and m.json()["latest"] is None
    assert _add(client, auth, name="resting HEART rate").status_code == 409


def test_logging_change_and_trend(client, auth):
    m = _add(client, auth).json()
    today = date.today()
    for back, v in ((45, 70), (20, 66), (0, 63)):
        r = client.post(f"/api/progress/measures/{m['id']}/entries", json={"value": v, "recorded_on": (today - timedelta(days=back)).isoformat()}, headers=auth)
        assert r.status_code == 201, r.text
    s = r.json()
    assert s["latest"]["value"] == 63 and s["change_30d"] == -7 and s["trend"] == "down" and s["good"] is True
    assert s["count"] == 3 and s["spark"] == [70, 66, 63]
    short = client.get(f"/api/progress/measures/{m['id']}?range=1m", headers=auth).json()
    assert [p["value"] for p in short["points"]] == [66, 63] and short["stats"] == {"min": 63, "max": 66, "average": 64.5}
    assert len(client.get(f"/api/progress/measures/{m['id']}?range=all", headers=auth).json()["points"]) == 3
    assert client.get(f"/api/progress/measures/{m['id']}?range=5y", headers=auth).status_code == 422


def test_typos_and_dates_refused(client, auth):
    m = _add(client, auth).json()
    bad = client.post(f"/api/progress/measures/{m['id']}/entries", json={"value": 650}, headers=auth)
    assert bad.status_code == 422 and "between 25 and 220 bpm" in bad.json()["detail"]
    future = (date.today() + timedelta(days=2)).isoformat()
    assert client.post(f"/api/progress/measures/{m['id']}/entries", json={"value": 60, "recorded_on": future}, headers=auth).status_code == 422
    free = _add(client, auth, name="Grip strength", unit="kg", better="up").json()
    assert client.post(f"/api/progress/measures/{free['id']}/entries", json={"value": 650}, headers=auth).status_code == 201  # own measures: no range


def test_edit_delete_and_privacy(client, auth, second_user):
    m = _add(client, auth).json()
    client.post(f"/api/progress/measures/{m['id']}/entries", json={"value": 60}, headers=auth)
    eid = client.get(f"/api/progress/measures/{m['id']}", headers=auth).json()["points"][0]["id"]
    assert client.get(f"/api/progress/measures/{m['id']}", headers=second_user).status_code == 404
    assert client.delete(f"/api/progress/measures/{m['id']}/entries/{eid}", headers=second_user).status_code == 404
    assert client.post(f"/api/progress/measures/{m['id']}/entries", json={"value": 60}, headers=second_user).status_code == 404
    ed = client.put(f"/api/progress/measures/{m['id']}", json={"name": "Morning pulse", "unit": "bpm", "better": "down"}, headers=auth)
    assert ed.json()["name"] == "Morning pulse"
    assert client.delete(f"/api/progress/measures/{m['id']}/entries/{eid}", headers=auth).status_code == 204
    assert client.delete(f"/api/progress/measures/{m['id']}", headers=auth).status_code == 204
    assert client.get("/api/progress/measures", headers=auth).json()["measures"] == []
