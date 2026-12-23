import * as SDK from "azure-devops-extension-sdk";
import type { Api } from "./api.ts";
import { connect } from "./connect.ts";
import { SUCCESS, type Widget, type WidgetSettings } from "./dashboard.ts";
import { groupOf, showCounts, showError, showList, type Row } from "./list.ts";
import { select, statusOf, type Group } from "./pulls.ts";
import { readSettings } from "./settings.ts";
import { followTheme } from "./theme.ts";

const MAX = 50;
const title = document.getElementById("title")!;
const counts = document.getElementById("counts")!;
const list = document.getElementById("list")!;
const more = document.getElementById("more")!;
let latest = 0;

function render(rows: Row[], api: Api, chosen?: Group) {
  showCounts(counts, rows, chosen, "short", (group) => render(rows, api, group));
  showList(
    list,
    rows.filter((r) => !chosen || groupOf(r) === chosen),
    api,
  );
}

async function show(widget: WidgetSettings) {
  const run = ++latest;
  title.textContent = widget.name;
  try {
    const settings = readSettings(widget.customSettings?.data);
    const api = await connect();
    const project = settings.scope === "project" ? SDK.getWebContext().project.id : undefined;
    const found = select(await api.openPullRequests(project), settings);
    const rows = await Promise.all(
      found.slice(0, MAX).map(async (pr) => ({ pr, status: statusOf(pr, await api.evaluations(pr)) })),
    );
    // While the settings are being edited a newer request can overtake this one.
    if (run !== latest) return SUCCESS;

    title.textContent = `${widget.name} (${found.length})`;
    more.textContent = found.length > MAX ? `The ${MAX} oldest of ${found.length}` : "";
    render(rows, api);
  } catch (error) {
    counts.replaceChildren();
    more.textContent = "";
    showError(list, error);
  }
  return SUCCESS;
}

const widget: Widget = { preload: async () => SUCCESS, load: show, reload: show };

followTheme();
await SDK.init();
SDK.register("pr-board-widget", widget);
