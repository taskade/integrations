from collections.abc import Generator
from typing import Any

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage

from taskade_client import client_from_credentials, require


class GetProjectMarkdownTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage]:
        project_id = require(tool_parameters, "project_id")
        client = client_from_credentials(self.runtime.credentials)
        item = client.call("exportProject", {"projectId": project_id})["item"]
        yield self.create_text_message(str(item["content"]))
