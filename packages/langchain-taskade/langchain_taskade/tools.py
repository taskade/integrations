"""LangChain tools for Taskade workspaces, projects, tasks and AI agents."""

from __future__ import annotations

from typing import Any

from langchain_core.tools import BaseTool
from pydantic import BaseModel, Field

from langchain_taskade.api_wrapper import TaskadeAPIWrapper


class _TaskadeTool(BaseTool):
    """Shared fields of the Taskade tools."""

    api_wrapper: TaskadeAPIWrapper = Field(default_factory=TaskadeAPIWrapper)
    # Return API errors to the model as text, so that the agent can fix its input.
    handle_tool_error: bool = True


class _NoInput(BaseModel):
    pass


class _SpaceInput(BaseModel):
    space_id: str = Field(
        min_length=1, description="The workspace ID, from taskade_list_workspaces"
    )


class _ListProjectsInput(_SpaceInput):
    completed: bool | None = Field(
        default=None,
        description="Set false for open projects only, true for completed ones only. "
        "Leave it out to list both.",
    )


class _ProjectInput(BaseModel):
    project_id: str = Field(
        min_length=1, description="The project ID, from taskade_list_projects"
    )


class _ListTasksInput(_ProjectInput):
    completed: bool | None = Field(
        default=None,
        description="Set false for open tasks only, true for completed ones only. "
        "Leave it out to list both.",
    )
    limit: int = Field(default=100, ge=1, le=1000, description="Max tasks to return")
    after: str | None = Field(
        default=None,
        description="For the next page: the id of the last task of the previous page",
    )


class _CreateTaskInput(_ProjectInput):
    content: str = Field(
        min_length=1, max_length=2000, description="The task text, in Markdown"
    )


class _TaskInput(_ProjectInput):
    task_id: str = Field(
        min_length=1, description="The task ID, from taskade_list_tasks"
    )


class _PromptAgentInput(_SpaceInput):
    agent_id: str = Field(
        min_length=1, description="The AI agent ID, from taskade_list_agents"
    )
    prompt: str = Field(min_length=1, description="The message to send to the AI agent")


class TaskadeListWorkspacesTool(_TaskadeTool):
    """List the Taskade workspaces that the token can read."""

    name: str = "taskade_list_workspaces"
    description: str = (
        "List the Taskade workspaces that you can access. "
        "Returns the id and name of each one."
    )
    args_schema: type[BaseModel] = _NoInput

    def _run(self, **kwargs: Any) -> Any:
        return self.api_wrapper.call("listSpaces", {})["items"]


class TaskadeListProjectsTool(_TaskadeTool):
    """List the projects in a Taskade workspace."""

    name: str = "taskade_list_projects"
    description: str = (
        "List the projects in a Taskade workspace. "
        "Returns the id, name and completed flag of each project."
    )
    args_schema: type[BaseModel] = _ListProjectsInput

    def _run(self, space_id: str, completed: bool | None = None, **kwargs: Any) -> Any:
        body: dict[str, Any] = {"spaceId": space_id}
        if completed is not None:
            body["completed"] = completed
        return self.api_wrapper.call("listProjects", body)["items"]


class TaskadeListTasksTool(_TaskadeTool):
    """List the tasks in a Taskade project."""

    name: str = "taskade_list_tasks"
    description: str = (
        "List the tasks in a Taskade project. Returns the id, text and completed "
        "flag of each task, and the parentId of each subtask. One call returns at "
        "most `limit` tasks (up to 1000). To read the next page, call again with "
        "after set to the id of the last task."
    )
    args_schema: type[BaseModel] = _ListTasksInput

    def _run(
        self,
        project_id: str,
        completed: bool | None = None,
        limit: int = 100,
        after: str | None = None,
        **kwargs: Any,
    ) -> Any:
        body: dict[str, Any] = {"projectId": project_id, "limit": limit}
        if completed is not None:
            body["completed"] = completed
        if after is not None:
            body["after"] = after
        return self.api_wrapper.call("listTasks", body)["items"]


class TaskadeExportProjectTool(_TaskadeTool):
    """Read a whole Taskade project as Markdown."""

    name: str = "taskade_export_project"
    description: str = (
        "Read a whole Taskade project as Markdown, the same text as Export as "
        "Markdown in the Taskade app."
    )
    args_schema: type[BaseModel] = _ProjectInput

    def _run(self, project_id: str, **kwargs: Any) -> str:
        data = self.api_wrapper.call("exportProject", {"projectId": project_id})
        return str(data["item"]["content"])


class TaskadeCreateTaskTool(_TaskadeTool):
    """Add a task at the end of a Taskade project."""

    name: str = "taskade_create_task"
    description: str = (
        "Add a task at the end of a Taskade project. Returns the new task with its id."
    )
    args_schema: type[BaseModel] = _CreateTaskInput

    def _run(self, project_id: str, content: str, **kwargs: Any) -> Any:
        body = {
            "projectId": project_id,
            "tasks": [
                {
                    "contentType": "text/markdown",
                    "content": content,
                    "placement": "beforeend",
                }
            ],
        }
        return self.api_wrapper.call("createTask", body)["items"][0]


class TaskadeCompleteTaskTool(_TaskadeTool):
    """Mark a Taskade task as complete."""

    name: str = "taskade_complete_task"
    description: str = (
        "Mark a task in a Taskade project as complete. A repeating task moves to its "
        "next due date instead, and the reply sets recurred to true."
    )
    args_schema: type[BaseModel] = _TaskInput

    def _run(self, project_id: str, task_id: str, **kwargs: Any) -> Any:
        body = {"projectId": project_id, "taskId": task_id}
        return self.api_wrapper.call("completeTask", body)["item"]


class TaskadeListAgentsTool(_TaskadeTool):
    """List the AI agents in a Taskade workspace."""

    name: str = "taskade_list_agents"
    description: str = (
        "List the Taskade AI agents in a workspace. Returns the id, name and "
        "description of each agent."
    )
    args_schema: type[BaseModel] = _SpaceInput

    def _run(self, space_id: str, **kwargs: Any) -> Any:
        items = self.api_wrapper.call("listAgents", {"spaceId": space_id})["items"]
        return [
            {"id": item["id"], "name": item["name"], "description": item["description"]}
            for item in items
        ]


class TaskadePromptAgentTool(_TaskadeTool):
    """Send a prompt to a Taskade AI agent and return its answer."""

    name: str = "taskade_prompt_agent"
    description: str = (
        "Send a message to a Taskade AI agent and return its answer. The agent uses "
        "its own knowledge and tools in Taskade. Each prompt uses Taskade AI credits."
    )
    args_schema: type[BaseModel] = _PromptAgentInput

    def _run(self, space_id: str, agent_id: str, prompt: str, **kwargs: Any) -> str:
        body = {"spaceId": space_id, "agentId": agent_id, "prompt": prompt}
        return str(self.api_wrapper.call("promptAgent", body)["summary"])
