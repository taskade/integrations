"""The LangChain standard unit tests for tools."""

from __future__ import annotations

from typing import Any

from langchain_core.tools import BaseTool
from langchain_tests.unit_tests import ToolsUnitTests

from langchain_taskade import (
    TaskadeAPIWrapper,
    TaskadeCompleteTaskTool,
    TaskadeCreateTaskTool,
    TaskadeExportProjectTool,
    TaskadeListAgentsTool,
    TaskadeListProjectsTool,
    TaskadeListTasksTool,
    TaskadeListWorkspacesTool,
    TaskadePromptAgentTool,
)


class _TaskadeToolTests(ToolsUnitTests):
    tool_class: type[BaseTool]
    example: dict[str, Any] = {}

    @property
    def tool_constructor(self) -> type[BaseTool]:
        return self.tool_class

    @property
    def tool_constructor_params(self) -> dict[str, Any]:
        return {"api_wrapper": TaskadeAPIWrapper(api_key="token")}

    @property
    def tool_invoke_params_example(self) -> dict[str, Any]:
        return self.example

    @property
    def init_from_env_params(
        self,
    ) -> tuple[dict[str, str], dict[str, Any], dict[str, Any]]:
        return (
            {"TASKADE_API_KEY": "token"},
            {},
            {"name": self.tool_class.model_fields["name"].default},
        )


class TestListWorkspaces(_TaskadeToolTests):
    tool_class = TaskadeListWorkspacesTool


class TestListProjects(_TaskadeToolTests):
    tool_class = TaskadeListProjectsTool
    example = {"space_id": "s1"}


class TestListTasks(_TaskadeToolTests):
    tool_class = TaskadeListTasksTool
    example = {"project_id": "p1", "completed": False}


class TestExportProject(_TaskadeToolTests):
    tool_class = TaskadeExportProjectTool
    example = {"project_id": "p1"}


class TestCreateTask(_TaskadeToolTests):
    tool_class = TaskadeCreateTaskTool
    example = {"project_id": "p1", "content": "Call Jane"}


class TestCompleteTask(_TaskadeToolTests):
    tool_class = TaskadeCompleteTaskTool
    example = {"project_id": "p1", "task_id": "t1"}


class TestListAgents(_TaskadeToolTests):
    tool_class = TaskadeListAgentsTool
    example = {"space_id": "s1"}


class TestPromptAgent(_TaskadeToolTests):
    tool_class = TaskadePromptAgentTool
    example = {"space_id": "s1", "agent_id": "a1", "prompt": "Hello"}
