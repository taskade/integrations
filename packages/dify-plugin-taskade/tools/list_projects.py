from collections.abc import Generator
from typing import Any

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage

from taskade_client import client_from_credentials, completed_filter, require


def build_body(tool_parameters: dict[str, Any]) -> dict[str, Any]:
    body: dict[str, Any] = {"spaceId": require(tool_parameters, "space_id")}
    completed = completed_filter(tool_parameters.get("status"))
    if completed is not None:
        body["completed"] = completed
    return body


class ListProjectsTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage]:
        body = build_body(tool_parameters)
        client = client_from_credentials(self.runtime.credentials)
        items = client.call("listProjects", body)["items"]
        projects = [{"id": p["id"], "name": p.get("name"), "completed": p.get("completed")} for p in items]
        yield self.create_json_message({"projects": projects, "count": len(projects)})
