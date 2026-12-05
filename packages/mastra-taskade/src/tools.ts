import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

import { createTaskadeClient } from './client.js';
import type { TaskadeClientOptions } from './client.js';

const MAX_TEXT_CHARACTERS = 100_000;
const DEFAULT_TEXT_CHARACTERS = 20_000;

const spaceIdSchema = z.string().min(1).describe('The workspace ID, from taskade-list-workspaces.');
const projectIdSchema = z.string().min(1).describe('The project ID, from taskade-list-projects.');

function limitSchema(defaultValue: number, maxValue: number, noun: string) {
  return z
    .number()
    .int()
    .min(1)
    .max(maxValue)
    .default(defaultValue)
    .describe(`The most ${noun} to return, 1 to ${maxValue}. Default ${defaultValue}.`);
}

const maxCharactersSchema = z
  .number()
  .int()
  .min(1_000)
  .max(MAX_TEXT_CHARACTERS)
  .default(DEFAULT_TEXT_CHARACTERS)
  .describe(
    `The most characters of text to return, 1000 to ${MAX_TEXT_CHARACTERS}. Default ${DEFAULT_TEXT_CHARACTERS}.`,
  );

const nameFilterSchema = z
  .string()
  .min(1)
  .optional()
  .describe('Return only the items whose name contains this text.');

function listOutput<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    items: z.array(item),
    total: z.number().describe('How many items the API returned before the limit.'),
    truncated: z.boolean().describe('True when the limit cut the list.'),
  });
}

function takeFirst<T>(items: T[], limit: number) {
  return { items: items.slice(0, limit), total: items.length, truncated: items.length > limit };
}

function cutText(text: string, maxCharacters: number) {
  return {
    text: text.length > maxCharacters ? text.slice(0, maxCharacters) : text,
    totalCharacters: text.length,
    truncated: text.length > maxCharacters,
  };
}

function nameFilter(nameContains: string | undefined) {
  return nameContains === undefined ? {} : { filterBy: { name: { operator: 'contains', value: nameContains } } };
}

interface ItemsReply<T> {
  items: T[];
}

interface ItemReply<T> {
  item: T;
}

/**
 * Creates Mastra tools for the Taskade Action API v2.
 * The API key comes from `config.apiKey` or the `TASKADE_API_KEY` environment variable.
 */
