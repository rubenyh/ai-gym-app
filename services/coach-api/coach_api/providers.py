"""Model provider adapter. The model gets text in and returns JSON text; it has no tools."""

from __future__ import annotations

from typing import Any, Literal, Protocol

import httpx
from pydantic import BaseModel

from .config import Settings

Task = Literal["interpret", "generate"]


class ProviderError(Exception):
    """Recoverable provider failure. `code` goes to the client; provider text never does."""

    MESSAGES = {
        "quota_exceeded": "The coach is busy right now. Try again later.",
        "provider_unavailable": "The coach is temporarily unavailable. Try again.",
        "provider_timeout": "The coach took too long. Try again.",
        "safety_blocked": "The coach could not answer this request. Rephrase it and try again.",
        "empty_response": "The coach returned no answer. Try again.",
        "provider_error": "The coach is not available right now.",
    }

    def __init__(self, code: str, retryable: bool = True):
        super().__init__(code)
        self.code, self.retryable, self.message = code, retryable, self.MESSAGES[code]


class ModelProvider(Protocol):
    name: str

    async def complete(self, task: Task, system: str, prompt: str, schema: type[BaseModel]) -> str:
        """Return raw JSON text (validated in code afterwards) or raise ProviderError."""
        ...


class OpenAIProvider:
    """OpenAI Chat Completions with JSON-schema structured output. Model name comes from OPENAI_MODEL (O-08).

    `max_retries=0`: the SDK retries twice by default, which would hide extra calls inside the caller's asyncio
    deadline. Each `complete` is one HTTP call. No `temperature`: reasoning models reject it.
    """

    def __init__(self, api_key: str, model: str, max_output_tokens: int, client: Any = None):
        if client is None:
            from openai import AsyncOpenAI  # imported lazily so tests never need credentials

            client = AsyncOpenAI(api_key=api_key, max_retries=0)
        self._client = client
        self._model = model
        self._max_tokens = max_output_tokens
        self.name = f"openai:{model}"

    async def complete(self, task: Task, system: str, prompt: str, schema: type[BaseModel]) -> str:
        import openai

        try:
            response = await self._client.chat.completions.create(
                model=self._model,
                messages=[{"role": "system", "content": system}, {"role": "user", "content": prompt}],
                # strict=False: strict mode needs every property required; the validator checks the result anyway.
                response_format={"type": "json_schema", "json_schema": {
                    "name": task, "schema": schema.model_json_schema(by_alias=True), "strict": False}},
                max_completion_tokens=self._max_tokens,
            )
        except openai.APITimeoutError:  # subclass of APIConnectionError: keep it first
            raise ProviderError("provider_timeout") from None
        except openai.APIConnectionError:
            raise ProviderError("provider_unavailable") from None
        except openai.APIStatusError as e:
            if e.status_code == 429:  # rate limit and insufficient_quota
                raise ProviderError("quota_exceeded") from None
            if e.status_code in (408, 504):
                raise ProviderError("provider_timeout") from None
            if e.status_code >= 500:
                raise ProviderError("provider_unavailable") from None
            raise ProviderError("provider_error", retryable=False) from None  # bad key/model/request: config issue
        except (httpx.TimeoutException, TimeoutError):
            raise ProviderError("provider_timeout") from None

        choice = response.choices[0] if response.choices else None
        if choice is None:
            raise ProviderError("empty_response")
        if choice.finish_reason == "content_filter" or getattr(choice.message, "refusal", None):
            raise ProviderError("safety_blocked")
        text = choice.message.content
        if not text or not text.strip():
            raise ProviderError("empty_response")
        return text  # finish_reason 'length' surfaces as invalid JSON and goes through the single repair


def provider_from_settings(settings: Settings) -> ModelProvider | None:
    """None means 'coach unavailable' (503). Never substitutes a fake provider."""
    if settings.provider != "openai" or not settings.openai_api_key or not settings.openai_model:
        return None
    return OpenAIProvider(settings.openai_api_key, settings.openai_model, settings.max_output_tokens)
