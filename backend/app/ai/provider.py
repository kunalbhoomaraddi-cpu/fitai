"""LLM provider abstraction. Each provider keeps its own native message history inside a
`state` dict so tool-calling round-trips (incl. Gemini thought signatures) are preserved exactly."""
from __future__ import annotations

import logging
from abc import ABC, abstractmethod
from dataclasses import dataclass, field

from app.config import get_settings

log = logging.getLogger("fitai.ai")


class ProviderError(Exception):
    """Raised when an LLM provider can't serve a request (bad key, quota, outage)."""

    def __init__(self, message: str, retryable: bool = False, status: int | None = None):
        super().__init__(message)
        self.retryable = retryable
        self.status = status


@dataclass
class ToolCall:
    id: str
    name: str
    args: dict


@dataclass
class LLMResult:
    text: str = ""
    tool_calls: list[ToolCall] = field(default_factory=list)


@dataclass
class ToolSpec:
    name: str
    description: str
    parameters: dict  # JSON schema (type: object)


class LLMProvider(ABC):
    name: str = "base"
    model: str = ""
    is_real_llm: bool = True

    @property
    def label(self) -> str:
        return f"{self.name}:{self.model}" if self.model else self.name

    @abstractmethod
    def start(self, system: str, history: list[tuple[str, str]], user_message: str) -> dict: ...

    @abstractmethod
    def step(self, state: dict, tools: list[ToolSpec] | None) -> LLMResult: ...

    @abstractmethod
    def add_tool_results(self, state: dict, results: list[tuple[ToolCall, dict]]) -> None: ...

    @abstractmethod
    def generate_json(self, system: str, prompt: str) -> str: ...


def available_providers() -> dict:
    s = get_settings()
    return {"gemini": bool(s.gemini_api_key), "groq": bool(s.groq_api_key), "mock": True}


def get_providers(preference: str | None = None) -> list[LLMProvider]:
    """Every configured AI service, best first: user preference -> server default -> Gemini -> Groq."""
    from app.ai.gemini import GeminiProvider
    from app.ai.groq import GroqProvider

    s = get_settings()
    avail = available_providers()
    chosen = next((p for p in (preference, s.ai_provider) if p and p != "auto"), None)
    if chosen == "mock":
        return []  # the user (or server) chose FitAI's built-in rules
    order: list[str] = []
    for p in (preference, s.ai_provider, "gemini", "groq"):
        if p and p not in ("auto", "mock") and p not in order:
            order.append(p)
    out: list[LLMProvider] = []
    for p in order:
        if p == "gemini" and avail["gemini"]:
            out.append(GeminiProvider(s.gemini_api_key, s.gemini_model, s.gemini_fallback_model))
        elif p == "groq" and avail["groq"]:
            out.append(GroqProvider(s.groq_api_key, s.groq_model, s.groq_vision_model))
    return out


class FailoverProvider(LLMProvider):
    """Several AI services behind one face. One-shot requests (JSON, photos) go to the first; if it refuses or is
    down (for example Gemini blocking a server's region), the next one answers. `name` and `label` report the
    service that answered last, so plans and tips record where their text came from. The coach chat keeps a
    conversation in one service's own format, so it switches services itself (see agent.run_coach)."""

    def __init__(self, chain: list[LLMProvider]):
        self.chain = chain
        self.active = chain[0]

    @property
    def name(self) -> str:  # type: ignore[override]
        return self.active.name

    @property
    def model(self) -> str:  # type: ignore[override]
        return self.active.model

    @property
    def vision_label(self) -> str | None:
        return getattr(self.active, "vision_label", None)

    @property
    def can_see_images(self) -> bool:
        return any(hasattr(p, "generate_json_with_image") for p in self.chain)

    def _each(self, call, members: list[LLMProvider] | None = None):
        last: ProviderError | None = None
        why: list[str] = []
        for p in members or self.chain:
            try:
                out = call(p)
                self.active = p
                return out
            except ProviderError as e:
                log.warning("AI service %s failed (%s); trying the next one", p.name, e)
                last = e
                why.append(f"{p.name.title()}: {e}")
        if last and len(why) > 1:
            raise ProviderError("; ".join(why), retryable=last.retryable, status=last.status)
        raise last or ProviderError("No AI service could answer")

    def generate_json(self, system: str, prompt: str) -> str:
        return self._each(lambda p: p.generate_json(system, prompt))

    def generate_json_with_image(self, system: str, prompt: str, image_b64: str, mime: str = "image/jpeg") -> str:
        seeing = [p for p in self.chain if hasattr(p, "generate_json_with_image")]
        return self._each(lambda p: p.generate_json_with_image(system, prompt, image_b64, mime), seeing)

    # chat-style calls go to the first service; the coach handles switching between services itself
    def start(self, system, history, user_message):
        return self.active.start(system, history, user_message)

    def step(self, state, tools):
        return self.active.step(state, tools)

    def add_tool_results(self, state, results):
        return self.active.add_tool_results(state, results)


def get_provider(preference: str | None = None) -> LLMProvider:
    """One provider to call: the configured services with automatic failover, or the rule-based coach if none."""
    from app.ai.mock import MockProvider

    chain = get_providers(preference)
    if not chain:
        return MockProvider()
    return chain[0] if len(chain) == 1 else FailoverProvider(chain)


def ai_status(preference: str | None = None) -> dict:
    p = get_provider(preference)
    s = get_settings()
    return {
        "active_provider": p.name, "model": p.model, "is_real_llm": p.is_real_llm,
        "backups": [b.name for b in getattr(p, "chain", [])[1:]],
        "configured": available_providers(), "server_default": s.ai_provider,
        "message": None if p.is_real_llm else
        "The AI coach isn't connected, so answers come from FitAI's built-in rules. "
        "They still use your real numbers. (Setup: add GEMINI_API_KEY to backend/.env.)",
    }


def quick(provider: LLMProvider, seconds: float = 8.0) -> LLMProvider:
    """Tighten a provider for AI work that has a built-in fallback (the dashboard tip, meal plans, workout
    notes, check-in summaries), so a slow AI service can't keep someone waiting for minutes: no retries
    and a time limit, after which the caller uses FitAI's own engine and says so.
    Coach chats and meal photos keep the normal, more patient settings because they have no fallback."""
    if isinstance(provider, FailoverProvider):  # share the time between the services
        for p in provider.chain:
            quick(p, seconds / len(provider.chain))
        return provider
    # With a backup model (Gemini) the budget is split, so a rate-limited or failing main model is still
    # rescued by the backup while the total wait stays within `seconds`.
    has_backup = bool(getattr(provider, "fallback_model", None)) and provider.fallback_model != getattr(provider, "model", None)
    if hasattr(provider, "timeout"):
        provider.timeout = seconds / 2 if has_backup else seconds
    if hasattr(provider, "max_retries"):
        provider.max_retries = 0
    return provider
