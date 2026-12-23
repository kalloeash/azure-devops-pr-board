// Plays the part of Azure DevOps: it loads the built files in iframes and talks to them through the SDK's own channel.
import { channelManager } from "../node_modules/azure-devops-extension-sdk/esm/XDM.js";
import type { Widget, WidgetConfiguration, WidgetSettings } from "../src/dashboard.ts";
import type { PullRequest } from "../src/pulls.ts";
import type { CustomSettings } from "../src/settings.ts";

interface Saved extends WidgetSettings {
  size: string;
}

const DARK = {
  "background-color": "#1b1a19",
  "text-primary-color": "rgba(255, 255, 255, .9)",
  "text-secondary-color": "rgba(255, 255, 255, .6)",
  "communication-foreground": "#6cb8f6",
};

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const main = byId("main");
const aside = byId("settings");
const name = byId<HTMLInputElement>("name");
const size = byId<HTMLSelectElement>("size");
// "This project" is the project of the newest pull request.
const newest = await fetch("/ado/_apis/git/pullrequests?searchCriteria.status=active&$top=1&api-version=7.1");
const project = ((await newest.json()) as { value: PullRequest[] }).value[0]?.repository.project;
const dark = localStorage.getItem("theme") === "dark";

/** Opens a page of the extension and returns the object it registered. */
function open<T>(parent: HTMLElement, page: string, registered?: string): Promise<T> {
  const frame = document.createElement("iframe");
  parent.replaceChildren(frame);
  const channel = channelManager.addChannel(frame.contentWindow!, location.origin);
  const services: Record<string, object> = {
    "ms.vss-features.location-service": { getServiceLocation: async () => `${location.origin}/ado/` },
  };
  return new Promise((resolve) => {
    channel.getObjectRegistry().register("DevOps.ServiceManager", { getService: (id: string) => services[id] });
    channel.getObjectRegistry().register("DevOps.HostControl", {
      initialHandshake() {
        // The extension registers its object right after it has read this answer.
        setTimeout(() => resolve(registered ? channel.getRemoteObjectProxy<T>(registered) : (undefined as T)));
        return {
          contributionId: registered,
          context: {
            extension: { id: "preview" },
            user: {},
            host: { name: "preview" },
            pageContext: { webContext: { project, team: {} } },
          },
          initialConfig: {},
          themeData: dark ? DARK : {},
        };
      },
      getAccessToken: () => ({ token: "preview" }),
      notifyLoadSucceeded() {},
    });
    frame.src = `/dist/${page}.html`;
  });
}

async function dashboard() {
  let saved = (JSON.parse(localStorage.getItem("widget") ?? "null") as Saved | null) ?? {
    name: "Open pull requests",
    size: "4x2",
    customSettings: { data: null },
  };

  main.innerHTML = `<div class="tile ours"><div></div><button type="button">Configure</button></div>`;
  const tile = main.querySelector<HTMLElement>(".tile")!;
  const resize = (value: string) => {
    const [columns, rows] = value.split("x").map((n) => Number(n) * 170 - 10);
    tile.style.width = `${columns}px`;
    tile.firstElementChild!.setAttribute("style", `height: ${rows}px`);
  };
  resize(saved.size);
  const widget = await open<Widget>(tile.firstElementChild as HTMLElement, "widget", "pr-board-widget");
  await widget.load(saved);

  tile.querySelector("button")!.onclick = async () => {
    let draft = saved;
    const change = (part: Partial<Saved>) => {
      draft = { ...draft, ...part };
      resize(draft.size);
      return widget.reload(draft);
    };
    aside.hidden = false;
    name.value = saved.name;
    size.value = saved.size;
    name.onchange = () => change({ name: name.value });
    size.onchange = () => change({ size: size.value });
    const panel = await open<WidgetConfiguration>(byId("panel"), "settings-panel", "pr-board-widget-settings");
    await panel.load(saved, {
      notify: (_event: string, { data }: { data: CustomSettings }) => change({ customSettings: data }),
    });

    byId("save").onclick = async () => {
      saved = { ...draft, customSettings: (await panel.onSave()).customSettings };
      localStorage.setItem("widget", JSON.stringify(saved));
      aside.hidden = true;
      await widget.reload(saved);
    };
    byId("cancel").onclick = () => {
      aside.hidden = true;
      resize(saved.size);
      return widget.reload(saved);
    };
  };
}

const HOW: Record<string, string> = {
  "/":
    "The widget on a dashboard. In Azure DevOps you put it there with Edit, Add a widget, Open pull requests. " +
    "Press a number to see only those, press a title to open the pull request, and press Configure to choose what is listed.",
  "/repos":
    "The page. In Azure DevOps it is in the menu on the left, under Repos. There is nothing to set up. " +
    "Press a number to see only those, and press a title to open the pull request.",
};
byId("how").textContent = HOW[location.pathname];
byId("data").textContent = await (await fetch("/source")).text();
document.documentElement.classList.toggle("dark", dark);
document.querySelector(`nav a[href="${location.pathname}"]`)?.classList.add("here");
byId("theme").onclick = () => {
  localStorage.setItem("theme", dark ? "light" : "dark");
  location.reload();
};
if (location.pathname === "/repos") {
  main.className = "ours";
  await open(main, "page");
} else await dashboard();
