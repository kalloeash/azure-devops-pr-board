# PR Board

An Azure DevOps extension that lists the open pull requests of all your projects in one place, and says for each one what it is waiting for.

[Get it on the Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=kalloeash.pr-board)

Azure DevOps itself only shows pull requests per project. If you work in ten projects, you open ten pages to find out what needs you.

![The PR Board page with sample data](docs/page.png)

## How it works

The extension adds two things to Azure DevOps. Both show the same pull requests, and pressing a title opens the pull request in Azure DevOps.

### The page

You find it in the menu on the left as PR Board, below Pipelines. It shows every open pull request you have access to, and how long ago each one was opened. There is nothing to set up.

The tabs show one group at a time. "Assigned to me" lists the pull requests that have you as a reviewer, also after you voted. The search field finds words in the title, project, repository, author and tags, so also a ticket number like `SHOP-118` in a title. The filters narrow the list to projects, repositories, authors or tags, and you can choose more than one of each. Once you choose a project, the repository filter offers only the repositories of that project. What you chose is at the top the next time you open a filter.

### The widget

A smaller version for a team dashboard. Open the dashboard, choose Edit, add the widget "Open pull requests" and choose Configure to decide what it lists: one project or all of them, a repository, an author, a tag, with or without drafts.

![The widget with sample data](docs/widget.png)

<img src="docs/settings.png" alt="The settings of the widget" width="290">

## What the groups mean

| Group | What is going on | Who can move it |
|---|---|---|
| Ready to merge | Every required check and approval is in | Whoever merges |
| Needs review | A required approval is missing, or nobody has approved yet | A reviewer |
| Waiting | Merge conflict, a build that failed, expired, never started or still runs, open comments, a reviewer who asked for changes, or another policy that is not met | Usually the author |
| Drafts | The author has not published it | The author |

A pull request can have more than one problem. The list shows the one to solve first. Only policies marked as required count. While a build runs, a pull request without the required approvals is listed under needs review, because reading it does not have to wait. If the build is all that is left, it is listed under waiting.

## See it on your own machine

You can try the extension without installing it. You need Node 24.

```sh
npm ci
npm run preview
```

Open http://localhost:4173. The grey frame imitates Azure DevOps, the part inside the dashed line is the extension. The pull requests are made up.

To see your own, sign in with `az login` and name your organisation, the part after `dev.azure.com/`:

```sh
npm run preview -- --org my-organisation
```

Add `--tenant <id>` if your account belongs to more than one tenant. The preview only reads. To use another port, put `PORT=5000` in front of the command.

## Install it

Open PR Board on the [Marketplace](https://marketplace.visualstudio.com/items?itemName=kalloeash.pr-board), choose "Get it free" and pick your organisation. If you are not allowed to install extensions, this sends a request to your administrators.

It works with Azure DevOps Services, the version in the cloud, not with Azure DevOps Server.

Every [release](https://github.com/kalloeash/azure-devops-pr-board/releases) has the `.vsix` file attached. To put a new version out, the publisher uploads that file on the [publisher page](https://marketplace.visualstudio.com/manage) of the Visual Studio Marketplace. Azure DevOps then updates every organisation that has the extension by itself. An administrator only has to approve an update that asks for more permissions.

It asks for one permission, reading code. It shows people only the repositories they can already open, changes nothing, and talks only to Azure DevOps.

## Change it

| Where | What |
|---|---|
| `src/pulls.ts` | Decides which status and group a pull request gets |
| `src/page.tsx`, `src/widget.tsx`, `src/settings-panel.tsx` | The three screens |
| `src/list.tsx` | The tabs and the table, shared by the page and the widget |
| `src/choices.ts` | What the filters offer |
| `preview/` | The imitation of Azure DevOps and the sample data, not part of the package |

The screens are built with [azure-devops-ui](https://developer.microsoft.com/en-us/azure-devops/), the components Azure DevOps itself uses. They need React 16.

```sh
npm run typecheck                 # types
npm run lint                      # mistakes the types do not catch
npm run format                    # layout of the code
npm test                          # unit tests
npx playwright install chromium   # once, for the next one
npm run test:browser              # clicks through the preview
```

Every pull request runs all of this, and searches the packages for known vulnerabilities and the history for leaked passwords and keys. To catch mistakes before a commit, install [pre-commit](https://pre-commit.com) and run this once:

```sh
pre-commit install --install-hooks -t pre-commit -t commit-msg
```

`SHOTS=docs npm run test:browser` renews the pictures on this page.

## Release it

This needs [git-cliff](https://git-cliff.org). On a new branch, choose the version:

```sh
npm version 1.1.0 --no-git-tag-version
```

That puts the version in `package.json` and `vss-extension.json` and writes `CHANGELOG.md` from the commit messages. Commit it as `chore(release): v1.1.0` and merge it. Then tag the merge on `main`:

```sh
git switch main && git pull
git tag -a v1.1.0 -m v1.1.0 && git push origin v1.1.0
```

The tag starts a workflow that checks the version, waits for the checks on `main`, builds the `.vsix` and publishes the release.

## Limits

A pull request that is assigned to a team is not under "Assigned to me" of its members. Finding out who is in a team needs an extra permission.

Every pull request needs a request of its own to read its checks. The widget therefore stops at the 50 oldest pull requests and the page at 100, and both say so when there are more.

Authors and tags come from the 1000 newest pull requests, open or closed. Someone who is not among those and has nothing open is not in the list.

## Licence

[MIT](LICENSE)
