from collections.abc import Generator
from typing import Any

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage

from taskade_client import client_from_credentials, require


class CompleteTaskTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage]:
        body = {
            "projectId": require(tool_parameters, "project_id"),
            "taskId": require(tool_parameters, "task_id"),
        }
        client = client_from_credentials(self.runtime.credentials)
        task = client.call("completeTask", body)["item"]
        yield self.create_json_message({"task": task})
