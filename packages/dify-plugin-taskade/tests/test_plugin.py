"""Offline tests: every request is mocked, so no test reaches the network."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest
import yaml
from dify_plugin import Tool, ToolProvider
from dify_plugin.core.entities.plugin.setup import PluginConfiguration
from dify_plugin.core.utils.class_loader import load_single_subclass_from_source
from dify_plugin.entities.tool import ToolInvokeMessage, ToolProviderConfiguration
from dify_plugin.errors.tool import ToolProviderCredentialValidationError
from pytest_socket import SocketBlockedError

import taskade_client

ROOT = Path(__file__).resolve().parent.parent
TOOL_NAMES = [
    "list_workspaces",
    "list_projects",
    "list_tasks",
    "get_project_markdown",
    "create_task",
    "complete_task",
    "create_project",
    "list_agents",
    "prompt_agent",
]
TOKEN = "tskdp_test_token"


@pytest.fixture(autouse=True)
def plugin_root(monkeypatch):
    # The plugin runtime starts in the plugin root, and the YAML paths are relative to it.
    monkeypatch.chdir(ROOT)


class FakeResponse:
    def __init__(self, status_code: int, payload: Any, headers: dict[str, str] | None = None):
        self.status_code = status_code
        self._payload = payload
        self.headers = headers or {}
        self.reason = "Reason"

    def json(self):
        if self._payload is None:
            raise ValueError("no JSON")
        return self._payload


@pytest.fixture
def api(monkeypatch):
    """Mock requests.Session.post. Set api.reply to the response that the next call gets."""
    calls: list[dict[str, Any]] = []

    class Api:
        reply = FakeResponse(200, {"ok": True, "items": []})

    def fake_post(session, url, json=None, timeout=None):
        calls.append({"url": url, "json": json, "timeout": timeout, "headers": dict(session.headers)})
        return Api.reply

    monkeypatch.setattr(taskade_client.requests.Session, "post", fake_post)
    Api.calls = calls
    return Api


def load_tool(name: str) -> Tool:
    cls = load_single_subclass_from_source(
        module_name=f"tools.{name}", script_path=str(ROOT / "tools" / f"{name}.py"), parent_type=Tool
    )
    return cls.from_credentials({"api_key": TOKEN})


def run(name: str, params: dict[str, Any]) -> list[ToolInvokeMessage]:
    return list(load_tool(name).invoke(params))


def sent(api, operation: str) -> dict[str, Any]:
    """Return the JSON body of the last request, after a check that it went to this exact operation."""
    assert api.calls[-1]["url"] == f"{taskade_client.BASE_URL}/{operation}"
    return api.calls[-1]["json"]


def only_json(messages: list[ToolInvokeMessage]) -> dict[str, Any]:
    assert len(messages) == 1
    assert messages[0].type == ToolInvokeMessage.MessageType.JSON
    return messages[0].message.json_object


def only_text(messages: list[ToolInvokeMessage]) -> str:
    assert len(messages) == 1
    assert messages[0].type == ToolInvokeMessage.MessageType.TEXT
    return messages[0].message.text


def test_manifest_and_provider_load_with_the_sdk_models():
    manifest = yaml.safe_load((ROOT / "manifest.yaml").read_text())
    PluginConfiguration(**manifest)
    assert manifest["author"] == "taskade"
    assert manifest["privacy"] == "PRIVACY.md"
    assert (ROOT / "PRIVACY.md").is_file()
    assert (ROOT / "_assets" / manifest["icon"]).is_file()
    # dify_plugin 0.11.1: its compatibility table gives Dify 1.14.0 for SDK 0.8.1 and later.
    assert manifest["meta"]["minimum_dify_version"] == "1.14.0"
    assert "dify_plugin==0.11.1" in (ROOT / "requirements.txt").read_text().split()
    # The plugin daemon has no `network` key and drops it. The Marketplace validator requires `contact`.
    assert "network" not in manifest
    assert manifest["contact"] == "support@taskade.com"

    provider = ToolProviderConfiguration(**yaml.safe_load((ROOT / "provider" / "taskade.yaml").read_text()))
    assert [tool.identity.name for tool in provider.tools] == TOOL_NAMES
    for tool in provider.tools:
        assert tool.description.llm
        assert (ROOT / tool.extra.python.source).is_file()


def test_each_tool_file_has_one_tool_class():
    for name in TOOL_NAMES:
        assert issubclass(type(load_tool(name)), Tool)


def test_provider_validates_the_token_with_list_spaces(api):
    cls = load_single_subclass_from_source(
        module_name="provider.taskade", script_path=str(ROOT / "provider" / "taskade.py"), parent_type=ToolProvider
    )
    api.reply = FakeResponse(200, {"ok": True, "items": [{"id": "ws1", "name": "Home"}]})
    cls().validate_credentials({"api_key": TOKEN})
    assert sent(api, "listSpaces") == {}
    assert api.calls[-1]["headers"]["Authorization"] == f"Bearer {TOKEN}"

    api.reply = FakeResponse(401, {"ok": False, "code": "UNAUTHORIZED", "message": "Unauthorized"})
    with pytest.raises(ToolProviderCredentialValidationError, match="Invalid Taskade personal access token"):
        cls().validate_credentials({"api_key": "tskdp_bad"})

    with pytest.raises(ToolProviderCredentialValidationError):
        cls().validate_credentials({"api_key": " "})


def test_list_workspaces(api):
    api.reply = FakeResponse(200, {"ok": True, "items": [{"id": "ws1", "name": "Home"}]})
    assert only_json(run("list_workspaces", {})) == {"workspaces": [{"id": "ws1", "name": "Home"}], "count": 1}
    assert sent(api, "listSpaces") == {}


def test_list_projects_sends_the_status_filter(api):
    api.reply = FakeResponse(
        200, {"ok": True, "items": [{"id": "p1", "name": "Plan", "completed": False, "icon": None, "tags": []}]}
    )
    result = only_json(run("list_projects", {"space_id": " ws1 ", "status": "open"}))
    assert result == {"projects": [{"id": "p1", "name": "Plan", "completed": False}], "count": 1}
    assert sent(api, "listProjects") == {"spaceId": "ws1", "completed": False}

    run("list_projects", {"space_id": "ws1"})
    assert sent(api, "listProjects") == {"spaceId": "ws1"}


def test_list_tasks_body(api):
    run("list_tasks", {"project_id": "p1", "status": "completed", "after": "t9", "limit": 5})
    assert sent(api, "listTasks") == {"projectId": "p1", "limit": 5, "completed": True, "after": "t9"}

    run("list_tasks", {"project_id": "p1"})
    assert sent(api, "listTasks") == {"projectId": "p1", "limit": 100}

    with pytest.raises(ValueError, match="limit"):
        run("list_tasks", {"project_id": "p1", "limit": 5000})


def test_get_project_markdown_returns_text(api):
    api.reply = FakeResponse(
        200, {"ok": True, "item": {"id": "p1", "name": "Plan", "contentType": "text/markdown", "content": "# Plan"}}
    )
    assert only_text(run("get_project_markdown", {"project_id": "p1"})) == "# Plan"
    assert sent(api, "exportProject") == {"projectId": "p1"}


def test_create_task_body(api):
    api.reply = FakeResponse(200, {"ok": True, "items": [{"id": "t1", "text": "Call Ana", "completed": False}]})
    result = only_json(run("create_task", {"project_id": "p1", "content": "Call Ana"}))
    assert result == {"task": {"id": "t1", "text": "Call Ana", "completed": False}, "project_id": "p1"}
    assert sent(api, "createTask") == {
        "projectId": "p1",
        "tasks": [{"contentType": "text/markdown", "content": "Call Ana", "placement": "beforeend"}],
    }

    with pytest.raises(ValueError, match="2000"):
        run("create_task", {"project_id": "p1", "content": "x" * 2001})
    with pytest.raises(ValueError, match="content"):
        run("create_task", {"project_id": "p1", "content": "  "})


def test_complete_task_body(api):
    api.reply = FakeResponse(200, {"ok": True, "item": {"id": "t1", "completed": True, "recurred": False}})
    result = only_json(run("complete_task", {"project_id": "p1", "task_id": "t1"}))
    assert result == {"task": {"id": "t1", "completed": True, "recurred": False}}
    assert sent(api, "completeTask") == {"projectId": "p1", "taskId": "t1"}


def test_create_project_body(api):
    api.reply = FakeResponse(200, {"ok": True, "item": {"id": "p2", "name": "Launch"}})
    result = only_json(run("create_project", {"space_id": "ws1", "content": "# Launch\n- Plan", "view": "board"}))
    assert result == {"project": {"id": "p2", "name": "Launch"}}
    assert sent(api, "createProject") == {
        "spaceId": "ws1",
        "contentType": "text/markdown",
        "content": "# Launch\n- Plan",
        "view": "board",
    }

    run("create_project", {"space_id": "ws1", "content": "# Launch"})
    assert "view" not in sent(api, "createProject")


def test_list_agents_leaves_out_the_tool_map(api):
    api.reply = FakeResponse(
        200, {"ok": True, "items": [{"id": "a1", "name": "Support", "description": "Answers", "tools": {"x": "y"}}]}
    )
    result = only_json(run("list_agents", {"space_id": "ws1"}))
    assert result == {"agents": [{"id": "a1", "name": "Support", "description": "Answers"}], "count": 1}
    assert sent(api, "listAgents") == {"spaceId": "ws1"}


def test_prompt_agent_returns_the_answer_with_the_long_timeout(api):
    api.reply = FakeResponse(200, {"ok": True, "summary": "Hello"})
    assert only_text(run("prompt_agent", {"space_id": "ws1", "agent_id": "a1", "prompt": "Hi"})) == "Hello"
    assert sent(api, "promptAgent") == {"spaceId": "ws1", "agentId": "a1", "prompt": "Hi"}
    assert api.calls[-1]["timeout"] == taskade_client.AGENT_TIMEOUT


def test_api_errors_name_the_operation_and_never_the_token(api):
    api.reply = FakeResponse(404, {"ok": False, "code": "NOT_FOUND", "message": "Document not found"})
    with pytest.raises(taskade_client.TaskadeAPIError) as error:
        run("list_tasks", {"project_id": "missing"})
    assert str(error.value) == "Taskade API listTasks failed with HTTP 404 NOT_FOUND: Document not found"
    assert TOKEN not in str(error.value)

    api.reply = FakeResponse(
        429, {"ok": False, "code": "TOO_MANY_REQUESTS", "message": "Slow down"}, {"Retry-After": "30"}
    )
    with pytest.raises(taskade_client.TaskadeAPIError, match="Try again in 30 seconds"):
        run("list_workspaces", {})

    api.reply = FakeResponse(502, None)
    with pytest.raises(taskade_client.TaskadeAPIError, match="HTTP 502"):
        run("list_workspaces", {})


@pytest.mark.parametrize(
    ("name", "params"),
    [
        ("list_workspaces", {}),
        ("complete_task", {"project_id": "p1", "task_id": "t1"}),
        ("prompt_agent", {"space_id": "ws1", "agent_id": "a1", "prompt": "Hi"}),
    ],
)
def test_a_200_reply_with_ok_false_is_an_error(api, name, params):
    api.reply = FakeResponse(200, {"ok": False, "code": "FORBIDDEN", "message": "No access"})
    with pytest.raises(taskade_client.TaskadeAPIError, match="HTTP 200 FORBIDDEN: No access"):
        run(name, params)


def test_an_unmocked_request_cannot_reach_the_network():
    # pytest-socket (--disable-socket in pyproject.toml) blocks every real connection.
    with pytest.raises(SocketBlockedError):
        run("list_workspaces", {})


def test_package_ignore_file_keeps_tests_out():
    ignored = (ROOT / ".difyignore").read_text().split()
    for entry in ("tests/", "__pycache__/", ".pytest_cache/", ".ruff_cache/"):
        assert entry in ignored
