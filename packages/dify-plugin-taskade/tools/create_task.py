from collections.abc import Generator
from typing import Any

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage

from taskade_client import client_from_credentials, require

MAX_TASK_LENGTH = 2000


def build_body(tool_parameters: dict[str, Any]) -> dict[str, Any]:
    project_id = require(tool_parameters, "project_id")
    content = require(tool_parameters, "content")
    if len(content) > MAX_TASK_LENGTH:
        raise ValueError(f"The task text has {len(content)} characters. The limit is {MAX_TASK_LENGTH}.")
    return {
        "projectId": project_id,
        "tasks": [{"contentType": "text/markdown", "content": content, "placement": "beforeend"}],
    }


class CreateTaskTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage]:
        body = build_body(tool_parameters)
        client = client_from_credentials(self.runtime.credentials)
        task = client.call("createTask", body)["items"][0]
        yield self.create_json_message({"task": task, "project_id": body["projectId"]})
