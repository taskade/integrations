# Changelog

## 0.1.0

First release.

- Nine Mastra tools on the Taskade Action API v2: list workspaces, list projects, get a project as Markdown, list tasks, create a task, complete a task, create a project from Markdown, list AI agents, and prompt an AI agent.
- The API key comes from `apiKey` or the `TASKADE_API_KEY` environment variable.
- Each read is bounded: list tools take a `limit`, and text replies take `maxCharacters`. Each reply says when it was cut.
- An API error becomes a `TaskadeApiError` with the API code and message.
- The key is trimmed, and a key with a control character inside is refused before a request. A network failure or a timeout becomes an error with only the operation and the error class name. No error contains the key.
