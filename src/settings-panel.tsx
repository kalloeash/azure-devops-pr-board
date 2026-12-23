import * as SDK from "azure-devops-extension-sdk";
import { useState } from "react";
import { render } from "react-dom";
import { choicesFrom, repositoriesIn, type Choice, type Choices } from "./choices.ts";
import { connect } from "./connect.ts";
import { CONFIGURATION_CHANGE, SUCCESS, type ConfigurationContext, type WidgetConfiguration } from "./dashboard.ts";
import type { Filter } from "./pulls.ts";
import { readSettings, writeSettings, type Settings } from "./settings.ts";
import "./style.css";

const root = document.getElementById("root");
let settings = readSettings();

function Select({
  label,
  all,
  choices,
  value,
  change,
}: {
  label: string;
  all: string;
  choices: Choice[];
  value?: string;
  change: (value: string[]) => void;
}) {
  return (
    <label>
      {label}
      <select value={value ?? ""} onChange={(e) => change(e.target.value ? [e.target.value] : [])}>
        <option value="">{all}</option>
        {choices.map(({ id, text, project }) => (
          <option key={id} value={id}>
            {project ? `${project.name} / ${text}` : text}
          </option>
        ))}
      </select>
    </label>
  );
}

function Form({ choices, context }: { choices: Choices; context: ConfigurationContext }) {
  const [current, setCurrent] = useState(settings);

  function change(part: Partial<Settings>) {
    settings = { ...current, ...part };
    setCurrent(settings);
    void context.notify(CONFIGURATION_CHANGE, { data: writeSettings(settings) });
  }
  const select = (key: keyof Filter, label: string, all: string, items: Choice[]) => (
    <Select label={label} all={all} choices={items} value={current[key][0]} change={(ids) => change({ [key]: ids })} />
  );

  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Select
        label="Project"
        all="All projects"
        choices={choices.projects}
        value={current.projects[0]}
        change={(projects) => change({ projects, repositories: [] })}
      />
      {select("repositories", "Repository", "All repositories", repositoriesIn(choices, current.projects))}
      {select("authors", "Author", "Everyone", choices.authors)}
      {select("tags", "Tag", "Any tag", choices.tags)}
      <label className="check">
        <input type="checkbox" checked={current.drafts} onChange={(e) => change({ drafts: e.target.checked })} />
        Include drafts
      </label>
    </form>
  );
}

const panel: WidgetConfiguration = {
  async load(widget, context) {
    settings = readSettings(widget.customSettings?.data);
    const api = await connect();
    const [repositories, recent, open] = await Promise.all([
      api.repositories(),
      api.recentPullRequests(),
      api.openPullRequests(),
    ]);
    render(<Form choices={choicesFrom(repositories, [...recent, ...open])} context={context} />, root);
    return SUCCESS;
  },
  onSave: async () => ({ isValid: true, customSettings: writeSettings(settings) }),
};

await SDK.init();
SDK.register("pr-board-widget-settings", panel);
