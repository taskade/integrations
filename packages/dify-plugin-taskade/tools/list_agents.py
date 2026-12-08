from collections.abc import Generator
from typing import Any

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage

from taskade_client import client_from_credentials, require


class ListAgentsTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage]:
        space_id = require(tool_parameters, "space_id")
        client = client_from_credentials(self.runtime.credentials)
        items = client.call("listAgents", {"spaceId": space_id})["items"]
        # Leave out the tool list of each agent: it can be long, and Prompt AI Agent does not need it.
        agents = [{"id": a["id"], "name": a.get("name"), "description": a.get("description")} for a in items]
        yield self.create_json_message({"agents": agents, "count": len(agents)})
