export interface Repository {
  id: string;
  name: string;
  project: { id: string; name: string };
  isDisabled?: boolean;
}

export interface PullRequest {
  pullRequestId: number;
  title: string;
  creationDate: string;
  isDraft: boolean;
  mergeStatus?: string;
  createdBy: { id: string; displayName: string };
  repository: Repository;
  reviewers?: { id: string; vote: number }[];
  labels?: { name: string }[];
}

export interface PolicyEvaluation {
  status: string;
  configuration: { isBlocking: boolean; type: { id: string } };
  context?: { isExpired?: boolean; buildId?: number } | null;
}

/** Ids, and names for tags. An empty list lets everything through. */
export interface Filter {
  projects: string[];
  repositories: string[];
  authors: string[];
  tags: string[];
}

export const NO_FILTER: Filter = { projects: [], repositories: [], authors: [], tags: [] };

// Policy type ids are the same in every organisation, their names can be translated.
const BUILD = "0609b952-1397-4640-95ec-e00a01b2c241";
const COMMENTS = "c6a1889d-b943-4856-b76f-9e46bb6b0df2";
const REVIEW = [
  "fa4e907d-c16b-4a4c-9dfa-4906e5d171dd", // minimum number of reviewers
  "fd2167ab-b0be-447a-8ec8-39368250530e", // reviewers required for certain files
];

/** What a pull request needs next, in the order the groups are shown. */
export const GROUPS = {
  ready: "Ready to merge",
  review: "Needs review",
  waiting: "Waiting",
  draft: "Drafts",
} as const;

export type Group = keyof typeof GROUPS;

export const STATUS = {
  ready: { group: "ready", label: "Ready to merge" },
  review: { group: "review", label: "Needs review" },
  conflict: { group: "waiting", label: "Merge conflict" },
  rejected: { group: "waiting", label: "Rejected" },
  failed: { group: "waiting", label: "Build failed" },
  author: { group: "waiting", label: "Waiting for author" },
  comments: { group: "waiting", label: "Open comments" },
  expired: { group: "waiting", label: "Build expired" },
  policy: { group: "waiting", label: "Policy not met" },
  notStarted: { group: "waiting", label: "Build not started" },
  running: { group: "waiting", label: "Build running" },
  unknown: { group: "waiting", label: "Checks unavailable" },
  draft: { group: "draft", label: "Draft" },
} as const satisfies Record<string, { group: Group; label: string }>;

export type Status = keyof typeof STATUS;

/** `evaluations` is null when they could not be read. */
export function statusOf(pr: PullRequest, evaluations: PolicyEvaluation[] | null): Status {
  const votes = (pr.reviewers ?? []).map((r) => r.vote);
  const blocking = (evaluations ?? []).filter((e) => e.configuration.isBlocking && e.status !== "notApplicable");
  const builds = blocking.filter((e) => e.configuration.type.id === BUILD);

  if (pr.isDraft) return "draft";
  if (pr.mergeStatus === "conflicts") return "conflict";
  if (votes.includes(-10)) return "rejected";
  if (builds.some((e) => e.status === "rejected" || e.status === "broken")) return "failed";
  if (votes.includes(-5)) return "author";
  if (!evaluations) return "unknown";
  if (blocking.some((e) => e.configuration.type.id === COMMENTS && e.status !== "approved")) return "comments";
  if (builds.some((e) => e.context?.isExpired)) return "expired";
  if (builds.some((e) => e.status === "queued" && !e.context?.buildId)) return "notStarted";

  const unmet = blocking.filter((e) => e.status !== "approved");
  if (unmet.some((e) => REVIEW.includes(e.configuration.type.id))) return "review";
  if (unmet.some((e) => !builds.includes(e))) return "policy";
  if (unmet.length) return "running";
  return blocking.length || votes.some((v) => v >= 5) ? "ready" : "review";
}

/** Whether this person is a reviewer. A team that is a reviewer does not count for its members. */
export function isAssignedTo(pr: PullRequest, person: string): boolean {
  return (pr.reviewers ?? []).some((r) => r.id === person);
}

/** Oldest first: those are the ones that get forgotten. */
export function select(prs: PullRequest[], { projects, repositories, authors, tags }: Filter): PullRequest[] {
  const allows = (chosen: string[], ...values: string[]) => !chosen.length || values.some((v) => chosen.includes(v));
  return prs
    .filter(
      (pr) =>
        allows(projects, pr.repository.project.id) &&
        allows(repositories, pr.repository.id) &&
        allows(authors, pr.createdBy.id) &&
        allows(tags, ...(pr.labels ?? []).map((l) => l.name)),
    )
    .sort((a, b) => a.creationDate.localeCompare(b.creationDate));
}

/** Whether every word is somewhere in what the list shows of a pull request. */
export function matches(pr: PullRequest, search: string): boolean {
  const { name, project } = pr.repository;
  const text = [pr.title, project.name, name, pr.createdBy.displayName, ...(pr.labels ?? []).map((l) => l.name)]
    .join("\n")
    .toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

export function openPullRequests(count: number): string {
  return `${count} open pull request${count === 1 ? "" : "s"}`;
}

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);

/** "Today", "Yesterday", "34 days ago". */
export function opened(pr: PullRequest, now = Date.now()): string {
  const days = Math.round((startOfDay(now) - startOfDay(Date.parse(pr.creationDate))) / 86_400_000);
  const text = new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-days, "day");
  return text[0].toUpperCase() + text.slice(1);
}
