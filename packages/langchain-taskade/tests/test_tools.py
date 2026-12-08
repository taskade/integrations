"""Offline tests: every tool sends the right request and reads the right reply."""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any

import httpx
import pytest
from langchain_core.tools import BaseTool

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
    TaskadeToolkit,
)

Sent = list[dict[str, Any]]


@pytest.fixture
def api(monkeypatch: pytest.MonkeyPatch) -> Callable[[int, Any], Sent]:
    """Replace httpx.post with a fake that records each request."""

    def reply_with(status: int, payload: Any) -> Sent:
        sent: Sent = []

        def fake_post(url: str, **kwargs: Any) -> httpx.Response:
            sent.append({"url": url, **kwargs})
            return httpx.Response(status, json=payload)

        monkeypatch.setattr(httpx, "post", fake_post)
        return sent

    return reply_with


def wrapper() -> TaskadeAPIWrapper:
    return TaskadeAPIWrapper(api_key="token")


def test_list_workspaces(api: Callable[[int, Any], Sent]) -> None:
    sent = api(200, {"ok": True, "items": [{"id": "s1", "name": "Team"}]})
    result = TaskadeListWorkspacesTool(api_wrapper=wrapper()).invoke({})
    assert result == [{"id": "s1", "name": "Team"}]
    assert sent[0]["url"] == "https://www.taskade.com/api/v2/listSpaces"
    assert sent[0]["json"] == {}
    assert sent[0]["headers"] == {"Authorization": "Bearer token"}


def test_list_projects(api: Callable[[int, Any], Sent]) -> None:
    sent = api(200, {"ok": True, "items": [{"id": "p1", "name": "Plan"}]})
    tool = TaskadeListProjectsTool(api_wrapper=wrapper())
    assert tool.invoke({"space_id": "s1", "completed": False}) == [
        {"id": "p1", "name": "Plan"}
    ]
    tool.invoke({"space_id": "s1"})
    assert sent[0]["url"].endswith("/listProjects")
    assert sent[0]["json"] == {"spaceId": "s1", "completed": False}
    assert sent[1]["json"] == {"spaceId": "s1"}


def test_list_tasks(api: Callable[[int, Any], Sent]) -> None:
    task = {"id": "t1", "text": "Write the brief", "completed": False}
    sent = api(200, {"ok": True, "items": [task]})
    tool = TaskadeListTasksTool(api_wrapper=wrapper())
    assert tool.invoke({"project_id": "p1"}) == [task]
    assert sent[0]["url"].endswith("/listTasks")
    assert sent[0]["json"] == {"projectId": "p1", "limit": 100}


def test_export_project(api: Callable[[int, Any], Sent]) -> None:
    item = {
        "id": "p1",
        "name": "Plan",
        "contentType": "text/markdown",
        "content": "# Plan",
    }
    sent = api(200, {"ok": True, "item": item})
    result = TaskadeExportProjectTool(api_wrapper=wrapper()).invoke(
        {"project_id": "p1"}
    )
    assert result == "# Plan"
    assert sent[0]["url"].endswith("/exportProject")
    assert sent[0]["json"] == {"projectId": "p1"}


def test_create_task(api: Callable[[int, Any], Sent]) -> None:
    sent = api(200, {"ok": True, "items": [{"id": "t2", "text": "Call Jane"}]})
    tool = TaskadeCreateTaskTool(api_wrapper=wrapper())
    result = tool.invoke({"project_id": "p1", "content": "Call Jane"})
    assert result == {"id": "t2", "text": "Call Jane"}
    assert sent[0]["url"].endswith("/createTask")
    assert sent[0]["json"] == {
        "projectId": "p1",
        "tasks": [
            {
                "contentType": "text/markdown",
                "content": "Call Jane",
                "placement": "beforeend",
            }
        ],
    }


def test_complete_task(api: Callable[[int, Any], Sent]) -> None:
    sent = api(200, {"ok": True, "item": {"id": "t1", "recurred": False}})
    tool = TaskadeCompleteTaskTool(api_wrapper=wrapper())
    assert tool.invoke({"project_id": "p1", "task_id": "t1"}) == {
        "id": "t1",
        "recurred": False,
    }
    assert sent[0]["url"].endswith("/completeTask")
    assert sent[0]["json"] == {"projectId": "p1", "taskId": "t1"}


def test_list_agents(api: Callable[[int, Any], Sent]) -> None:
    agent = {
        "id": "a1",
        "name": "Helper",
        "description": "Answers questions",
        "tools": {},
    }
    sent = api(200, {"ok": True, "items": [agent]})
    result = TaskadeListAgentsTool(api_wrapper=wrapper()).invoke({"space_id": "s1"})
    assert result == [
        {"id": "a1", "name": "Helper", "description": "Answers questions"}
    ]
    assert sent[0]["url"].endswith("/listAgents")
    assert sent[0]["json"] == {"spaceId": "s1"}


def test_prompt_agent(api: Callable[[int, Any], Sent]) -> None:
    sent = api(200, {"ok": True, "summary": "Done."})
    tool = TaskadePromptAgentTool(api_wrapper=wrapper())
    result = tool.invoke({"space_id": "s1", "agent_id": "a1", "prompt": "Hello"})
    assert result == "Done."
    assert sent[0]["url"].endswith("/promptAgent")
    assert sent[0]["json"] == {"spaceId": "s1", "agentId": "a1", "prompt": "Hello"}


