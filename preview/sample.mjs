const BUILD = "0609b952-1397-4640-95ec-e00a01b2c241";
const COMMENTS = "c6a1889d-b943-4856-b76f-9e46bb6b0df2";
const REVIEWERS = "fa4e907d-c16b-4a4c-9dfa-4906e5d171dd";

const policy = (id, status, isExpired) => ({
  status,
  configuration: { isBlocking: true, type: { id } },
  context: isExpired ? { isExpired } : null,
});
const passed = policy(BUILD, "approved");
const waiting = policy(REVIEWERS, "queued");

const projects = { Webshop: "11111111-0000-0000-0000-000000000001", Platform: "11111111-0000-0000-0000-000000000002" };

function pull(id, days, project, repo, author, title, policies, extra = {}) {
  return {
    policies,
    pullRequestId: id,
    title,
    creationDate: new Date(Date.now() - days * 86_400_000).toISOString(),
    isDraft: false,
    mergeStatus: "succeeded",
    createdBy: { displayName: author },
    repository: { name: repo, project: { id: projects[project], name: project } },
    reviewers: [],
    ...extra,
  };
}

const vote = (v) => ({ reviewers: [{ vote: v }] });
const tags = (...names) => ({ labels: names.map((name) => ({ name })) });

// Newest first, like Azure DevOps.
const pulls = [
  pull(412, 41, "Platform", "terraform-modules", "Noor de Wit", "Move the state files to the new storage account", [
    passed,
    policy(COMMENTS, "rejected"),
  ]),
  pull(
    431,
    23,
    "Webshop",
    "checkout-api",
    "Renovate",
    "Update dependency Serilog to v5",
    [policy(BUILD, "rejected")],
    tags("dependencies", "major"),
  ),
  pull(446, 12, "Webshop", "storefront", "Tomasz Kowal", "Remember the chosen delivery slot", [passed, waiting], {
    mergeStatus: "conflicts",
  }),
  pull(
    450,
    9,
    "Webshop",
    "storefront",
    "Renovate",
    "Update npm packages",
    [policy(BUILD, "queued", true), waiting],
    tags("dependencies"),
  ),
  pull(
    457,
    6,
    "Platform",
    "pipelines",
    "Lena Fischer",
    "Cache NuGet packages between runs",
    [passed, policy(REVIEWERS, "approved")],
    vote(10),
  ),
  pull(
    461,
    4,
    "Webshop",
    "checkout-api",
    "Noor de Wit",
    "Return 409 when a basket was already paid",
    [passed, waiting],
    vote(-5),
  ),
  pull(463, 3, "Webshop", "checkout-api", "Tomasz Kowal", "Allow <b> tags in order notes", [passed, waiting]),
  pull(
    466,
    2,
    "Platform",
    "pipelines",
    "Renovate",
    "Update Trivy to v0.77.0",
    [policy(BUILD, "running"), waiting],
    tags("dependencies"),
  ),
  pull(467, 1, "Platform", "terraform-modules", "Lena Fischer", "Try out ephemeral agents", [], { isDraft: true }),
  pull(468, 0, "Webshop", "storefront", "Lena Fischer", "Fix the focus order in the menu", [passed, waiting]),
].reverse();

/** Answers the two calls the extension makes, or undefined. */
export function sampleAnswer(url) {
  const project = url.pathname.split("/").find((part) => Object.values(projects).includes(part));
  if (url.pathname.endsWith("/_apis/git/pullrequests")) {
    return pulls.filter((p) => !project || p.repository.project.id === project).map(({ policies, ...pr }) => pr);
  }
  if (url.pathname.endsWith("/_apis/policy/evaluations")) {
    const id = Number(url.searchParams.get("artifactId").split("/").pop());
    return pulls.find((p) => p.pullRequestId === id)?.policies;
  }
}
