"""Training blocks: 4/6/8 weeks with deload weeks, the week's focus, deload sessions and progression after them."""
from datetime import date, timedelta

import pytest

from app.routers import workouts as wr
from app.services import program_service as ps


def _plan(client, auth):
    return client.post("/api/workouts/generate", json={"days_per_week": 3, "use_ai": False}, headers=auth).json()


def _at(monkeypatch, d: date):
    monkeypatch.setattr(wr, "local_today", lambda: d)


def test_schedule_phases_and_deloads():
    assert [ps.phase_of(w, 4, [4]) for w in range(1, 5)] == ["settle", "build", "push", "deload"]
    assert [ps.phase_of(w, 8, [4, 8]) for w in range(1, 9)] == ["settle", "build", "push", "deload", "build", "build", "push", "deload"]
    mon = ps.make(6, "monday", date(2026, 12, 4))  # a Friday
    assert mon["start_on"] == "2026-12-07" and mon["deload_weeks"] == [6]
    assert ps.make(4, "monday", date(2026, 12, 7))["start_on"] == "2026-12-14"  # on a Monday, "next Monday" is a week away
    with pytest.raises(ps.ProgramError):
        ps.make(5, "today", date(2026, 12, 4))
    s = ps.state({"weeks": 6, "start_on": "2026-12-01", "deload_weeks": [6]}, date(2026, 12, 9))
    assert s["status"] == "active" and s["week"] == 2 and s["phase"] == "build" and s["next_deload_on"] == "2027-01-05"
    assert s["end_on"] == "2027-01-11" and len(s["schedule"]) == 6
    assert ps.state({"weeks": 6, "start_on": "2026-12-07", "deload_weeks": [6]}, date(2026, 12, 4))["starts_in"] == 3
    assert ps.state({"weeks": 4, "start_on": "2026-11-01", "deload_weeks": [4]}, date(2026, 12, 4))["status"] == "finished"


def test_start_and_stop_a_block(client, auth):
    p = _plan(client, auth)
    assert p["program"] is None and p["is_saved"] is False
    r = client.put(f"/api/workouts/plans/{p['id']}/program", json={"weeks": 8}, headers=auth)
    assert r.status_code == 200
    out = r.json()
    assert out["is_saved"] is True
    prog = out["program"]
    assert prog["status"] == "active" and prog["week"] == 1 and prog["phase"] == "settle" and prog["deload_weeks"] == [4, 8]
    assert prog["start_on"] == date.today().isoformat() and prog["text"]
    assert client.get("/api/workouts/plans/active", headers=auth).json()["program"]["weeks"] == 8
    assert client.put(f"/api/workouts/plans/{p['id']}/program", json={"weeks": 5}, headers=auth).status_code == 422
    assert client.delete(f"/api/workouts/plans/{p['id']}/program", headers=auth).json()["program"] is None


def test_deload_week_halves_sets_and_holds_weight(client, auth, monkeypatch):
    p = _plan(client, auth)
    client.put(f"/api/workouts/plans/{p['id']}/program", json={"weeks": 4}, headers=auth)
    ex = p["days"][0]["exercises"][0]
    eid, sets = ex["exercise_id"], ex["sets"]
    # week 1: log every set at the top of the range, so normal progression would add weight
    s = client.post("/api/workouts/sessions/start", json={"plan_id": p["id"], "day_index": 0}, headers=auth).json()
    top = int(ex["reps"].split("–")[-1].split()[0]) if "sec" not in ex["reps"] else 40
    log = [{"kg": 40, "reps": top, "done": True}] * sets
    exs = [{**e, "set_log": log, "completed": True} if e["exercise_id"] == eid else e for e in s["exercises"]]
    client.patch(f"/api/workouts/sessions/{s['id']}", json={"exercises": exs, "status": "completed"}, headers=auth)

    _at(monkeypatch, date.today() + timedelta(days=21))  # week 4: deload
    plan = client.get(f"/api/workouts/plans/{p['id']}", headers=auth).json()
    assert plan["program"]["deload"] is True and plan["program"]["title"] == "Deload"
    d = client.post("/api/workouts/sessions/start", json={"plan_id": p["id"], "day_index": 0}, headers=auth).json()
    first = next(e for e in d["exercises"] if e["exercise_id"] == eid)
    assert first["deload"] is True and first["planned_sets"] == sets and first["sets"] == max(1, sets - sets // 2)
    if "sec" not in ex["reps"]:
        assert first["target"]["action"] == "deload" and first["target"]["kg"] == 40  # no weight jump this week
    # finish the deload lighter; the next week picks up from week 1's numbers, not the deload's
    exs = [{**e, "set_log": [{"kg": 30, "reps": 5, "done": True}], "completed": True} if e["exercise_id"] == eid else e for e in d["exercises"]]
    client.patch(f"/api/workouts/sessions/{d['id']}", json={"exercises": exs, "status": "completed"}, headers=auth)

    _at(monkeypatch, date.today() + timedelta(days=28))  # block over: back to normal
    plan = client.get(f"/api/workouts/plans/{p['id']}", headers=auth).json()
    assert plan["program"]["status"] == "finished"
    n = client.post("/api/workouts/sessions/start", json={"plan_id": p["id"], "day_index": 0}, headers=auth).json()
    nxt = next(e for e in n["exercises"] if e["exercise_id"] == eid)
    assert "deload" not in nxt and nxt["sets"] == sets
    if "sec" not in ex["reps"]:
        assert nxt["target"]["action"] == "add_weight" and nxt["target"]["last_kg"] == 40


def test_routines_and_quick_workouts_ignore_the_block(client, auth, monkeypatch):
    p = _plan(client, auth)
    client.put(f"/api/workouts/plans/{p['id']}/program", json={"weeks": 4}, headers=auth)
    _at(monkeypatch, date.today() + timedelta(days=22))
    q = client.post("/api/workouts/sessions/start", json={}, headers=auth).json()
    assert not any(e.get("deload") for e in q["exercises"])


def test_blocks_are_private(client, auth, second_user):
    p = _plan(client, auth)
    assert client.put(f"/api/workouts/plans/{p['id']}/program", json={"weeks": 6}, headers=second_user).status_code == 404
    assert client.delete(f"/api/workouts/plans/{p['id']}/program", headers=second_user).status_code == 404


def test_demo_runs_a_block(client):
    t = client.post("/api/auth/demo", json={}).json()["access_token"]
    prog = client.get("/api/workouts/plans/active", headers={"Authorization": f"Bearer {t}"}).json()["program"]
    assert prog["weeks"] == 6 and prog["week"] == 2 and prog["phase"] == "build"