def test_api_error_goes_back_to_the_model(api: Callable[[int, Any], Sent]) -> None:
    api(404, {"ok": False, "code": "NOT_FOUND", "message": "Project not found"})
    result = TaskadeListTasksTool(api_wrapper=wrapper()).invoke({"project_id": "p9"})
    assert (
        result
        == "Taskade API listTasks failed with HTTP 404 NOT_FOUND: Project not found"
    )


def test_reply_that_is_not_json(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        httpx, "post", lambda url, **kwargs: httpx.Response(502, text="Bad")
    )
    result = TaskadeListWorkspacesTool(api_wrapper=wrapper()).invoke({})
    assert result == "Taskade API listSpaces returned HTTP 502."


def test_tool_message_content_is_json(api: Callable[[int, Any], Sent]) -> None:
    api(200, {"ok": True, "items": [{"id": "s1", "name": "Team"}]})
    tool_call = {
        "name": "taskade_list_workspaces",
        "args": {},
        "id": "call_1",
        "type": "tool_call",
    }
    message = TaskadeListWorkspacesTool(api_wrapper=wrapper()).invoke(tool_call)
    assert json.loads(message.content) == [{"id": "s1", "name": "Team"}]


def test_api_key_from_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TASKADE_API_KEY", "from-env")
    assert TaskadeAPIWrapper().api_key.get_secret_value() == "from-env"


def test_missing_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("TASKADE_API_KEY", raising=False)
    with pytest.raises(ValueError, match="TASKADE_API_KEY"):
        TaskadeAPIWrapper()


def test_toolkit_shares_one_wrapper() -> None:
    api_wrapper = wrapper()
    tools = TaskadeToolkit(api_wrapper=api_wrapper).get_tools()
    assert [tool.name for tool in tools] == [
        "taskade_list_workspaces",
        "taskade_list_projects",
        "taskade_list_tasks",
        "taskade_export_project",
        "taskade_create_task",
        "taskade_complete_task",
        "taskade_list_agents",
        "taskade_prompt_agent",
    ]
    assert all(isinstance(tool, BaseTool) for tool in tools)
    assert all(tool.api_wrapper is api_wrapper for tool in tools)  # type: ignore[attr-defined]


@pytest.mark.parametrize(
    "error",
    [
        httpx.ConnectTimeout("timed out"),
        httpx.ConnectError("connection refused"),
    ],
)
def test_network_error_goes_back_to_the_model(
    monkeypatch: pytest.MonkeyPatch, error: httpx.HTTPError
) -> None:
    def fail(url: str, **kwargs: Any) -> httpx.Response:
        raise error

    monkeypatch.setattr(httpx, "post", fail)
    result = TaskadeListWorkspacesTool(api_wrapper=wrapper()).invoke({})
    assert result == f"Could not reach the Taskade API: {type(error).__name__}"


def test_rate_limit_passes_on_retry_after(monkeypatch: pytest.MonkeyPatch) -> None:
    payload = {"ok": False, "code": "TOO_MANY_REQUESTS", "message": "Slow down"}
    monkeypatch.setattr(
        httpx,
        "post",
        lambda url, **kwargs: httpx.Response(
            429, json=payload, headers={"Retry-After": "30"}
        ),
    )
    result = TaskadeListWorkspacesTool(api_wrapper=wrapper()).invoke({})
    assert result == (
        "Taskade API listSpaces failed with HTTP 429 TOO_MANY_REQUESTS: "
        "Slow down (retry after 30 seconds)"
    )


def test_ok_false_with_http_200(api: Callable[[int, Any], Sent]) -> None:
    api(200, {"ok": False})
    result = TaskadeListWorkspacesTool(api_wrapper=wrapper()).invoke({})
    assert result == "Taskade API listSpaces failed with HTTP 200 ERROR: no message"


def test_list_tasks_next_page(api: Callable[[int, Any], Sent]) -> None:
    sent = api(200, {"ok": True, "items": []})
    tool = TaskadeListTasksTool(api_wrapper=wrapper())
    tool.invoke({"project_id": "p1", "limit": 2, "after": "t2"})
    assert sent[0]["json"] == {"projectId": "p1", "limit": 2, "after": "t2"}
    assert "after" in tool.description


def test_api_key_is_trimmed(api: Callable[[int, Any], Sent]) -> None:
    sent = api(200, {"ok": True, "items": []})
    tool = TaskadeListWorkspacesTool(api_wrapper=TaskadeAPIWrapper(api_key=" token\n"))
    tool.invoke({})
    assert sent[0]["headers"] == {"Authorization": "Bearer token"}


@pytest.mark.parametrize(
    "api_key",
    ["tskdp_secret_part\nrest", "tskdp_secret_part\u2028rest", "tskdp_secret_part\xe9"],
)
def test_api_key_that_a_header_cannot_hold_stays_out_of_the_error(
    api_key: str,
) -> None:
    # httpx names the whole header value in the error for such a key.
    tool = TaskadeListWorkspacesTool(api_wrapper=TaskadeAPIWrapper(api_key=api_key))
    result = tool.invoke({})
    assert isinstance(result, str)
    assert "character that a token cannot hold" in result
    assert "secret_part" not in result