export function createTaskadeTools(config: TaskadeClientOptions = {}) {
  const client = createTaskadeClient(config);

  const taskadeListWorkspaces = createTool({
    id: 'taskade-list-workspaces',
    description:
      'List the Taskade workspaces that the API key can reach. Use it first to get a workspace ID for the other Taskade tools.',
    inputSchema: z.object({
      nameContains: nameFilterSchema,
      limit: limitSchema(50, 200, 'workspaces'),
    }),
    outputSchema: listOutput(z.object({ id: z.string(), name: z.string() })),
    execute: async input => {
      const reply = await client.call<ItemsReply<{ id: string; name: string }>>(
        'listSpaces',
        nameFilter(input.nameContains),
      );
      return takeFirst(
        reply.items.map(space => ({ id: space.id, name: space.name })),
        input.limit,
      );
    },
  });

  const taskadeListProjects = createTool({
    id: 'taskade-list-projects',
    description:
      'List the projects in a Taskade workspace. Archived projects are left out. Use the project ID with the project and task tools.',
    inputSchema: z.object({
      spaceId: spaceIdSchema,
      completed: z
        .boolean()
        .optional()
        .describe('Set false for only the projects not marked complete, or true for only the completed ones.'),
      limit: limitSchema(50, 200, 'projects'),
    }),
    outputSchema: listOutput(
      z.object({
        id: z.string(),
        name: z.string().optional(),
        completed: z.boolean().optional(),
      }),
    ),
    execute: async input => {
      const body: Record<string, unknown> = { spaceId: input.spaceId };
      if (input.completed !== undefined) body.completed = input.completed;
      const reply = await client.call<ItemsReply<{ id: string; name?: string; completed?: boolean }>>(
        'listProjects',
        body,
      );
      return takeFirst(
        reply.items.map(project => ({ id: project.id, name: project.name, completed: project.completed })),
        input.limit,
      );
    },
  });

  const taskadeGetProjectMarkdown = createTool({
    id: 'taskade-get-project-markdown',
    description:
      'Read a whole Taskade project as Markdown: its title, tasks, subtasks and notes. Long projects are cut to maxCharacters.',
    inputSchema: z.object({
      projectId: projectIdSchema,
      maxCharacters: maxCharactersSchema,
    }),
    outputSchema: z.object({
      id: z.string(),
      name: z.string(),
      markdown: z.string(),
      totalCharacters: z.number(),
      truncated: z.boolean(),
    }),
    execute: async input => {
      const reply = await client.call<ItemReply<{ id: string; name: string; content: string }>>('exportProject', {
        projectId: input.projectId,
      });
      const { text, totalCharacters, truncated } = cutText(reply.item.content, input.maxCharacters);
      return { id: reply.item.id, name: reply.item.name, markdown: text, totalCharacters, truncated };
    },
  });

  const taskadeListTasks = createTool({
    id: 'taskade-list-tasks',
    description:
      'List the tasks of a Taskade project, in project order, with the parent ID of each subtask. ' +
      'When hasMore is true, call again with after set to nextCursor to get the next page.',
    inputSchema: z.object({
      projectId: projectIdSchema,
      completed: z
        .boolean()
        .optional()
        .describe('Set false for only open tasks, or true for only completed tasks. Leave it out for both.'),
      limit: limitSchema(50, 100, 'tasks'),
      after: z.string().min(1).optional().describe('A task ID. Return the tasks after it (use nextCursor).'),
    }),
    outputSchema: z.object({
      items: z.array(
        z.object({
          id: z.string(),
          text: z.string(),
          parentId: z.string().optional(),
          completed: z.boolean(),
        }),
      ),
      hasMore: z.boolean(),
      nextCursor: z.string().optional().describe('Pass it as after to get the next page.'),
    }),
    execute: async input => {
      // Ask for one task more than the limit, to know if another page follows.
      const body: Record<string, unknown> = { projectId: input.projectId, limit: input.limit + 1 };
      if (input.completed !== undefined) body.completed = input.completed;
      if (input.after !== undefined) body.after = input.after;
      const reply = await client.call<
        ItemsReply<{ id: string; text: string; parentId?: string; completed: boolean }>
      >('listTasks', body);
      const items = reply.items.slice(0, input.limit).map(task => ({
        id: task.id,
        text: task.text,
        parentId: task.parentId,
        completed: task.completed,
      }));
      const hasMore = reply.items.length > input.limit;
      return { items, hasMore, nextCursor: hasMore ? items[items.length - 1]?.id : undefined };
    },
  });

  const taskadeCreateTask = createTool({
    id: 'taskade-create-task',
    description:
      'Add one task to a Taskade project. With parentTaskId, the task is added as the last subtask of that task. ' +
      'Without it, the task is added at the end of the project.',
    inputSchema: z.object({
      projectId: projectIdSchema,
      content: z.string().min(1).max(2_000).describe('The task text, at most 2000 characters. Markdown is allowed.'),
      parentTaskId: z.string().min(1).optional().describe('A task ID from taskade-list-tasks.'),
    }),
    outputSchema: z.object({
      id: z.string(),
      text: z.string().optional(),
      completed: z.boolean().optional(),
    }),
    execute: async input => {
      const task: Record<string, unknown> = {
        contentType: 'text/markdown',
        content: input.content,
        placement: 'beforeend',
      };
      if (input.parentTaskId !== undefined) task.taskId = input.parentTaskId;
      const reply = await client.call<ItemsReply<{ id: string; text?: string; completed?: boolean }>>('createTask', {
        projectId: input.projectId,
        tasks: [task],
      });
      const created = reply.items[0];
      if (created === undefined) {
        throw new Error('Taskade API createTask returned no task.');
      }
      return { id: created.id, text: created.text, completed: created.completed };
    },
  });

  const taskadeCompleteTask = createTool({
    id: 'taskade-complete-task',
    description:
      'Mark a Taskade task as complete. A task that repeats moves its date forward instead, and recurred is then true.',
    inputSchema: z.object({
      projectId: projectIdSchema,
      taskId: z.string().min(1).describe('The task ID, from taskade-list-tasks.'),
    }),
    outputSchema: z.object({
      id: z.string(),
      completed: z.boolean().optional(),
      recurred: z.boolean(),
    }),
    execute: async input => {
      const reply = await client.call<ItemReply<{ id: string; completed?: boolean; recurred: boolean }>>(
        'completeTask',
        { projectId: input.projectId, taskId: input.taskId },
      );
      return { id: reply.item.id, completed: reply.item.completed, recurred: reply.item.recurred };
    },
  });

  const taskadeCreateProject = createTool({
    id: 'taskade-create-project',
    description:
      'Create a Taskade project in a workspace from Markdown content, and return the ID of the new project.',
    inputSchema: z.object({
      spaceId: spaceIdSchema,
      markdown: z.string().min(1).max(MAX_TEXT_CHARACTERS).describe('The project content as Markdown.'),
      view: z
        .enum(['list', 'table', 'board', 'calendar', 'mindmap'])
        .optional()
        .describe('The view that the project opens in. Default list.'),
    }),
    outputSchema: z.object({
      id: z.string(),
      name: z.string().optional(),
    }),
    execute: async input => {
      const body: Record<string, unknown> = {
        spaceId: input.spaceId,
        contentType: 'text/markdown',
        content: input.markdown,
      };
      if (input.view !== undefined) body.view = input.view;
      const reply = await client.call<ItemReply<{ id: string; name?: string }>>('createProject', body);
      return { id: reply.item.id, name: reply.item.name };
    },
  });

  const taskadeListAgents = createTool({
    id: 'taskade-list-agents',
    description: 'List the AI agents of a Taskade workspace, with the ID, name and description of each agent.',
    inputSchema: z.object({
      spaceId: spaceIdSchema,
      nameContains: nameFilterSchema,
      limit: limitSchema(50, 100, 'agents'),
    }),
    outputSchema: listOutput(z.object({ id: z.string(), name: z.string(), description: z.string() })),
    execute: async input => {
      const reply = await client.call<ItemsReply<{ id: string; name: string; description: string }>>('listAgents', {
        spaceId: input.spaceId,
        ...nameFilter(input.nameContains),
      });
      return takeFirst(
        reply.items.map(agent => ({ id: agent.id, name: agent.name, description: agent.description })),
        input.limit,
      );
    },
  });

  const taskadePromptAgent = createTool({
    id: 'taskade-prompt-agent',
    description:
      'Send a prompt to a Taskade AI agent and return its reply. Each prompt uses AI credits of the Taskade account.',
    inputSchema: z.object({
      spaceId: spaceIdSchema,
      agentId: z.string().min(1).describe('The agent ID, from taskade-list-agents.'),
      prompt: z.string().min(1).describe('The message for the agent.'),
      maxCharacters: maxCharactersSchema,
    }),
    outputSchema: z.object({
      reply: z.string(),
      totalCharacters: z.number(),
      truncated: z.boolean(),
    }),
    execute: async input => {
      const reply = await client.call<{ summary: string }>('promptAgent', {
        spaceId: input.spaceId,
        agentId: input.agentId,
        prompt: input.prompt,
      });
      const { text, totalCharacters, truncated } = cutText(reply.summary, input.maxCharacters);
      return { reply: text, totalCharacters, truncated };
    },
  });

  return {
    taskadeListWorkspaces,
    taskadeListProjects,
    taskadeGetProjectMarkdown,
    taskadeListTasks,
    taskadeCreateTask,
    taskadeCompleteTask,
    taskadeCreateProject,
    taskadeListAgents,
    taskadePromptAgent,
  };
}
