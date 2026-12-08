"""OpenAI adapter (real code path, fake openai client), request budget, concurrency and cancellation."""

from __future__ import annotations

import asyncio
import json
import time
from dataclasses import replace
from types import SimpleNamespace

import httpx
import httpx2
import openai
import pytest
from openai.types.chat import ChatCompletion

from coach_api.models import DraftContent, Intent
from coach_api.providers import OpenAIProvider, provider_from_settings

from conftest import BASE_SETTINGS, TOKEN, FakeData, Harness, ScriptedProvider, draft, ex, new_id, profile

PLAN = draft({1: [ex("catalog:0001"), ex("catalog:0002")], 3: [ex("catalog:0003"), ex("catalog:0004")]})
AUTH = {"Authorization": f"Bearer {TOKEN}"}


def completion(content, finish_reason="stop", refusal=None, choices=True) -> ChatCompletion:
    message = {"role": "assistant", "content": content, "refusal": refusal}
    return ChatCompletion.model_validate({
        "id": "c", "object": "chat.completion", "created": 0, "model": "configured-model",
        "choices": [{"index": 0, "message": message, "finish_reason": finish_reason}] if choices else []})


def ok(payload) -> ChatCompletion:
    return completion(json.dumps(payload))


class FakeCompletions:
    """Stands in for client.chat.completions; each queued item is a response or an exception."""

    def __init__(self, *items):
        self.items, self.calls = list(items), []

    async def create(self, **kwargs):
        self.calls.append(kwargs)
        item = self.items.pop(0)
        if isinstance(item, BaseException):
            raise item
        return item


def openai_provider(*items) -> tuple[OpenAIProvider, FakeCompletions]:
    completions = FakeCompletions(*items)
    client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
    return OpenAIProvider("unused", "configured-model", 1234, client=client), completions


def body(rid=None, text="Build me a plan"):
    return {"requestId": rid or new_id(), "mode": "create", "programId": None, "baseRevision": None, "preferencesText": text}


# ------------------------------------------------------------------ OpenAI adapter


def test_openai_adapter_structured_output_end_to_end():
    provider, completions = openai_provider(ok({}), ok(PLAN))
    h = Harness(FakeData(profile()), provider)
    r = h.client.post("/v1/coach/drafts", json=body(), headers=AUTH).json()
    assert r["status"] == "ready" and provider.name == "openai:configured-model"
    interpret, generate = completions.calls
    for call, schema in ((interpret, Intent), (generate, DraftContent)):
        assert call["model"] == "configured-model" and call["max_completion_tokens"] == 1234
        assert "tools" not in call and "temperature" not in call
        fmt = call["response_format"]
        assert fmt["type"] == "json_schema" and fmt["json_schema"]["schema"] == schema.model_json_schema(by_alias=True)
        system, user = call["messages"]
        assert system["role"] == "system" and "untrusted" in system["content"] and user["role"] == "user"
    gen_schema = generate["response_format"]["json_schema"]["schema"]
    assert gen_schema["additionalProperties"] is False and "days" in gen_schema["properties"]
    assert "exerciseKey" in gen_schema["$defs"]["DraftExercise"]["properties"]  # camelCase like the validator


_REQ = httpx2.Request("POST", "https://api.openai.com/v1/chat/completions")


def _status_error(cls, code):
    return cls("upstream detail", response=httpx2.Response(code, request=_REQ), body={"message": "upstream detail"})


@pytest.mark.parametrize("item,code,retryable", [
    (_status_error(openai.RateLimitError, 429), "quota_exceeded", True),
    (_status_error(openai.InternalServerError, 503), "provider_unavailable", True),
    (_status_error(openai.APIStatusError, 504), "provider_timeout", True),
    (_status_error(openai.BadRequestError, 400), "provider_error", False),
    (_status_error(openai.AuthenticationError, 401), "provider_error", False),
    (_status_error(openai.NotFoundError, 404), "provider_error", False),
    (openai.APITimeoutError(request=_REQ), "provider_timeout", True),
    (openai.APIConnectionError(request=_REQ), "provider_unavailable", True),
    (httpx.ReadTimeout("slow"), "provider_timeout", True),
    (completion(None, refusal="I can't help with that."), "safety_blocked", True),
    (completion(None, finish_reason="content_filter"), "safety_blocked", True),
    (completion(None, choices=False), "empty_response", True),
    (completion("  "), "empty_response", True),
])
def test_openai_failures_are_recoverable_and_leak_nothing(item, code, retryable):
    provider, completions = openai_provider(item)
    data = FakeData(profile())
    h = Harness(data, provider)
    r = h.client.post("/v1/coach/drafts", json=body(), headers=AUTH)
    out = r.json()
    assert r.status_code == 200 and out["status"] == "failed"
    assert out["error"]["code"] == code and out["error"]["retryable"] is retryable
    assert "upstream detail" not in r.text and len(completions.calls) == 1  # no retry loop, no repair on provider errors
    assert data.drafts[out["draftId"]]["status"] == "failed"
    assert set(data.calls) <= {"begin_request", "get_context", "save_draft"}  # nothing touches plans


