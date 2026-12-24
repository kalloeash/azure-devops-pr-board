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
const rows = (frame) => frame.locator("tbody a");
/** Waits until the list has exactly this many pull requests. */
async function count(frame, n) {
  for (let i = 0; i < 100 && (await rows(frame).count()) !== n; i++) await page.waitForTimeout(50);
  assert.equal(await rows(frame).count(), n);
}

await page.goto(preview);
await count(widget, 9);
assert.equal(await widget.locator("td b").count(), 0, "a title is shown as text");
await shoot("widget");
await widget.getByRole("tab", { name: "Waiting" }).click();
await count(widget, 5);
await widget.getByRole("tab", { name: "All" }).click();

await page.getByRole("button", { name: "Configure" }).click();
await panel.getByLabel("Author").selectOption("Renovate");
await count(widget, 3);
await panel.getByLabel("Project").selectOption("Webshop");
await count(widget, 2);
assert.deepEqual(await panel.getByLabel("Repository").locator("option").allTextContents(), [
  "All repositories",
  "Webshop / checkout-api",
  "Webshop / mobile-app",
  "Webshop / storefront",
]);
await shoot("settings", panel.locator("form"));
await page.getByRole("button", { name: "Save" }).click();
await page.locator("#settings").waitFor({ state: "hidden" });
await page.reload();
await count(widget, 2);

await page.goto(`${preview}/board`);
const heading = (text) => full.getByRole("heading", { level: 1, name: text, exact: true }).waitFor();
await heading("10 open pull requests");
await count(full, 10);
assert.deepEqual(await full.locator("tbody td:nth-of-type(3)").allTextContents(), [
  "Ready to merge",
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
await full.getByRole("tab", { name: "Ready to merge" }).click();
await count(full, 1);
await full.getByRole("tab", { name: "Assigned to me" }).click();
await count(full, 3);
await full.getByRole("tab", { name: "All" }).click();

const search = full.getByRole("searchbox");
await search.fill("SHOP-118");
await heading("1 open pull request");
await count(full, 1);
await search.fill("renovate webshop");
await heading("2 open pull requests");
await count(full, 2);
await search.fill("nothing like this");
await full.getByText("No pull requests").waitFor();
await full.getByRole("button", { name: "Clear" }).click();
await heading("10 open pull requests");
await count(full, 10);
assert.equal(await search.inputValue(), "");

/** Opens a filter, returns what there is to choose, and picks one if asked. */
async function filter(name, pick) {
  await full.getByRole("button", { name }).first().click();
  const options = full.getByRole("option");
  await options.first().waitFor();
  const texts = await options.allTextContents();
  if (pick) await full.getByRole("option", { name: pick }).click();
  await page.keyboard.press("Escape");
  return texts;
}
assert.deepEqual(await filter("Author"), [
  "Daan Visser",
  "Lena Fischer",
  "Noor de Wit",
  "Renovate",
  "Sofia Marin",
  "Tomasz Kowal",
]);
assert.ok((await filter("Tag")).includes("hardware"), "a tag that only a merged pull request has");
await filter("Repository", "terraform-modules");
await heading("2 open pull requests");
assert.equal((await filter("terraform-modules"))[0], "terraform-modules", "a chosen repository is at the top");
await heading("2 open pull requests");
assert.deepEqual(await filter("Project", "Webshop"), ["Platform", "Warehouse", "Webshop"]);
await heading("6 open pull requests");
assert.deepEqual(
  (await filter("Repository")).filter((text) => text !== "Webshop"),
  ["checkout-api", "mobile-app", "storefront"],
);
await search.fill("renovate");
await heading("2 open pull requests");
await full.getByRole("menuitem", { name: "Refresh" }).click();
await heading("2 open pull requests");
await count(full, 2);

await page.getByRole("button", { name: "Dark or light" }).click();
await heading("10 open pull requests");
await count(full, 10);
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
