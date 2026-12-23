import type { Filter, PullRequest, Repository } from "./pulls.ts";

export interface Choice {
  id: string;
  text: string;
  /** The project of a repository. */
  project?: { id: string; name: string };
}

export type Choices = Record<keyof Filter, Choice[]>;

const byText = (a: Choice, b: Choice) => a.text.localeCompare(b.text);

function unique(choices: Choice[]): Choice[] {
  return [...new Map(choices.map((c) => [c.id, c])).values()].sort(byText);
}

/** Everything there is to choose from, also when it has no open pull request at the moment. */
export function choicesFrom(repositories: Repository[], prs: PullRequest[]): Choices {
  return {
    projects: unique(repositories.map(({ project }) => ({ id: project.id, text: project.name }))),
    repositories: unique(repositories.map(({ id, name, project }) => ({ id, text: name, project }))).sort((a, b) =>
      a.project!.name.localeCompare(b.project!.name),
    ),
    authors: unique(prs.map(({ createdBy }) => ({ id: createdBy.id, text: createdBy.displayName }))),
    tags: unique(prs.flatMap((pr) => (pr.labels ?? []).map(({ name }) => ({ id: name, text: name })))),
  };
}

/** The repositories of the chosen projects, or all of them. */
export function repositoriesIn(choices: Choices, projects: string[]): Choice[] {
  return choices.repositories.filter((r) => !projects.length || projects.includes(r.project!.id));
}
