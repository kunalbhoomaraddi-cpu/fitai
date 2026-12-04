"""When Gemini refuses (e.g. 'User location is not supported' from a blocked server region), Groq answers instead,
for the coach chat and every one-shot AI feature; the built-in rules only step in when neither can."""
import json

import pytest

from app.ai import provider as prov
from app.ai.gemini import GeminiProvider
from app.ai.groq import GroqProvider
from app.ai.provider import FailoverProvider, ProviderError, get_provider, get_providers, quick
from app.config import get_settings

BLOCKED = ProviderError("Gemini rejected the request: User location is not supported for the API use.", status=400)


@pytest.fixture
def both_keys(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "gemini_api_key", "g-key")
    monkeypatch.setattr(s, "groq_api_key", "q-key")
    monkeypatch.setattr(s, "ai_provider", "auto")
    calls = {"gemini": 0, "groq": 0, "groq_bodies": []}

    def gemini_post(self, model, body):
        calls["gemini"] += 1
        raise BLOCKED

    def groq_post(self, body):
        calls["groq"] += 1
        calls["groq_bodies"].append(body)
        msgs = body["messages"]
        if isinstance(msgs[-1]["content"], list):  # a photo
            return {"choices": [{"message": {"role": "assistant", "content": "<think>hmm</think>" + json.dumps(
                {"is_food": True, "items": [{"name": "Dal", "grams": 200, "calories": 230, "protein_g": 14, "carbs_g": 30, "fat_g": 6, "confidence": 0.8}]})}}]}
        if body.get("response_format"):
            return {"choices": [{"message": {"role": "assistant", "content": json.dumps(
                {"coach_note": "Add a rep each week.", "recommendation": "Walk after dinner.", "tip": "Drink water.",
                 "summary": "Steady.", "highlights": [], "next_steps": []})}}]}
        if body.get("tools") and not any(m["role"] == "tool" for m in msgs):
            return {"choices": [{"message": {"role": "assistant", "content": None, "tool_calls": [
                {"id": "t1", "type": "function", "function": {"name": "calculate_macros", "arguments": "{}"}}]}}]}
        return {"choices": [{"message": {"role": "assistant", "content": "Aim for 145 g of protein today."}}]}

    monkeypatch.setattr(GeminiProvider, "_post", gemini_post)
    monkeypatch.setattr(GroqProvider, "_post", groq_post)
    return calls


def test_order_and_failover_for_one_shot_requests(both_keys):
    chain = get_providers()
    assert [p.name for p in chain] == ["gemini", "groq"]
    p = get_provider()
    assert isinstance(p, FailoverProvider) and p.name == "gemini"
    out = json.loads(p.generate_json("sys", "prompt"))
    assert out["coach_note"] and p.name == "groq" and p.label.startswith("groq:")
    assert both_keys["gemini"] >= 1 and both_keys["groq"] == 1
    assert [x.name for x in get_providers("groq")] == ["groq", "gemini"]  # a user's own choice goes first


def test_quick_shares_the_time_limit(both_keys):
    p = quick(get_provider(), 20)
    assert all(m.max_retries == 0 for m in p.chain)
    assert p.chain[1].timeout == 10


def test_coach_answers_with_groq_when_gemini_is_blocked(client, auth, both_keys):
    r = client.post("/api/coach/chat", json={"message": "How much protein today?"}, headers=auth)
    assert r.status_code == 200
    d = r.json()
    assert d["is_real_llm"] is True and d["notice"] is None
    assert d["message"]["provider"].startswith("groq:") and "calculate_macros" in d["message"]["tools_used"]
    chat_bodies = [b for b in both_keys["groq_bodies"] if b.get("tools") is not None or b["messages"][-1]["role"] == "tool"]
    assert chat_bodies and all(b["model"] == "openai/gpt-oss-120b" and b["reasoning_effort"] == "low" and b["max_tokens"] >= 4096 for b in chat_bodies)
    assert "145 g" in d["message"]["content"]


def test_other_ai_features_use_groq(client, auth, both_keys):
    w = client.post("/api/workouts/generate", json={"days_per_week": 3, "use_ai": True}, headers=auth).json()
    assert w["generated_by"].startswith("fitai_engine+llm:groq") and w["coach_note"] == "Add a rep each week."


def test_meal_photo_falls_back_to_groq_vision(client, auth, both_keys, monkeypatch):
    from app.services import meal_photo_service as mps
    monkeypatch.setattr(mps, "_ai_jpeg", lambda raw: "aGVsbG8=")
    out = mps.analyze(b"x", user_id=1)
    assert out["model"] == f"groq:{get_settings().groq_vision_model}" and out["items"][0]["calories"] > 0
    vision = both_keys["groq_bodies"][-1]
    assert vision["model"] == get_settings().groq_vision_model and vision["reasoning_effort"] == "none"
    assert vision["messages"][-1]["content"][1]["image_url"]["url"].startswith("data:image/jpeg;base64,")


def test_rules_only_when_every_service_fails(client, auth, both_keys, monkeypatch):
    monkeypatch.setattr(GroqProvider, "_post", lambda self, body: (_ for _ in ()).throw(ProviderError("Groq error 401")))
    d = client.post("/api/coach/chat", json={"message": "protein?"}, headers=auth).json()
    assert d["is_real_llm"] is False and d["message"]["provider"].startswith("mock")
    assert d["notice"].startswith("Gemini and Groq are unavailable") and "location" in d["notice"] and "Groq: Groq error 401" in d["notice"]
    with pytest.raises(ProviderError, match="Gemini: .*location.*; Groq: Groq error 401"):
        get_provider().generate_json("s", "p")


def test_single_service_is_used_directly(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "gemini_api_key", "")
    monkeypatch.setattr(s, "groq_api_key", "q-key")
    assert isinstance(get_provider(), GroqProvider)
    assert prov.ai_status()["backups"] == []


def test_choosing_the_built_in_rules_still_works(both_keys, monkeypatch):
    assert get_providers("mock") == [] and get_provider("mock").name == "mock"
    monkeypatch.setattr(get_settings(), "ai_provider", "mock")  # server set to rules only
    assert get_providers() == [] and get_provider().name == "mock"
    assert [p.name for p in get_providers("groq")] == ["groq", "gemini"]  # a user's own choice still wins
