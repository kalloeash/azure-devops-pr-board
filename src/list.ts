import type { Api } from "./api.ts";
import { age, GROUPS, STATUS, type Group, type PullRequest, type Status } from "./pulls.ts";

export interface Row {
  pr: PullRequest;
  status: Status;
}

export const groupOf = (row: Row): Group => STATUS[row.status].group;
const groups = Object.keys(GROUPS) as Group[];

function element(tag: string, className: string, ...children: (string | Node)[]): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

function row({ pr, status }: Row, api: Api): HTMLElement {
  const { name, project } = pr.repository;
  const { group, label, next } = STATUS[status];
  const link = document.createElement("a");
  link.href = api.linkTo(pr);
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = link.title = pr.title;

  const tags = (pr.labels ?? []).map((l) => l.name).join(", ");
  const where = [`${project.name} / ${name}`, pr.createdBy.displayName, tags].filter(Boolean).join(" · ");
  return element(
    "li",
    group,
    element("div", "what", link, element("div", "where", where)),
    element("div", "state", element("span", "status", label), element("span", "next", next)),
    element("div", "age", age(pr.creationDate)),
  );
}

export function showList(target: HTMLElement, rows: Row[], api: Api): void {
  target.replaceChildren(
    rows.length
      ? element("ul", "pulls", ...rows.map((r) => row(r, api)))
      : element("p", "note", "No open pull requests here."),
  );
}

export function showGroups(target: HTMLElement, rows: Row[], api: Api): void {
  const sections = groups.map((group) => {
    const own = rows.filter((r) => groupOf(r) === group);
    if (!own.length) return "";
    const { label, about } = GROUPS[group];
    const list = element("div", "");
    showList(list, own, api);
    return element("section", "group", element("header", "", element("h2", "", label), element("p", "", about)), list);
  });
  target.replaceChildren(...sections);
  if (!rows.length) showList(target, rows, api);
}

/** One button per group with its number. Pressing the chosen one again shows everything. */
export function showCounts(
  target: HTMLElement,
  rows: Row[],
  chosen: Group | undefined,
  name: "label" | "short",
  choose: (group?: Group) => void,
): void {
  target.replaceChildren(
    ...groups.map((group) => {
      const count = rows.filter((r) => groupOf(r) === group).length;
      const button = element(
        "button",
        group,
        element("span", "", GROUPS[group][name]),
        element("b", "", String(count)),
      ) as HTMLButtonElement;
      button.type = "button";
      button.title = GROUPS[group].about;
      button.disabled = !count;
      button.ariaPressed = String(group === chosen);
      button.onclick = () => choose(group === chosen ? undefined : group);
      return button;
    }),
  );
}

export function showError(target: HTMLElement, error: unknown): void {
  const reason = error instanceof Error ? error.message : String(error);
  target.replaceChildren(element("p", "note", `The pull requests could not be loaded. ${reason}.`));
}
