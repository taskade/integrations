from collections.abc import Generator
from typing import Any

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage

from taskade_client import client_from_credentials


class ListWorkspacesTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage]:
        client = client_from_credentials(self.runtime.credentials)
        items = client.call("listSpaces", {})["items"]
        workspaces = [{"id": item["id"], "name": item["name"]} for item in items]
        yield self.create_json_message({"workspaces": workspaces, "count": len(workspaces)})
