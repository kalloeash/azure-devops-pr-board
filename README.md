# PR Board

An Azure DevOps extension that lists the open pull requests of all your projects in one place, and says for each one what it is waiting for.

Azure DevOps itself only shows pull requests per project. If you work in ten projects, you open ten pages to find out what needs you.

![The PR Board page with sample data](docs/page.png)

## How it works

The extension adds two things to Azure DevOps. Both show the same pull requests, and pressing a title opens the pull request in Azure DevOps.

### The page

You find it in the menu on the left, under Repos, as PR Board. It shows every open pull request you have access to. There is nothing to set up.

The numbers in the dark bar work as buttons. Press "Needs a review" to see only those, press it again to see everything. Project, author and tag narrow the list further.

### The widget

A smaller version for a team dashboard. Open the dashboard, choose Edit, add the widget "Open pull requests" and choose Configure to decide what it lists: this project or all of them, one author, one tag, with or without drafts.

![The widget with sample data](docs/widget.png)

<img src="docs/settings.png" alt="The settings of the widget" width="290">

## What the groups mean

| Group | In the widget | What is going on | Who can move it |
|---|---|---|---|
| Ready to merge | Ready | Every required check and approval is in | Whoever merges |
| Needs a review | Review | A required approval is missing, or nobody has approved yet | A reviewer |
| Blocked | Blocked | Merge conflict, a build that failed, expired or never started, open comments, a reviewer who asked for changes, or another policy that is not met | Usually the author |
| Drafts | Drafts | The author has not published it | The author |

A pull request can have more than one problem. The list shows the one to solve first. Only policies marked as required count. While a build runs, a pull request without the required approvals is listed under needs a review, because reading it does not have to wait. If the build is all that is left, it is listed as blocked.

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

Not possible yet. The extension first needs a registered publisher on the Visual Studio Marketplace, and it has only run in the preview, not in a real organisation. Every [release](https://github.com/kalloeash/azure-devops-pr-board/releases) will have the `.vsix` file attached, and `npm run package` builds one on your own machine. Neither uploads anything to the Marketplace.

Once installed it asks for one permission, reading code. It shows people only the repositories they can already open, changes nothing, and talks only to Azure DevOps.

## Change it

| Where | What |
|---|---|
| `src/pulls.ts` | Decides which status and group a pull request gets |
| `src/page.ts`, `src/widget.ts`, `src/settings-panel.ts` | The three screens |
| `src/list.ts`, `src/style.css` | The list, the numbers and how everything looks |
| `preview/` | The imitation of Azure DevOps and the sample data, not part of the package |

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
npm version 0.2.0 --no-git-tag-version
```

That puts the version in `package.json` and `vss-extension.json` and writes `CHANGELOG.md` from the commit messages. Commit it as `chore(release): v0.2.0` and merge it. Then tag the merge on `main`:

```sh
git switch main && git pull
git tag -a v0.2.0 -m v0.2.0 && git push origin v0.2.0
```

The tag starts a workflow that checks the version, waits for the checks on `main`, builds the `.vsix` and publishes the release.

## Limits

Every pull request needs a request of its own to read its checks. The widget therefore stops at the 50 oldest pull requests and the page at 100, and both say so when there are more.
