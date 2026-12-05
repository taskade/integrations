"""A small client for the Taskade Action API v2 (https://www.taskade.com/docs)."""

from __future__ import annotations

from typing import Any

import requests

BASE_URL = "https://www.taskade.com/api/v2"
USER_AGENT = "taskade-dify-plugin/0.1.0"
DEFAULT_TIMEOUT = 30
# An AI agent can take more time to answer. main.py allows 120 seconds for each tool call.
AGENT_TIMEOUT = 110


class TaskadeAPIError(Exception):
    def __init__(self, message: str, status_code: int | None = None):
        super().__init__(message)
        self.status_code = status_code


def clean(value: Any) -> str | None:
    """Return a stripped string, or None for a missing or empty value."""
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def require(tool_parameters: dict[str, Any], name: str) -> str:
    """Return a required text parameter, or raise an error that names it."""
    value = clean(tool_parameters.get(name))
    if value is None:
        raise ValueError(f"The parameter '{name}' is required.")
    return value


def completed_filter(status: Any) -> bool | None:
    """Turn the optional status select (open or completed) into the API's completed flag."""
    status = clean(status)
    if status == "open":
        return False
    if status == "completed":
        return True
    return None


class TaskadeClient:
    def __init__(self, token: str, timeout: int = DEFAULT_TIMEOUT):
        token = (token or "").strip()
        if not token:
            raise TaskadeAPIError("A Taskade personal access token is required.", 401)
        self._session = requests.Session()
        self._session.headers.update(
            {
                "Authorization": f"Bearer {token}",
                "Accept": "application/json",
                "User-Agent": USER_AGENT,
            }
        )
        self._timeout = timeout

    def call(self, operation: str, body: dict[str, Any], timeout: int | None = None) -> dict[str, Any]:
        """Send POST /api/v2/<operation> and return the JSON reply.

        Every reply has an `ok` flag. A reply that is not ok raises TaskadeAPIError with the
        API code and message. The error text never holds the token.
        """
        try:
            response = self._session.post(
                f"{BASE_URL}/{operation}",
                json=body,
                timeout=timeout or self._timeout,
            )
        except requests.RequestException as exc:
            raise TaskadeAPIError(f"Could not reach the Taskade API: {exc.__class__.__name__}") from None

        try:
            data = response.json()
        except ValueError:
            data = None

        if response.status_code >= 400 or not isinstance(data, dict) or data.get("ok") is not True:
            error = data if isinstance(data, dict) else {}
            code = error.get("code") or response.reason or "ERROR"
            message = error.get("message") or "no message"
            text = f"Taskade API {operation} failed with HTTP {response.status_code} {code}: {message}"
            if response.status_code == 429 and response.headers.get("Retry-After"):
                text += f" Try again in {response.headers['Retry-After']} seconds."
            raise TaskadeAPIError(text, response.status_code)
        return data


def client_from_credentials(credentials: dict[str, Any]) -> TaskadeClient:
    return TaskadeClient(credentials.get("api_key", ""))
