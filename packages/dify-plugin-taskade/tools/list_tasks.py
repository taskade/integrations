from collections.abc import Generator
from typing import Any

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage

from taskade_client import clean, client_from_credentials, completed_filter, require

DEFAULT_LIMIT = 100


def build_body(tool_parameters: dict[str, Any]) -> dict[str, Any]:
    limit = tool_parameters.get("limit")
    try:
        limit = int(limit) if limit not in (None, "") else DEFAULT_LIMIT
    except (TypeError, ValueError):
        raise ValueError("The parameter 'limit' must be a whole number from 1 to 1000.") from None
    if not 1 <= limit <= 1000:
        raise ValueError("The parameter 'limit' must be a whole number from 1 to 1000.")

    body: dict[str, Any] = {"projectId": require(tool_parameters, "project_id"), "limit": limit}
    completed = completed_filter(tool_parameters.get("status"))
    if completed is not None:
        body["completed"] = completed
    after = clean(tool_parameters.get("after"))
    if after is not None:
        body["after"] = after
    return body


class ListTasksTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage]:
        body = build_body(tool_parameters)
        client = client_from_credentials(self.runtime.credentials)
        tasks = client.call("listTasks", body)["items"]
        yield self.create_json_message({"tasks": tasks, "count": len(tasks)})
