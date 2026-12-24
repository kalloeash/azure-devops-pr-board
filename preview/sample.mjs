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

const projects = {
  Webshop: ["checkout-api", "storefront", "mobile-app"],
  Platform: ["pipelines", "terraform-modules"],
  Warehouse: ["scanner"],
};
const repositories = Object.entries(projects).flatMap(([project, names]) =>
  names.map((name) => ({ id: name, name, project: { id: project.toLowerCase(), name: project } })),
);

function pull(id, days, repo, author, title, policies, extra = {}) {
  return {
    policies,
    pullRequestId: id,
    title,
    creationDate: new Date(Date.now() - days * 86_400_000).toISOString(),
    isDraft: false,
    mergeStatus: "succeeded",
    createdBy: { id: author, displayName: author },
    repository: repositories.find((r) => r.name === repo),
    reviewers: [],
    ...extra,
  };
}

export const SAMPLE_USER = "Daan Visser";
const vote = (v) => ({ reviewers: [{ id: "Sofia Marin", vote: v }] });
const assigned = { reviewers: [{ id: SAMPLE_USER, vote: 0 }] };
const tags = (...names) => ({ labels: names.map((name) => ({ name })) });

// Newest first, like Azure DevOps.
const pulls = [
  pull(412, 41, "terraform-modules", "Noor de Wit", "Move the state files to the new storage account", [
    passed,
    policy(COMMENTS, "rejected"),
  ]),
  pull(
    431,
    23,
    "checkout-api",
    "Renovate",
    "Update dependency Serilog to v5",
    [policy(BUILD, "rejected")],
    tags("dependencies", "major"),
  ),
  pull(446, 12, "storefront", "Tomasz Kowal", "[SHOP-118] Remember the chosen delivery slot", [passed, waiting], {
    mergeStatus: "conflicts",
    ...assigned,
  }),
  pull(
    450,
    9,
    "storefront",
    "Renovate",
    "Update npm packages",
    [policy(BUILD, "queued", true), waiting],
    tags("dependencies"),
  ),
  pull(
    457,
    6,
    "pipelines",
    "Lena Fischer",
    "Cache NuGet packages between runs",
    [passed, policy(REVIEWERS, "approved")],
    vote(10),
  ),
  pull(461, 4, "checkout-api", "Noor de Wit", "Return 409 when a basket was already paid", [passed, waiting], vote(-5)),
  pull(463, 3, "checkout-api", "Tomasz Kowal", "Allow <b> tags in order notes", [passed, waiting], assigned),
  pull(
    466,
    2,
    "pipelines",
    "Renovate",
    "Update Trivy to v0.77.0",
    [policy(BUILD, "running"), waiting],
    tags("dependencies"),
  ),
  pull(467, 1, "terraform-modules", "Lena Fischer", "Try out ephemeral agents", [], { isDraft: true }),
  pull(468, 0, "storefront", "Lena Fischer", "Fix the focus order in the menu", [passed, waiting], assigned),
].reverse();

// Merged ones only add choices to the filters.
const merged = [
  pull(405, 50, "mobile-app", "Sofia Marin", "Show the order number", [], tags("needs-design")),
  pull(398, 62, "scanner", "Daan Visser", "Read damaged labels", [], tags("hardware")),
];

/** Answers the calls the extension makes, or undefined. */
export function sampleAnswer({ pathname, searchParams }) {
  if (pathname.endsWith("/_apis/git/repositories")) return repositories;
  if (pathname.endsWith("/_apis/git/pullrequests")) {
    const found = searchParams.get("searchCriteria.status") === "all" ? [...pulls, ...merged] : pulls;
    return found.map(({ policies, ...pr }) => pr);
  }
  if (pathname.endsWith("/_apis/policy/evaluations")) {
    const id = Number(searchParams.get("artifactId").split("/").pop());
    return pulls.find((p) => p.pullRequestId === id)?.policies;
  }
}
