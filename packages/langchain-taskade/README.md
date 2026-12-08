# langchain-taskade

LangChain tools for [Taskade](https://www.taskade.com). A LangChain or LangGraph agent can read Taskade workspaces, projects and tasks, add and complete tasks, and ask Taskade AI agents for answers.

The tools call the public [Taskade Action API v2](https://www.taskade.com/docs) (beta). The live OpenAPI spec is at [`/api/documentation/v2/json`](https://www.taskade.com/api/documentation/v2/json).

## Install

The first release on PyPI follows the merge of this package. After that release, `pip install langchain-taskade` installs it. You can also install it from a clone of this repository:

```bash
git clone https://github.com/taskade/integrations.git
pip install ./integrations/packages/langchain-taskade
```

It needs Python 3.10 or later and `langchain-core` 1.x.

## Credentials

1. Create a personal access token in Taskade under [Settings > API](https://www.taskade.com/settings/api).
2. Put it in the `TASKADE_API_KEY` environment variable:

   ```bash
   export TASKADE_API_KEY="your-token"
   ```

An OAuth2 access token also works in `TASKADE_API_KEY`. Never commit a token. If a token leaks, delete it in Settings > API and create a new one.

## Tools

| Tool | Taskade API operation | What it does |
|---|---|---|
| `taskade_list_workspaces` | `listSpaces` | Lists the workspaces that you can access |
| `taskade_list_projects` | `listProjects` | Lists the projects in a workspace |
| `taskade_list_tasks` | `listTasks` | Lists the tasks in a project, up to 1000 in one call. The `after` input reads the next page |
| `taskade_export_project` | `exportProject` | Reads a whole project as Markdown |
| `taskade_create_task` | `createTask` | Adds a task at the end of a project |
| `taskade_complete_task` | `completeTask` | Marks a task as complete |
| `taskade_list_agents` | `listAgents` | Lists the AI agents in a workspace |
| `taskade_prompt_agent` | `promptAgent` | Sends a message to an AI agent and returns its answer. Each prompt uses Taskade AI credits |

`taskade_create_task` and `taskade_complete_task` change data in Taskade. If your agent must only read, give it the read tools alone (refer to the second example).

When the API refuses a call, the tool returns the error code and message to the model as text, for example `Taskade API listTasks failed with HTTP 404 NOT_FOUND: Document not found`. The agent can then correct its input.

## Use the tools in an agent

```python
from langchain.agents import create_agent
from langchain_taskade import TaskadeToolkit

tools = TaskadeToolkit().get_tools()

# Set a chat model that supports tool calling, as a "provider:model" string.
agent = create_agent(model="...", tools=tools)

result = agent.invoke(
    {
        "messages": [
            {
                "role": "user",
                "content": "List the open tasks in my first Taskade project.",
            }
        ]
    }
)
print(result["messages"][-1].content)
```

`create_agent` is in the `langchain` package (`pip install langchain`). The model provider also needs its own LangChain package and API key. Refer to the [LangChain models guide](https://docs.langchain.com/oss/python/langchain/models).

## Read-only tools

```python
from langchain_taskade import TaskadeToolkit

read_only = {
    "taskade_list_workspaces",
    "taskade_list_projects",
    "taskade_list_tasks",
    "taskade_export_project",
    "taskade_list_agents",
}
tools = [tool for tool in TaskadeToolkit().get_tools() if tool.name in read_only]
```

## Call a tool directly

```python
from langchain_taskade import TaskadeListWorkspacesTool, TaskadeExportProjectTool

workspaces = TaskadeListWorkspacesTool().invoke({})
print(workspaces)  # [{"id": "...", "name": "..."}, ...]

markdown = TaskadeExportProjectTool().invoke({"project_id": "YOUR_PROJECT_ID"})
print(markdown)
```

## Other ways to connect an agent to Taskade

The [Taskade MCP server](https://github.com/taskade/mcp) gives an MCP client more Taskade tools. LangChain can load MCP tools with [`langchain-mcp-adapters`](https://github.com/langchain-ai/langchain-mcp-adapters).

## Develop

```bash
cd packages/langchain-taskade
python -m venv .venv
. .venv/bin/activate
pip install --upgrade pip
pip install -e . --group test --group lint
pytest                     # offline: pytest-socket blocks the network
ruff check . && ruff format --check .
mypy langchain_taskade tests
```

The tests include the LangChain standard unit tests for tools (`langchain-tests`).

## Release

A maintainer bumps `version` in `pyproject.toml`, merges it, then pushes the tag `langchain-taskade-v<version>` from `master`. The workflow [`publish-langchain-taskade.yml`](https://github.com/taskade/integrations/blob/master/.github/workflows/publish-langchain-taskade.yml) tests, builds and publishes to PyPI through trusted publishing.

## License

MIT
