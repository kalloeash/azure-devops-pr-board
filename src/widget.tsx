import * as SDK from "azure-devops-extension-sdk";
import { useState } from "react";
import { render } from "react-dom";
import type { Api } from "./api.ts";
import { connect } from "./connect.ts";
import { SUCCESS, type Widget, type WidgetSettings } from "./dashboard.ts";
import { isNarrow, LoadError, PullRequests, readRows, Tabs, type Row, type Shown } from "./list.tsx";
import { select, statusOf } from "./pulls.ts";
import { readSettings } from "./settings.ts";
import "./style.css";

const MAX = 50;
const root = document.getElementById("root");
let latest = 0;

function List({ name, rows, total }: { name: string; rows: Row[]; total: number }) {
  const [shown, setShown] = useState<Shown>("all");
  return (
    <>
      <h2 className="title-xs text-ellipsis">{name}</h2>
      {!isNarrow() && <Tabs rows={rows} shown={shown} choose={setShown} />}
      <div className="flex-grow scroll-auto">
        <PullRequests rows={rows} shown={isNarrow() ? "all" : shown} />
        {total > MAX && (
          <p className="note secondary-text">
            Showing the {MAX} oldest of {total}.
          </p>
        )}
      </div>
    </>
  );
}

async function read(api: Api, widget: WidgetSettings) {
  const settings = readSettings(widget.customSettings?.data);
  const open = await api.openPullRequests();
  const found = select(open, settings).filter((pr) => settings.drafts || !pr.isDraft);
  const rows = await readRows(api, found.slice(0, MAX), async (pr) => statusOf(pr, await api.evaluations(pr)));
  return { rows, total: found.length };
}

async function show(widget: WidgetSettings) {
  const run = ++latest;
  try {
    const found = await read(await connect(), widget);
    // While the settings are being edited a newer request can overtake this one.
    if (run === latest) render(<List name={widget.name} {...found} />, root);
  } catch (error) {
    if (run === latest) render(<LoadError error={error} />, root);
  }
  return SUCCESS;
}

const widget: Widget = { preload: async () => SUCCESS, load: show, reload: show };

await SDK.init();
SDK.register("pr-board-widget", widget);
