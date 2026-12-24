import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isAssignedTo,
  matches,
  NO_FILTER,
  opened,
  openPullRequests,
  select,
  statusOf,
  type PolicyEvaluation,
  type PullRequest,
} from "../src/pulls.ts";
import { readSettings, writeSettings } from "../src/settings.ts";

const BUILD = "0609b952-1397-4640-95ec-e00a01b2c241";
const COMMENTS = "c6a1889d-b943-4856-b76f-9e46bb6b0df2";
const REVIEWERS = "fa4e907d-c16b-4a4c-9dfa-4906e5d171dd";
const WORK_ITEMS = "40e92b44-2fe1-4dd6-b3d8-74a9c21d0c6e";

const pr = (extra: Partial<PullRequest> = {}): PullRequest => ({
  pullRequestId: 1,
  title: "Fix the menu",
  creationDate: "2026-12-01T10:00:00Z",
  isDraft: false,
  mergeStatus: "succeeded",
  createdBy: { id: "noor", displayName: "Noor de Wit" },
  repository: { id: "r1", name: "storefront", project: { id: "p1", name: "Webshop" } },
  ...extra,
});
const policy = (id: string, status: string, isBlocking = true, isExpired = false): PolicyEvaluation => ({
  status,
  configuration: { isBlocking, type: { id } },
  context: { isExpired },
});
const votes = (...values: number[]) => ({ reviewers: values.map((vote, i) => ({ id: `reviewer${i}`, vote })) });

test("status", () => {
  const passed = policy(BUILD, "approved");
  assert.equal(statusOf(pr({ isDraft: true, mergeStatus: "conflicts" }), []), "draft");
  assert.equal(statusOf(pr({ mergeStatus: "conflicts" }), [passed]), "conflict");
  assert.equal(statusOf(pr(votes(10, -10)), [passed]), "rejected");
  assert.equal(statusOf(pr(), [policy(BUILD, "rejected")]), "failed");
  assert.equal(statusOf(pr(votes(-5)), [passed]), "author");
  assert.equal(statusOf(pr(), [passed, policy(COMMENTS, "rejected")]), "comments");
  assert.equal(statusOf(pr(), [policy(BUILD, "queued", true, true)]), "expired");
  assert.equal(statusOf(pr(), [policy(BUILD, "queued"), policy(REVIEWERS, "queued")]), "notStarted");
  assert.equal(statusOf(pr(), [policy(BUILD, "running"), policy(REVIEWERS, "queued")]), "review", "reading can start");
  assert.equal(statusOf(pr(votes(10)), [policy(BUILD, "running"), policy(REVIEWERS, "approved")]), "running");
  assert.equal(statusOf(pr(votes(10)), [policy(BUILD, "running"), policy(WORK_ITEMS, "rejected")]), "policy");
  assert.equal(statusOf(pr(), [passed, policy(REVIEWERS, "queued")]), "review");
  assert.equal(statusOf(pr(votes(10)), [passed, policy(REVIEWERS, "queued")]), "review", "one of two approvals");
  assert.equal(statusOf(pr(votes(10)), [passed, policy(WORK_ITEMS, "rejected")]), "policy");
  assert.equal(statusOf(pr(votes(10)), [passed, policy(REVIEWERS, "approved")]), "ready");
});

test("optional policies do not hold a pull request back", () => {
  assert.equal(statusOf(pr(votes(5)), [policy(BUILD, "rejected", false)]), "ready");
});

test("assigned to someone", () => {
  assert.equal(isAssignedTo(pr(votes(0, 10)), "reviewer1"), true, "also after voting");
  assert.equal(isAssignedTo(pr(votes(0)), "noor"), false, "the author is not a reviewer");
  assert.equal(isAssignedTo(pr(), "noor"), false);
});

test("without policies a vote decides", () => {
  assert.equal(statusOf(pr(), []), "review");
  assert.equal(statusOf(pr(votes(10)), []), "ready");
});

test("unreadable checks are never shown as ready", () => {
  assert.equal(statusOf(pr(votes(10)), null), "unknown");
});

test("filters, oldest first", () => {
  const other = { id: "r2", name: "pipelines", project: { id: "p2", name: "Platform" } };
  const all = [
    pr({ pullRequestId: 1, creationDate: "2026-12-03T00:00:00Z", labels: [{ name: "security" }] }),
    pr({ pullRequestId: 2, creationDate: "2026-12-01T00:00:00Z", createdBy: { id: "bot", displayName: "Renovate" } }),
    pr({ pullRequestId: 3, creationDate: "2026-12-02T00:00:00Z", repository: other }),
  ];
  const ids = (filter = {}) => select(all, { ...NO_FILTER, ...filter }).map((p) => p.pullRequestId);
  assert.deepEqual(ids(), [2, 3, 1]);
  assert.deepEqual(ids({ projects: ["p2"] }), [3]);
  assert.deepEqual(ids({ projects: ["p1", "p2"] }), [2, 3, 1]);
  assert.deepEqual(ids({ repositories: ["r1"] }), [2, 1]);
  assert.deepEqual(ids({ authors: ["bot"] }), [2]);
  assert.deepEqual(ids({ tags: ["security"] }), [1]);
  assert.deepEqual(ids({ projects: ["p2"], tags: ["security"] }), []);
});

test("days since it was opened count midnights", () => {
  const now = new Date(2026, 11, 10, 1).getTime();
  const on = (month: number, day: number) =>
    opened(pr({ creationDate: new Date(2026, month, day, 23).toISOString() }), now);
  assert.equal(opened(pr({ creationDate: new Date(now).toISOString() }), now), "Today");
  assert.equal(on(11, 9), "Yesterday");
  assert.equal(on(11, 1), "9 days ago");
  assert.equal(on(9, 1), "70 days ago", "also when the clock changed in between");
});

test("the title counts", () => {
  assert.equal(openPullRequests(0), "0 open pull requests");
  assert.equal(openPullRequests(1), "1 open pull request");
});

test("settings survive a round trip and a new widget gets defaults", () => {
  const settings = { ...NO_FILTER, projects: ["p1"], drafts: true };
  assert.deepEqual(readSettings(writeSettings(settings).data), settings);
  assert.deepEqual(readSettings(null), { ...NO_FILTER, drafts: false });
  assert.deepEqual(readSettings(""), readSettings(null));
});

test("a widget saved by version 0.1.0 still opens", () => {
  const old = JSON.stringify({ scope: "project", author: "Renovate", tag: "", drafts: true });
  const settings = readSettings(old);
  assert.equal(settings.drafts, true);
  assert.equal(select([pr()], settings).length, 1);
});

test("search", () => {
  const found = pr({ title: "[SHOP-2999] Fix the menu", labels: [{ name: "needs-design" }] });
  for (const search of ["shop-2999", "[SHOP-2999]", "2999", "MENU", "webshop", "storefront", "noor", "needs-design"])
    assert.ok(matches(found, search), search);
  assert.ok(matches(found, "noor menu shop"), "words from different places, in any order");
  assert.ok(!matches(found, "menu tomasz"), "every word has to be there");
  assert.ok(!matches(found, "menuwebshop"), "a word does not run on into the next field");
  assert.ok(matches(found, "") && matches(found, "  menu "), "spaces do not count");
  assert.ok(matches(pr(), "menu"), "without tags");
  assert.ok(!matches(pr(), ".*"), "the text itself, not a pattern");
});
