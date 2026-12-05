## 1.4.0

- New trigger (polling, no Taskade Pro plan needed): New AI Agent. It reads the newest 100 AI agents of a folder, with one request for each poll.
- New action: Upload File. It uploads a file of up to 25 MB to a workspace or folder. Its Media ID output goes to Add Knowledge to AI Agent. A `text/plain` or `application/json` file goes up as `application/octet-stream`, with its own file name.
- Fix: the task and block dropdowns read the next page when you click "Load more". Before, they showed only the first 100 rows. A dropdown never shows the rows of another dropdown. It does not show a page again, except when someone deletes both the first row of the list and the last row shown between two clicks. If another dropdown of the same Zap loads the same list in between, "Load more" can show no more rows: open the dropdown again to start at the first page ([#50](https://github.com/taskade/integrations/issues/50)).
- Fix: Find Task reads past the first 100 tasks. It reads 1,000 tasks for each request, stops at the first page with a match, and reads at most 20,000 tasks. If it finds no match in 20,000 tasks, the step fails with a message that says so ([#50](https://github.com/taskade/integrations/issues/50)).
- Update: each description names the Taskade entity that it acts on. Assign Task states that the current assignees stay on the task. Delete Task states that it also deletes the subtasks.
- No key, input field, output field or sample of an existing trigger, action or search changes.

## 1.3.1

- Fix: Create Task gives the outputs `nodeID` (the task ID) and `document__id` (the project ID) again, as in 1.0.x. A Zap that maps these values to a later step keeps them after the move to this version.
- Fix: the project dropdown reads the next page of projects when you click "Load more". Before, it showed the first 100 projects again, so a project after the first 100 never showed.
- Fix: the AI agent, project template and project member dropdowns show more than the first page of rows.
- Fix: Find Project searches all of your projects, not only the first 100.
- Each list reads at most 20 pages, so a bad API response cannot make it ask for pages forever.

## 1.3.0

- New triggers (instant, Taskade Pro plan or higher): New Comment, Task Assigned, New Project, Project Assigned, Member Joined Project.
- New task actions: Complete Task, Update Task, Delete Task, Move Task, Set Task Due Date, Assign Task, Set Task Note, Set Task Custom Field.
- New project actions: Create Project, Create Project From Template, Complete Project, Copy Project, Get Project Share Link.
- New AI agent actions: Run AI Agent, Create AI Agent, Generate AI Agent, Update AI Agent, Add Knowledge to AI Agent, Enable Public Agent Access.
- New actions: Run Automation (starts a Taskade automation that begins with a webhook trigger), Custom API Call.
- New searches: Find Task, Find Project, Find AI Agent, Get Project Content.
- Update: Run AI Agent picks the folder and the agent from dropdowns.
- Update: Create Task has a clearer description. Task Due and Create Task keep their inputs and outputs.

## 1.0.8

- Fix: connections no longer expire about 1 hour after connecting.
