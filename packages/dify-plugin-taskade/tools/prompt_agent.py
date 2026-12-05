from collections.abc import Generator
from typing import Any

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage

from taskade_client import AGENT_TIMEOUT, client_from_credentials, require


class PromptAgentTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage]:
        body = {
            "spaceId": require(tool_parameters, "space_id"),
            "agentId": require(tool_parameters, "agent_id"),
            "prompt": require(tool_parameters, "prompt"),
        }
        client = client_from_credentials(self.runtime.credentials)
        reply = client.call("promptAgent", body, timeout=AGENT_TIMEOUT)
        yield self.create_text_message(str(reply["summary"]))
