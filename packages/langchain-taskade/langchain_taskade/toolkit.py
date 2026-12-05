"""A LangChain toolkit with every Taskade tool."""

from __future__ import annotations

from langchain_core.tools import BaseTool, BaseToolkit
from pydantic import Field

from langchain_taskade.api_wrapper import TaskadeAPIWrapper
from langchain_taskade.tools import (
    TaskadeCompleteTaskTool,
    TaskadeCreateTaskTool,
    TaskadeExportProjectTool,
    TaskadeListAgentsTool,
    TaskadeListProjectsTool,
    TaskadeListTasksTool,
    TaskadeListWorkspacesTool,
    TaskadePromptAgentTool,
)


class TaskadeToolkit(BaseToolkit):
    """The Taskade tools for a LangChain or LangGraph agent.

    All the tools share one `TaskadeAPIWrapper`, so they use the same token.
    """

    api_wrapper: TaskadeAPIWrapper = Field(default_factory=TaskadeAPIWrapper)

    def get_tools(self) -> list[BaseTool]:
        """Return the Taskade tools."""
        return [
            TaskadeListWorkspacesTool(api_wrapper=self.api_wrapper),
            TaskadeListProjectsTool(api_wrapper=self.api_wrapper),
            TaskadeListTasksTool(api_wrapper=self.api_wrapper),
            TaskadeExportProjectTool(api_wrapper=self.api_wrapper),
            TaskadeCreateTaskTool(api_wrapper=self.api_wrapper),
            TaskadeCompleteTaskTool(api_wrapper=self.api_wrapper),
            TaskadeListAgentsTool(api_wrapper=self.api_wrapper),
            TaskadePromptAgentTool(api_wrapper=self.api_wrapper),
        ]
