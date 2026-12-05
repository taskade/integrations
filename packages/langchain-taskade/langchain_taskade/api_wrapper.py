"""A small client for the Taskade Action API v2."""

from __future__ import annotations

import re
from typing import Any

import httpx
from langchain_core.tools import ToolException
from langchain_core.utils import secret_from_env
from pydantic import BaseModel, ConfigDict, Field, SecretStr

DEFAULT_BASE_URL = "https://www.taskade.com/api/v2"

# A token holds only visible ASCII characters. httpx names the whole header value in
# the error for another character, so the key is checked before each request.
_TOKEN = re.compile(r"[\x21-\x7e]+")


class TaskadeAPIWrapper(BaseModel):
    """Calls the Taskade Action API v2 with a personal access token or an OAuth2 token.

    The API key comes from the `api_key` argument or from the `TASKADE_API_KEY`
    environment variable. Create a personal access token at
    https://www.taskade.com/settings/api.
    """

    model_config = ConfigDict(extra="forbid")

    api_key: SecretStr = Field(
        default_factory=secret_from_env(
            "TASKADE_API_KEY",
            error_message=(
                "Set the TASKADE_API_KEY environment variable or pass api_key. "
                "Create a token at https://www.taskade.com/settings/api."
            ),
        )
    )
    base_url: str = DEFAULT_BASE_URL
    timeout: float = 120.0

    def call(self, operation: str, body: dict[str, Any]) -> dict[str, Any]:
        """Send `POST <base_url>/<operation>` and return the JSON reply.

        Raises `ToolException` when the request fails or the reply is not `ok`, so
        that an agent can read the error and try again. The message has the API
        error code and message, and the `Retry-After` wait when the API sends one.
        """
        api_key = self.api_key.get_secret_value().strip()
        if not _TOKEN.fullmatch(api_key):
            msg = (
                "The Taskade API key is empty, or holds a space, a line break or "
                "another character that a token cannot hold. Copy the token again "
                "from https://www.taskade.com/settings/api."
            )
            raise ToolException(msg)
        try:
            response = httpx.post(
                f"{self.base_url}/{operation}",
                json=body,
                headers={"Authorization": f"Bearer {api_key}"},
                timeout=self.timeout,
            )
        except httpx.HTTPError as exc:
            # Name only the error class: the request holds the token.
            msg = f"Could not reach the Taskade API: {type(exc).__name__}"
            raise ToolException(msg) from None
        retry_after = response.headers.get("Retry-After")
        retry = f" (retry after {retry_after} seconds)" if retry_after else ""
        try:
            data = response.json()
        except ValueError:
            msg = (
                f"Taskade API {operation} returned HTTP {response.status_code}.{retry}"
            )
            raise ToolException(msg) from None
        if (
            response.is_error
            or not isinstance(data, dict)
            or data.get("ok") is not True
        ):
            error = data if isinstance(data, dict) else {}
            code = error.get("code") or "ERROR"
            message = error.get("message") or "no message"
            msg = (
                f"Taskade API {operation} failed with HTTP {response.status_code} "
                f"{code}: {message}{retry}"
            )
            raise ToolException(msg)
        return data
