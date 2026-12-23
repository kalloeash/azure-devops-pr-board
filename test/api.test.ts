import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createApi } from "../src/api.ts";
import type { PullRequest } from "../src/pulls.ts";

const api = createApi("https://dev.azure.com/example/", async () => "token");
const pr = {
  pullRequestId: 7,
  repository: { name: "my repo", project: { id: "p1", name: "Web shop" } },
} as PullRequest;

function answer(t: TestContext, reply: (url: URL) => Response) {
  const urls: URL[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(new URL(url));
    return reply(urls.at(-1)!);
  });
  return urls;
}

test("reads every page", async (t) => {
  const urls = answer(t, (url) =>
    Response.json({ value: Array(url.searchParams.get("$skip") === "0" ? 100 : 3).fill(pr) }),
  );
  assert.equal((await api.openPullRequests()).length, 103);
  assert.deepEqual(
    urls.map((u) => u.searchParams.get("$skip")),
    ["0", "100"],
  );
  assert.equal(urls[0].pathname, "/example/_apis/git/pullrequests");
});

test("leaves out disabled repositories", async (t) => {
  answer(t, () => Response.json({ value: [{ id: "r1" }, { id: "r2", isDisabled: true }] }));
  assert.deepEqual(await api.repositories(), [{ id: "r1" }]);
});

test("the page works without the closed pull requests", async (t) => {
  const urls = answer(t, () => new Response("", { status: 500 }));
  assert.deepEqual(await api.recentPullRequests(), []);
  assert.equal(urls[0].searchParams.get("searchCriteria.status"), "all");
});

test("an expired sign-in is an error, not an empty list", async (t) => {
  answer(t, () => new Response("<html>", { status: 203 }));
  await assert.rejects(api.openPullRequests(), /203/);
});

test("checks that cannot be read give null", async (t) => {
  answer(t, () => new Response("", { status: 403 }));
  assert.equal(await api.evaluations(pr), null);
});

test("links are encoded", () => {
  assert.equal(api.linkTo(pr), "https://dev.azure.com/example/Web%20shop/_git/my%20repo/pullrequest/7");
});
