import * as SDK from "azure-devops-extension-sdk";
import { CONFIGURATION_CHANGE, SUCCESS, type WidgetConfiguration } from "./dashboard.ts";
import { readSettings, writeSettings, type Settings } from "./settings.ts";
import { followTheme } from "./theme.ts";

const form = document.querySelector("form")!;
const field = <T extends HTMLElement>(name: string) => form.elements.namedItem(name) as T;
const scope = field<HTMLSelectElement>("scope");
const author = field<HTMLInputElement>("author");
const tag = field<HTMLInputElement>("tag");
const drafts = field<HTMLInputElement>("drafts");

const current = () =>
  writeSettings({
    scope: scope.value as Settings["scope"],
    author: author.value.trim(),
    tag: tag.value.trim(),
    drafts: drafts.checked,
  });

const panel: WidgetConfiguration = {
  async load(widget, context) {
    const settings = readSettings(widget.customSettings?.data);
    scope.value = settings.scope;
    author.value = settings.author;
    tag.value = settings.tag;
    drafts.checked = settings.drafts;
    form.onchange = () => context.notify(CONFIGURATION_CHANGE, { data: current() });
    return SUCCESS;
  },
  onSave: async () => ({ isValid: true, customSettings: current() }),
};

form.onsubmit = (event) => event.preventDefault();
followTheme();
await SDK.init();
SDK.register("pr-board-widget-settings", panel);
