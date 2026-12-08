# Privacy Policy

This plugin connects Dify to the Taskade API at `https://www.taskade.com/api/v2`. Taskade publishes it.

## Data that the plugin collects

The plugin itself collects, stores and logs no personal data. It has no database, writes no files, and sends no analytics or telemetry.

## Data that the plugin sends to Taskade

The plugin sends data to one host only: `www.taskade.com`. It sends no data to any other party.

- **Personal access token:** Dify stores your Taskade token as an encrypted tool credential. The plugin sends it to Taskade in the `Authorization` header of each request, only to authenticate the request.
- **Tool inputs:** the values that you or your Dify app give to a tool go to the Taskade API, to do the action that you ask for. These values are workspace, folder, project, task and AI agent IDs, task text, project Markdown and messages to AI agents. Task text, project Markdown and messages can contain personal data if you put it there.
- **Tool outputs:** the data that Taskade returns goes back to your Dify app. This data is workspace, project, task and AI agent names and IDs, task text, project Markdown and the answers of AI agents. Your Dify workspace settings control how Dify keeps it.

## Data that Taskade keeps

Taskade stores the projects and tasks that the plugin creates or changes in your account. When you prompt a Taskade AI agent, Taskade processes the message to make the answer. The Taskade Privacy Policy tells how Taskade processes and keeps this data: https://www.taskade.com/privacy

## Stop the access

To stop the access, delete the token in Taskade under Settings > API (https://www.taskade.com/settings/api). To remove the credential from Dify, open Tools > Taskade in Dify.

## Contact

support@taskade.com
