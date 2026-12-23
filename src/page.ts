import * as SDK from "azure-devops-extension-sdk";
import { connect } from "./connect.ts";
import { groupOf, showCounts, showError, showGroups, type Row } from "./list.ts";
import { select, statusOf, type Group, type PullRequest, type Status } from "./pulls.ts";
import { followTheme } from "./theme.ts";

const MAX = 100;
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const project = byId<HTMLSelectElement>("project");
const author = byId<HTMLSelectElement>("author");
const tag = byId<HTMLSelectElement>("tag");
const refresh = byId<HTMLButtonElement>("refresh");
const total = byId("total");
const ready = byId("ready");
const more = byId("more");
const counts = byId("counts");
const list = byId("list");

let prs: PullRequest[] = [];
let checks = new Map<number, Promise<Status>>();
let latest = 0;
let chosen: Group | undefined;

function statusFor(pr: PullRequest): Promise<Status> {
  let known = checks.get(pr.pullRequestId);
  if (!known) {
    known = api.evaluations(pr).then((evaluations) => statusOf(pr, evaluations));
    checks.set(pr.pullRequestId, known);
  }
  return known;
}

function setOptions(target: HTMLSelectElement, values: string[]) {
  const before = target.value;
  const names = [...new Set(values)].sort((a, b) => a.localeCompare(b));
  target.replaceChildren(target.options[0], ...names.map((name) => new Option(name, name)));
  target.value = names.includes(before) ? before : "";
}

function render(rows: Row[]) {
  // A filter can empty the chosen group, and its button is then disabled.
  if (!rows.some((r) => groupOf(r) === chosen)) chosen = undefined;
  showCounts(counts, rows, chosen, "label", (group) => {
    chosen = group;
    render(rows);
  });
  showGroups(
    list,
    rows.filter((r) => !chosen || groupOf(r) === chosen),
    api,
  );
}

async function show() {
  const run = ++latest;
  const found = select(prs, { project: project.value, author: author.value, tag: tag.value });
  const rows = await Promise.all(found.slice(0, MAX).map(async (pr) => ({ pr, status: await statusFor(pr) })));
  if (run !== latest) return;

  total.textContent = `${found.length} open pull request${found.length === 1 ? "" : "s"},`;
  ready.textContent = `${rows.filter((r) => r.status === "ready").length || "none"} ready to merge.`;
  more.textContent =
    found.length > MAX ? `Only the ${MAX} oldest are listed. Choose a project, author or tag to see the rest.` : "";
  render(rows);
}

async function load() {
  refresh.disabled = true;
  try {
    prs = await api.openPullRequests();
    checks = new Map();
    setOptions(
      project,
      prs.map((pr) => pr.repository.project.name),
    );
    setOptions(
      author,
      prs.map((pr) => pr.createdBy.displayName),
    );
    setOptions(
      tag,
      prs.flatMap((pr) => (pr.labels ?? []).map((l) => l.name)),
    );
    await show();
  } catch (error) {
    total.textContent = "Open pull requests";
    ready.textContent = more.textContent = "";
    counts.replaceChildren();
    showError(list, error);
  }
  refresh.disabled = false;
}

for (const filter of [project, author, tag]) filter.onchange = show;
refresh.onclick = load;

followTheme();
await SDK.init({ loaded: false });
const api = await connect();
await load();
await SDK.notifyLoadSucceeded();
