import type { PolicyEvaluation, PullRequest, Repository } from "./pulls.ts";

const PAGE = 100;
const HISTORY = 1000;

export interface Api {
  openPullRequests(): Promise<PullRequest[]>;
  /** The newest pull requests, also the closed ones: they tell who opens them and which tags are in use. Empty when they cannot be read. */
  recentPullRequests(): Promise<PullRequest[]>;
  repositories(): Promise<Repository[]>;
  evaluations(pr: PullRequest): Promise<PolicyEvaluation[] | null>;
  linkTo(pr: PullRequest): string;
}

/** `baseUrl` is the organisation or collection, ending in a slash. */
export function createApi(baseUrl: string, getToken: () => Promise<string>): Api {
  async function get<T>(path: string, params: Record<string, string>): Promise<T[]> {
    const response = await fetch(`${baseUrl}${path}?${new URLSearchParams(params)}`, {
      headers: { Authorization: `Bearer ${await getToken()}` },
    });
    // Azure DevOps answers an expired sign-in with 203 and an HTML page.
    if (!response.ok || response.status === 203) throw new Error(`Azure DevOps answered ${response.status}`);
    return ((await response.json()) as { value: T[] }).value;
  }

  return {
    async openPullRequests() {
      const all: PullRequest[] = [];
      for (;;) {
        const page = await get<PullRequest>("_apis/git/pullrequests", {
          "searchCriteria.status": "active",
          $top: String(PAGE),
          $skip: String(all.length),
          "api-version": "7.1",
        });
        all.push(...page);
        if (page.length < PAGE) return all;
      }
    },

    recentPullRequests() {
      return get<PullRequest>("_apis/git/pullrequests", {
        "searchCriteria.status": "all",
        $top: String(HISTORY),
        "api-version": "7.1",
      }).catch(() => []);
    },

    async repositories() {
      const all = await get<Repository>("_apis/git/repositories", { "api-version": "7.1" });
      return all.filter((r) => !r.isDisabled);
    },

    evaluations(pr) {
      const project = pr.repository.project.id;
      return get<PolicyEvaluation>(`${project}/_apis/policy/evaluations`, {
        artifactId: `vstfs:///CodeReview/CodeReviewId/${project}/${pr.pullRequestId}`,
        "api-version": "7.1-preview.1",
      }).catch(() => null);
    },

    linkTo(pr) {
      const { name, project } = pr.repository;
      return baseUrl + [project.name, "_git", name, "pullrequest", pr.pullRequestId].map(encodeURIComponent).join("/");
    },
  };
}
