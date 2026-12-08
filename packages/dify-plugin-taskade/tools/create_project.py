from collections.abc import Generator
from typing import Any

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage

from taskade_client import clean, client_from_credentials, require

VIEWS = ("list", "table", "board", "calendar", "mindmap")


def build_body(tool_parameters: dict[str, Any]) -> dict[str, Any]:
    body: dict[str, Any] = {
        "spaceId": require(tool_parameters, "space_id"),
        "contentType": "text/markdown",
        "content": require(tool_parameters, "content"),
    }
    view = clean(tool_parameters.get("view"))
    if view is not None:
        if view not in VIEWS:
            raise ValueError(f"The parameter 'view' must be one of: {', '.join(VIEWS)}.")
        body["view"] = view
    return body


class CreateProjectTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage]:
        body = build_body(tool_parameters)
        client = client_from_credentials(self.runtime.credentials)
        project = client.call("createProject", body)["item"]
        yield self.create_json_message({"project": project})
