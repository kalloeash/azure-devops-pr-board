// Runs the built extension inside the preview. SHOTS=docs renews the pictures of the README.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const PORT = (process.env.PORT ??= "4174");
await import("../preview/server.mjs");
const preview = `http://localhost:${PORT}`;

const shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const shoot = (name, part = page.locator("#main iframe")) =>
  shots &&
  part.screenshot({
    path: `${shots}/${name}.png`,
    style: ".tile button { visibility: hidden }",
  });

const widget = page.frameLocator('iframe[src$="widget.html"]');
const panel = page.frameLocator('iframe[src$="settings-panel.html"]');
const full = page.frameLocator('iframe[src$="page.html"]');
const title = (text) => widget.getByRole("heading", { name: text, exact: true }).waitFor();

await page.goto(preview);
await title("Open pull requests (9)");
assert.equal(await widget.locator("li b").count(), 0, "a title is shown as text");
await shoot("widget");
await widget.getByRole("button", { name: "Blocked 5" }).click();
assert.equal(await widget.locator("li").count(), 5);
await widget.getByRole("button", { name: "Blocked 5" }).click();
assert.equal(await widget.locator("li").count(), 9);

await page.getByRole("button", { name: "Configure" }).click();
await panel.getByLabel("Author").fill("renovate");
await panel.getByLabel("Author").press("Tab");
await title("Open pull requests (3)");
await panel.getByLabel("Pull requests from").selectOption("project");
await title("Open pull requests (2)");
await shoot("settings", panel.locator("form"));
await page.getByRole("button", { name: "Save" }).click();
await page.locator("#settings").waitFor({ state: "hidden" });
await page.reload();
await title("Open pull requests (2)");

await page.goto(`${preview}/repos`);
const heading = (text) => full.getByRole("heading", { level: 1, name: text }).waitFor();
await heading("10 open pull requests, 1 ready to merge.");
assert.deepEqual(await full.locator(".group h2").allTextContents(), [
  "Ready to merge",
  "Needs a review",
  "Blocked",
  "Drafts",
]);
assert.deepEqual(await full.locator(".status").allTextContents(), [
  "Ready",
  "Needs review",
  "Needs review",
  "Needs review",
  "Open comments",
  "Build failed",
  "Merge conflict",
  "Build expired",
  "Waiting for author",
  "Draft",
]);
await shoot("page");
await full.getByRole("button", { name: "Ready to merge 1" }).click();
assert.equal(await full.locator(".group").count(), 1);
await full.getByLabel("Project").selectOption("Webshop");
await heading("6 open pull requests, none ready to merge.");
assert.equal(await full.locator(".group").count(), 2, "an empty group is not kept as filter");
await full.getByRole("button", { name: "Refresh" }).click();
await heading("6 open pull requests, none ready to merge.");

await page.getByRole("button", { name: "Dark or light" }).click();
await heading("10 open pull requests, 1 ready to merge.");
await shoot("page-dark");

await page.route("**/_apis/git/pullrequests*", (route) =>
  route.request().frame().parentFrame() ? route.fulfill({ status: 401 }) : route.continue(),
);
await page.goto(preview);
await widget.getByText("could not be loaded").waitFor();

assert.deepEqual(errors, []);
console.log("browser checks passed");
await browser.close();
process.exit();
