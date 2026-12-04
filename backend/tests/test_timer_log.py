"""Logging a finished interval or yoga timer as a workout."""


def test_timer_counts_as_a_workout_everywhere(client, auth):
    r = client.post("/api/workouts/sessions/timer", json={"name": "Tabata", "seconds": 250, "kind": "intervals", "rounds": 8}, headers=auth)
    assert r.status_code == 201
    s = r.json()
    assert s["status"] == "completed" and s["duration_minutes"] == 4 and s["exercises"] == [] and s["name"] == "Tabata"
    assert client.get("/api/workouts/sessions", headers=auth).json()[0]["id"] == s["id"]
    assert client.get("/api/workouts/stats", headers=auth).json()["total_completed"] >= 1
    # pages that read workouts still work with a session that has no exercises
    for url in ("/api/workouts/muscles", "/api/workouts/weekly", "/api/workouts/lifts", "/api/progress/report?weeks=4",
                "/api/progress/patterns?weeks=4", "/api/buddies", "/api/dashboard", "/api/settings/export"):
        assert client.get(url, headers=auth).status_code == 200, url


def test_timer_log_checks_input(client, auth):
    assert client.post("/api/workouts/sessions/timer", json={"name": "x", "seconds": 30}, headers=auth).status_code == 422
    assert client.post("/api/workouts/sessions/timer", json={"name": "", "seconds": 600}, headers=auth).status_code == 422
    assert client.post("/api/workouts/sessions/timer", json={"name": "Yoga", "seconds": 600}).status_code == 401
