import type { PolicyEvaluation, PullRequest } from "./pulls.ts";

const PAGE = 100;

export interface Api {
  openPullRequests(projectId?: string): Promise<PullRequest[]>;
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
    async openPullRequests(projectId) {
      const all: PullRequest[] = [];
      for (;;) {
        const page = await get<PullRequest>(`${projectId ? `${projectId}/` : ""}_apis/git/pullrequests`, {
          "searchCriteria.status": "active",
          $top: String(PAGE),
          $skip: String(all.length),
          "api-version": "7.1",
        });
        all.push(...page);
        if (page.length < PAGE) return all;
      }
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
