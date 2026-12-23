import assert from "node:assert/strict";
import { test } from "node:test";
import { age, select, statusOf, type PolicyEvaluation, type PullRequest } from "../src/pulls.ts";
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
  createdBy: { displayName: "Noor de Wit" },
  repository: { name: "storefront", project: { id: "p1", name: "Webshop" } },
  ...extra,
});
const policy = (id: string, status: string, isBlocking = true, isExpired = false): PolicyEvaluation => ({
  status,
  configuration: { isBlocking, type: { id } },
  context: { isExpired },
});
const votes = (...values: number[]) => ({ reviewers: values.map((vote) => ({ vote })) });

test("status", () => {
  const passed = policy(BUILD, "approved");
  assert.equal(statusOf(pr({ isDraft: true, mergeStatus: "conflicts" }), []), "draft");
  assert.equal(statusOf(pr({ mergeStatus: "conflicts" }), [passed]), "conflict");
  assert.equal(statusOf(pr(votes(10, -10)), [passed]), "rejected");
  assert.equal(statusOf(pr(), [policy(BUILD, "rejected")]), "failed");
  assert.equal(statusOf(pr(votes(-5)), [passed]), "author");
  assert.equal(statusOf(pr(), [passed, policy(COMMENTS, "rejected")]), "comments");
  assert.equal(statusOf(pr(), [policy(BUILD, "queued", true, true)]), "expired");
  assert.equal(statusOf(pr(), [policy(BUILD, "queued"), policy(REVIEWERS, "queued")]), "waiting");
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

test("without policies a vote decides", () => {
  assert.equal(statusOf(pr(), []), "review");
  assert.equal(statusOf(pr(votes(10)), []), "ready");
});

test("unreadable checks are never shown as ready", () => {
  assert.equal(statusOf(pr(votes(10)), null), "unknown");
});

test("filters, oldest first", () => {
  const all = [
    pr({ pullRequestId: 1, creationDate: "2026-12-03T00:00:00Z", labels: [{ name: "Security" }] }),
    pr({ pullRequestId: 2, creationDate: "2026-12-01T00:00:00Z", createdBy: { displayName: "Renovate" } }),
    pr({ pullRequestId: 3, creationDate: "2026-12-02T00:00:00Z", isDraft: true }),
  ];
  const ids = (filter = {}) => select(all, filter).map((p) => p.pullRequestId);
  assert.deepEqual(ids(), [2, 3, 1]);
  assert.deepEqual(ids({ drafts: false }), [2, 1]);
  assert.deepEqual(ids({ author: "renov" }), [2]);
  assert.deepEqual(ids({ tag: "security" }), [1]);
  assert.deepEqual(ids({ project: "Other" }), []);
});

test("age", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  assert.equal(age("2026-12-10T01:00:00Z", now), "today");
  assert.equal(age("2026-12-09T01:00:00Z", now), "1 day");
  assert.equal(age("2026-12-01T01:00:00Z", now), "9 days");
});

test("settings survive a round trip and a new widget gets defaults", () => {
  const settings = { scope: "project", author: "Renovate", tag: "", drafts: true } as const;
  assert.deepEqual(readSettings(writeSettings(settings).data), settings);
  assert.equal(readSettings(null).scope, "all");
  assert.equal(readSettings("").drafts, false);
});
