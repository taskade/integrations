# Contributing

Thank you for your help with the Taskade integrations. This repository holds these apps on the public Taskade API:

| App | Folder | Language and package manager |
|---|---|---|
| Zapier | [`src/`](src) | TypeScript, Yarn 1 (`yarn.lock`) |
| n8n | [`packages/n8n-nodes-taskade`](packages/n8n-nodes-taskade) | TypeScript, npm (`package-lock.json`) |
| Make | [`packages/make-app-taskade`](packages/make-app-taskade) | Make Apps Editor files (`.iml.jsonc`), no dependencies |
| Dify | [`packages/dify-plugin-taskade`](packages/dify-plugin-taskade) | Python 3.12, `requirements.txt` |
| LangChain | [`packages/langchain-taskade`](packages/langchain-taskade) | Python, pip (`pyproject.toml`). Setup and checks: the [package README](packages/langchain-taskade/README.md#develop) |
| Mastra | [`packages/mastra-taskade`](packages/mastra-taskade) | TypeScript, npm (`package-lock.json`). Setup, checks and release: the [package README](packages/mastra-taskade/README.md#develop) |
| Hermes Agent | [`packages/hermes-plugin-taskade`](packages/hermes-plugin-taskade) | Agent Plugins v1 package (`plugin.json`, `mcp.json`), no code and no dependencies. Check: the [package README](packages/hermes-plugin-taskade/README.md#check-the-package) |
| Super Productivity | [`packages/super-productivity-plugin-taskade`](packages/super-productivity-plugin-taskade) | TypeScript, npm (`package-lock.json`). Setup, checks and release: the [package README](packages/super-productivity-plugin-taskade/README.md#develop) |

New here? Read [Build a trigger and an action](docs/build-a-trigger-and-an-action.md) first. It walks through one trigger and one action, file by file.

## Before you start

- To ask for a new trigger or action, or to report a bug, use the [issue forms](https://github.com/taskade/integrations/issues/new/choose).
- Check that the public API can do what you want. Refer to the [API docs](https://www.taskade.com/docs/getting-started/api-overview). A new instant trigger needs a public webhook event, and [#10](https://github.com/taskade/integrations/issues/10) tracks the events that are not public yet.
- For a large change, open an issue first, so that a maintainer can agree on the plan with you.

## Set up

You need Git, Node.js and Yarn 1. CI uses Node 20 for the Zapier app, Node 24 for the n8n node and Node 22 for the Make check. All the commands below also pass on Node 22.

```bash
git clone https://github.com/taskade/integrations.git
cd integrations
```

### The Zapier app

Run these commands from the root of the repository. They are the same steps as the `build-and-test` job in [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

```bash
yarn install --frozen-lockfile
yarn lint     # ESLint on src/
yarn build    # tsc, from src/ to lib/
yarn test     # builds again, then runs the Jest tests in lib/test
```

`yarn test` also runs the Zapier schema validation on the full app definition, so a schema error fails before it reaches a deploy.

The [Zapier Platform CLI](https://docs.zapier.com/integrations/build-cli/overview) adds a local check of the app structure. Its npm package is `zapier-platform-cli`. Since version 19, its command is `zapier-platform`, and the old `zapier` command is gone. CLI 19.3.0 needs Node.js 22 or later.

Use the CLI version that is the same as `zapier-platform-core` in `package.json`. The commands below use 19.3.0. When `zapier-platform-core` changes, change the CLI version in this file and in [the guide](docs/build-a-trigger-and-an-action.md#8-run-it-against-your-own-account) too. `npx` runs the CLI with no global install:

```bash
npx --yes --package zapier-platform-cli@19.3.0 zapier-platform --version
npx --yes --package zapier-platform-cli@19.3.0 zapier-platform validate --without-style
```

The first command shows the CLI version and the `zapier-platform-core` version of the app. The second command checks the app structure on your computer. Neither command needs a Zapier login.

To release the app, a maintainer installs the CLI one time with `npm install --global zapier-platform-cli@19.3.0` and signs in with `zapier-platform login`. The [README](README.md#release) has the release steps.

### Run the Zapier app against your own account

`zapier-platform invoke` runs one trigger, action or search on your computer, against the real Taskade API. Nothing goes to Zapier, and you need no Zapier login.

1. Use a test account or a test workspace. The actions change real data.
2. Create a personal access token in Taskade under [Settings > API](https://www.taskade.com/settings/api).
3. Put the token in a `.env` file at the root of the repository. The app reads it as `authData_access_token`, the same field that holds the OAuth2 token on Zapier:

   ```bash
   echo "authData_access_token='tskdp_your_token_here'" > .env
   ```

4. Build, then invoke:

   ```bash
   yarn build
   npx --yes --package zapier-platform-cli@19.3.0 zapier-platform invoke trigger get_all_spaces
   npx --yes --package zapier-platform-cli@19.3.0 zapier-platform invoke create create_task --inputData '{"project_id":"YOUR_PROJECT_ID","content":"Hello from my computer"}'
   ```

   The first command lists your workspaces and folders. The second command adds a task to a project. Use a test project.

Git ignores `.env`. Never commit it, and never paste a token into an issue, a pull request, a test or a sample. If a token leaks, delete it in Settings > API and create a new one.

### The n8n node

Run these commands in the package folder. They are the same steps as the `n8n-node` job in [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

```bash
cd packages/n8n-nodes-taskade
npm ci --ignore-scripts
npm run lint
npm test         # Vitest
npm run build    # n8n-node build, to dist/
```

CI also runs the n8n community package scanner on the source and on the packed tarball:

```bash
npm install --no-save --ignore-scripts --prefix /tmp/n8n-scanner @n8n/scan-community-package@0.38.0
npm run scan -- /tmp/n8n-scanner
```

The [package README](packages/n8n-nodes-taskade/README.md) describes the credentials, the operations and the trigger.

### The Make app

The Make app has no dependencies. Run the check from the root of the repository, the same step as [`.github/workflows/make-app.yml`](.github/workflows/make-app.yml):

```bash
node packages/make-app-taskade/test/validate.mjs
```

The script compares every request of the app with the live Public API v2 spec. The [package README](packages/make-app-taskade/README.md) explains the layout and each check.

### The Dify plugin

Run these commands in the package folder. They are the same steps as [`.github/workflows/dify-plugin.yml`](.github/workflows/dify-plugin.yml). You need Python 3.12 or later.

```bash
cd packages/dify-plugin-taskade
python -m pip install -r requirements.txt pytest pytest-socket ruff
ruff check .
ruff format --check .
python -m pytest -q    # offline: requests are mocked, and pytest-socket blocks the network
```

To build the `.difypkg` file, install the Dify plugin CLI from the [dify-plugin-daemon releases](https://github.com/langgenius/dify-plugin-daemon/releases), then run `dify plugin package ./dify-plugin-taskade` in `packages/`. The `.difyignore` file keeps the tests out of the package. The [package README](packages/dify-plugin-taskade/README.md) lists the tools and the setup in Dify.

## Rules

- **One integration in each pull request.** A change to the Zapier app and a change to the n8n node go in two pull requests.
- **A key never changes.** A Zapier key (`create_task`), an n8n node name or operation value, and a Make module ID are public contracts after they ship. A saved Zap, workflow or scenario stores them. Add a new key, and never rename or remove an old one.
- **No secret and no personal data in the code.** Use made-up values in tests, fixtures and samples: `token`, `jane@example.com`, `A1b2C3d4E5f6G7h8`. Never use a real token, email address, name, or link to a private workspace.
- **Product names in full.** Write "Taskade Genesis" and "Taskade EVE", not "Genesis" or "EVE" alone.
- **Plan facts follow the API docs.** For example, webhooks need a Taskade Pro plan or higher. If an operation needs a plan, say so in its description, as the webhook triggers do.
- **Tests with each change.** A new trigger, action or search comes with a test that checks the request it sends. The [guide](docs/build-a-trigger-and-an-action.md#7-the-test) shows the pattern.
- **Commit messages** follow the history of this repository: `feat(zapier): Add ...`, `fix(n8n): ...`, `docs(readme): ...`.

## Pull requests

1. Create a branch from `master`.
2. Make your change, with tests.
3. Run the commands for the app that you changed (refer to [Set up](#set-up)).
4. Open a pull request. Say what changed, why, and which commands you ran.

CI runs on every pull request. The `CI` workflow builds, lints and tests the Zapier app, the n8n node, the LangChain toolkit, the Mastra tools and the Super Productivity plugin. The `Make app` workflow runs when a pull request changes `packages/make-app-taskade/`. The `Dify plugin` workflow runs when a pull request changes `packages/dify-plugin-taskade/`. No workflow checks `packages/hermes-plugin-taskade/`. Run `hermes plugins validate` on it before you open a pull request.

## How a merged change reaches users

A merge to `master` does not change any live integration. Each platform has its own release step.

| App | Release | Who |
|---|---|---|
| Zapier | A maintainer bumps `version` in `package.json`, adds the notes to `CHANGELOG.md`, runs `zapier-platform push`, tests the new version in a Zap, then runs `zapier-platform promote` and `zapier-platform migrate`. The steps are in the [README](README.md#release). No workflow deploys to Zapier. | Maintainer, by hand |
| n8n | A maintainer bumps `version` in `packages/n8n-nodes-taskade/package.json`, merges it, then pushes the tag `n8n-v<version>` from `master`. [`publish-n8n.yml`](.github/workflows/publish-n8n.yml) checks that the tag matches the version and is on `master`, tests, builds, scans, and publishes to npm with provenance. n8n verification of the node is tracked in [#17](https://github.com/taskade/integrations/issues/17). | Maintainer, with a tag |
| Make | CI checks the app on each pull request and on `master`. A maintainer deploys it to Make and submits it for the Make review with the steps in [`SUBMISSION.md`](packages/make-app-taskade/SUBMISSION.md). It is not submitted yet: refer to [#33](https://github.com/taskade/integrations/issues/33). | Maintainer, by hand |
| LangChain | A maintainer bumps `version` in `packages/langchain-taskade/pyproject.toml`, merges it, then pushes the tag `langchain-taskade-v<version>` from `master`. [`publish-langchain-taskade.yml`](.github/workflows/publish-langchain-taskade.yml) checks that the tag matches the version and is on `master`, tests, builds, and publishes to PyPI through trusted publishing. The first release follows the merge of this package. | Maintainer, with a tag |
| Mastra | A maintainer bumps `version` in `packages/mastra-taskade/package.json`, adds the notes to its `CHANGELOG.md`, merges it, then pushes the tag `mastra-taskade-v<version>` from `master`. [`publish-mastra-taskade.yml`](.github/workflows/publish-mastra-taskade.yml) checks that the tag matches the version and is on `master`, tests, builds and packs the package, then publishes only that tarball to npm with provenance. The `npm` environment needs a reviewer. | Maintainer, with a tag |
| Hermes Agent | A maintainer bumps `version` in `packages/hermes-plugin-taskade/plugin.json` and merges it. Then the maintainer opens a pull request in [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) that pins `plugin-catalog/taskade.yaml` to the new commit on `master`, with the same `version`. The catalog takes only a full commit SHA, not a branch or a tag. | Maintainer, with a catalog pull request |
| Super Productivity | A maintainer bumps `version` in `packages/super-productivity-plugin-taskade/package.json` and `src/manifest.json`, merges it, then pushes the tag `super-productivity-plugin-taskade-v<version>` from `master`. [`release-super-productivity-plugin-taskade.yml`](.github/workflows/release-super-productivity-plugin-taskade.yml) checks that the tag matches the version and is on `master`, tests, builds the plugin ZIP, and creates a GitHub release with it. Then the maintainer opens a pull request in [super-productivity/super-productivity](https://github.com/super-productivity/super-productivity) that lists the new version and SHA-256 in `src/assets/community-plugins.json`. | Maintainer, with a tag and a listing pull request |

### Publish `langchain-taskade` and `@taskade/mastra`

Both publish workflows use trusted publishing (OIDC), so this repository stores no PyPI or npm token. The publish job of each workflow waits for a reviewer of its environment, `pypi` or `npm`.

**Dry run.** Run the workflow by hand on `master` and keep `dry_run` selected, in the Actions tab or with `gh workflow run publish-langchain-taskade.yml -R taskade/integrations --ref master -f dry_run=true` (or `publish-mastra-taskade.yml`). The run tests and builds the package, then runs `twine check --strict` or `npm publish --dry-run`. It uploads nothing and needs no approval.

**One-time setup on PyPI.** PyPI accepts a publisher for a project that does not exist yet. An owner of the PyPI account opens [Your account > Publishing](https://pypi.org/manage/account/publishing/), and under "Add a new pending publisher" fills in the GitHub form:

| Field | Value |
|---|---|
| PyPI Project Name | `langchain-taskade` |
| Owner | `taskade` |
| Repository name | `integrations` |
| Workflow name | `publish-langchain-taskade.yml` |
| Environment name | `pypi` |

The first publish creates the project, and the pending publisher becomes a normal trusted publisher. A pending publisher does not reserve the name. If another account registers `langchain-taskade` first, the pending publisher stops working.

**One-time setup on npm.** npm adds a trusted publisher only to a package that exists. The [`npm trust` docs](https://docs.npmjs.com/cli/v11/commands/npm-trust) say: "The package you're configuring must already exist on the npm registry." Thus the first version of `@taskade/mastra` goes out by hand:

1. Run the dry run of `publish-mastra-taskade.yml` on `master`.
2. A member of the npm organization `taskade` who can publish to the `@taskade` scope downloads the tarball of that run and publishes it. If the account uses two-factor authentication, npm asks for the second factor.

   ```bash
   gh run download <run-id> -R taskade/integrations -n tarball -D mastra-first
   npm publish mastra-first/taskade-mastra-0.1.0.tgz --access public --@taskade:registry=https://registry.npmjs.org/
   ```

   The `--@taskade:registry` flag sends the package to the public registry also when your npm config maps the `@taskade` scope to another registry. `publishConfig` in `package.json` sets the same registry. This version has no provenance statement, because npm makes one only in CI. Do not push the tag `mastra-taskade-v0.1.0`: npm refuses a version that exists. The first tag is for the next version.

3. When the next version is ready to tag, open `@taskade/mastra` on npmjs.com, then **Settings** > **Trusted Publisher** > **GitHub Actions**, and fill in the form:

   | Field | Value |
   |---|---|
   | Organization or user | `taskade` |
   | Repository | `integrations` |
   | Workflow filename | `publish-mastra-taskade.yml` |
   | Environment name | `npm` |
   | Allowed actions | Select `npm publish` |

   npm always allows `npm stage publish`, but the workflow runs `npm publish`, so select it. A new trusted publisher expires if no publish passes within 2 days. Add it only when the tag is ready.
4. After the first publish from the workflow, set **Settings** > **Publishing access** to "Require two-factor authentication and disallow tokens", as npm recommends. Trusted publishing continues to work.

**Release.**

1. Bump the version: `version` in `packages/langchain-taskade/pyproject.toml`, or `npm version <version> --no-git-tag-version` in `packages/mastra-taskade` plus the notes in its `CHANGELOG.md`. Merge the pull request. Version 0.1.0 of `langchain-taskade` is in `pyproject.toml` already.
2. Push the tag from an up-to-date `master`, for example:

   ```bash
   git switch master && git pull
   git tag langchain-taskade-v0.1.0
   git push origin langchain-taskade-v0.1.0
   ```

3. Open the run in the Actions tab. When the checks pass, a reviewer of the environment approves the publish job.

**Check the result.**

- PyPI: [pypi.org/project/langchain-taskade](https://pypi.org/project/langchain-taskade/) shows the version. `GET https://pypi.org/integrity/langchain-taskade/<version>/<file name>/provenance` returns the attestation of the workflow. `pip install langchain-taskade==<version>` in a new virtual environment installs it.
- npm: [npmjs.com/package/@taskade/mastra](https://www.npmjs.com/package/@taskade/mastra) shows the version, and from the second version on, its provenance with a link to the workflow run. `npm audit signatures` in a project that installs it checks the signature and the provenance.

## Questions and security

- Product questions and account help: [taskade.com/contact](https://www.taskade.com/contact).
- API questions: [taskade.com/docs](https://www.taskade.com/docs).
- A security problem: report it through [taskade.com/contact](https://www.taskade.com/contact), not in a public issue.

By contributing, you agree that your contribution is licensed under the [MIT License](LICENSE).