def test_settings_build_openai_provider_without_retries():
    settings = replace(BASE_SETTINGS, provider="openai", openai_api_key="sk-test", openai_model="m")
    provider = provider_from_settings(settings)
    assert provider.name == "openai:m" and provider._client.max_retries == 0
    assert provider_from_settings(replace(settings, openai_model=None)) is None


# ------------------------------------------------------------------ one budget for DB + model calls


class SlowData(FakeData):
    def __init__(self, slow: str, seconds: float):
        super().__init__(profile())
        self.slow, self.seconds = slow, seconds

    async def begin_request(self, *a):
        if self.slow == "begin_request":
            await asyncio.sleep(self.seconds)
        return await super().begin_request(*a)

    async def get_context(self):
        if self.slow == "get_context":
            await asyncio.sleep(self.seconds)
        return await super().get_context()


def test_budget_covers_database_calls():
    for slow, status in (("get_context", 200), ("begin_request", 504)):
        data = SlowData(slow, 5)
        h = Harness(data, ScriptedProvider(generate=[PLAN]), replace(BASE_SETTINGS, timeout_seconds=0.5))
        started = time.monotonic()
        r = h.client.post("/v1/coach/drafts", json=body(), headers=AUTH)
        assert time.monotonic() - started < 2
        out = r.json()
        assert r.status_code == status and (out.get("error") or out)["retryable"] is True
        if status == 200:
            assert out["status"] == "failed" and out["error"]["code"] == "timeout"
            assert data.drafts[out["draftId"]]["status"] == "failed"
        assert h.provider.calls == []


# ------------------------------------------------------------------ concurrency and cancellation


def _asgi(h: Harness):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=h.client.app), base_url="http://t")


def test_concurrent_duplicate_request_runs_model_once():
    h = Harness(FakeData(profile()), ScriptedProvider(interpret=[("sleep", 0.3)], generate=[PLAN]))

    async def go():
        async with _asgi(h) as api:
            b = body()
            return await asyncio.gather(*(api.post("/v1/coach/drafts", json=b, headers=AUTH) for _ in range(2)))

    a, b = asyncio.run(go())
    assert a.json()["draftId"] == b.json()["draftId"]
    assert sorted([a.json()["status"], b.json()["status"]]) == ["pending", "ready"]
    assert len(h.data.drafts) == 1 and h.provider.count("interpret") == 1 and h.provider.count("generate") == 1


def test_cancel_while_generating_is_not_flipped_by_late_result():
    h = Harness(FakeData(profile()), ScriptedProvider(interpret=[("sleep", 0.3)], generate=[PLAN]))

    async def go():
        async with _asgi(h) as api:
            task = asyncio.create_task(api.post("/v1/coach/drafts", json=body(), headers=AUTH))
            await asyncio.sleep(0.1)
            (draft_id,) = h.data.drafts
            assert (await api.post(f"/v1/coach/drafts/{draft_id}/cancel", headers=AUTH)).json()["status"] == "cancelled"
            return draft_id, await task

    draft_id, late = asyncio.run(go())
    assert late.json()["status"] == "cancelled" and late.json()["draft"] is None
    assert h.data.drafts[draft_id]["status"] == "cancelled"


def test_cors_only_for_configured_web_origins(harness):
    preflight = {"Origin": "http://localhost:8081", "Access-Control-Request-Method": "POST",
                 "Access-Control-Request-Headers": "authorization,content-type"}
    closed = harness().client.options("/v1/coach/drafts", headers=preflight)
    assert "access-control-allow-origin" not in closed.headers
    h = harness(cors_origins=("http://localhost:8081",))
    opened = h.client.options("/v1/coach/drafts", headers=preflight)
    assert opened.headers["access-control-allow-origin"] == "http://localhost:8081"
    other = h.client.options("/v1/coach/drafts", headers={**preflight, "Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in other.headers
