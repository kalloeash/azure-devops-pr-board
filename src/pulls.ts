export interface PullRequest {
  pullRequestId: number;
  title: string;
  creationDate: string;
  isDraft: boolean;
  mergeStatus?: string;
  createdBy: { displayName: string };
  repository: { name: string; project: { id: string; name: string } };
  reviewers?: { vote: number }[];
  labels?: { name: string }[];
}

export interface PolicyEvaluation {
  status: string;
  configuration: { isBlocking: boolean; type: { id: string } };
  context?: { isExpired?: boolean; buildId?: number } | null;
}

export interface Filter {
  project?: string;
  author?: string;
  tag?: string;
  drafts?: boolean;
}

// Policy type ids are the same in every organisation, their names can be translated.
const BUILD = "0609b952-1397-4640-95ec-e00a01b2c241";
const COMMENTS = "c6a1889d-b943-4856-b76f-9e46bb6b0df2";
const REVIEW = [
  "fa4e907d-c16b-4a4c-9dfa-4906e5d171dd", // minimum number of reviewers
  "fd2167ab-b0be-447a-8ec8-39368250530e", // reviewers required for certain files
];

/** What a pull request is waiting for, in the order the groups are shown. */
export const GROUPS = {
  ready: { label: "Ready to merge", short: "Ready", about: "Nothing is holding these back. Merge them." },
  review: { label: "Needs a review", short: "Review", about: "Someone has to read and approve these." },
  blocked: {
    label: "Blocked",
    short: "Blocked",
    about: "Something is in the way. Each line says what to do about it.",
  },
  draft: { label: "Drafts", short: "Drafts", about: "The author is still working on these." },
} as const;

export type Group = keyof typeof GROUPS;

export const STATUS = {
  conflict: { group: "blocked", label: "Merge conflict", next: "Resolve it with the target branch" },
  rejected: { group: "blocked", label: "Rejected", next: "A reviewer voted against it" },
  failed: { group: "blocked", label: "Build failed", next: "Fix the build" },
  author: { group: "blocked", label: "Waiting for author", next: "A reviewer asked for changes" },
  comments: { group: "blocked", label: "Open comments", next: "Resolve the comments" },
  expired: { group: "blocked", label: "Build expired", next: "Queue the build again" },
  policy: { group: "blocked", label: "Policy not met", next: "Open it to see which one" },
  waiting: { group: "blocked", label: "Build not started", next: "Start the build" },
  running: { group: "blocked", label: "Build running", next: "Merge it when the build passes" },
  unknown: { group: "blocked", label: "Checks unavailable", next: "Open it to see the checks" },
  review: { group: "review", label: "Needs review", next: "Read it and vote" },
  ready: { group: "ready", label: "Ready", next: "Complete the pull request" },
  draft: { group: "draft", label: "Draft", next: "Nothing to do yet" },
} as const satisfies Record<string, { group: Group; label: string; next: string }>;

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
  if (builds.some((e) => e.status === "queued" && !e.context?.buildId)) return "waiting";

  const unmet = blocking.filter((e) => e.status !== "approved");
  if (unmet.some((e) => REVIEW.includes(e.configuration.type.id))) return "review";
  if (unmet.some((e) => !builds.includes(e))) return "policy";
  if (unmet.length) return "running";
  return blocking.length || votes.some((v) => v >= 5) ? "ready" : "review";
}

/** Oldest first: those are the ones that get forgotten. */
export function select(prs: PullRequest[], { project, author, tag, drafts = true }: Filter): PullRequest[] {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  return prs
    .filter(
      (pr) =>
        (!project || pr.repository.project.name === project) &&
        (!author || pr.createdBy.displayName.toLowerCase().includes(author.toLowerCase())) &&
        (!tag || (pr.labels ?? []).some((l) => same(l.name, tag))) &&
        (drafts || !pr.isDraft),
    )
    .sort((a, b) => a.creationDate.localeCompare(b.creationDate));
}

export function age(date: string, now = Date.now()): string {
  const days = Math.floor((now - Date.parse(date)) / 86_400_000);
  if (days < 1) return "today";
  return days === 1 ? "1 day" : `${days} days`;
}
