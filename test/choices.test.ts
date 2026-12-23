import assert from "node:assert/strict";
import { test } from "node:test";
import { choicesFrom, repositoriesIn } from "../src/choices.ts";
import type { PullRequest, Repository } from "../src/pulls.ts";

const shop = { id: "p1", name: "Webshop" };
const platform = { id: "p2", name: "Platform" };
const repositories: Repository[] = [
  { id: "r1", name: "storefront", project: shop },
  { id: "r2", name: "api", project: shop },
  { id: "r3", name: "pipelines", project: platform },
];
const by = (id: string, displayName: string, ...labels: string[]) =>
  ({ createdBy: { id, displayName }, labels: labels.map((name) => ({ name })) }) as PullRequest;
const choices = choicesFrom(repositories, [
  by("2", "Tomasz", "major"),
  by("1", "Lena", "bug", "major"),
  by("2", "Tomasz"),
]);
const texts = (list: { text: string }[]) => list.map((c) => c.text);

test("every project, author and tag is there once, in alphabetical order", () => {
  assert.deepEqual(texts(choices.projects), ["Platform", "Webshop"]);
  assert.deepEqual(texts(choices.authors), ["Lena", "Tomasz"]);
  assert.deepEqual(texts(choices.tags), ["bug", "major"]);
});

test("repositories follow the chosen projects", () => {
  assert.deepEqual(texts(repositoriesIn(choices, [])), ["pipelines", "api", "storefront"]);
  assert.deepEqual(texts(repositoriesIn(choices, ["p1"])), ["api", "storefront"]);
});
