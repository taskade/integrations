from typing import Any

from dify_plugin import ToolProvider
from dify_plugin.errors.tool import ToolProviderCredentialValidationError

from taskade_client import TaskadeAPIError, TaskadeClient


class TaskadeProvider(ToolProvider):
    def _validate_credentials(self, credentials: dict[str, Any]) -> None:
        """Check the token with the read-only listSpaces call."""
        try:
            TaskadeClient(credentials.get("api_key", ""), timeout=20).call("listSpaces", {})
        except TaskadeAPIError as exc:
            if exc.status_code in (401, 403):
                raise ToolProviderCredentialValidationError("Invalid Taskade personal access token.") from None
            raise ToolProviderCredentialValidationError(str(exc)) from None
