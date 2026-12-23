import * as SDK from "azure-devops-extension-sdk";
import { Card } from "azure-devops-ui/Card";
import { DropdownFilterBarItem } from "azure-devops-ui/Dropdown";
import { FilterBar } from "azure-devops-ui/FilterBar";
import { Header, TitleSize } from "azure-devops-ui/Header";
import { ListBoxItemType, type IListBoxItem } from "azure-devops-ui/ListBox";
import { Page } from "azure-devops-ui/Page";
import { Spinner } from "azure-devops-ui/Spinner";
import { DropdownMultiSelection } from "azure-devops-ui/Utilities/DropdownSelection";
import { Filter as FilterStore, FILTER_CHANGE_EVENT } from "azure-devops-ui/Utilities/Filter";
import { useEffect, useMemo, useState } from "react";
import { render } from "react-dom";
import type { Api } from "./api.ts";
import { choicesFrom, repositoriesIn, type Choice, type Choices } from "./choices.ts";
import { connect } from "./connect.ts";
import { LoadError, PullRequests, readRows, Tabs, type Row, type Shown } from "./list.tsx";
import { NO_FILTER, openPullRequests, select, statusOf, type Filter, type PullRequest, type Status } from "./pulls.ts";
import "./style.css";

const MAX = 100;

interface Data {
  prs: PullRequest[];
  choices: Choices;
  status: (pr: PullRequest) => Promise<Status>;
}

async function read(api: Api): Promise<Data> {
  const [prs, repositories, recent] = await Promise.all([
    api.openPullRequests(),
    api.repositories(),
    api.recentPullRequests(),
  ]);
  const checks = new Map<number, Promise<Status>>();
  return {
    prs,
    choices: choicesFrom(repositories, [...recent, ...prs]),
    status(pr) {
      const known = checks.get(pr.pullRequestId) ?? api.evaluations(pr).then((found) => statusOf(pr, found));
      checks.set(pr.pullRequestId, known);
      return known;
    },
  };
}

/** Repositories stand under the name of their project. */
function withHeaders(choices: Choice[]): IListBoxItem[] {
  return choices.flatMap(({ id, text, project }, i) => {
    const header = project && project.id !== choices[i - 1]?.project?.id;
    return [...(header ? [{ id: project.id, text: project.name, type: ListBoxItemType.Header }] : []), { id, text }];
  });
}

function Filters({ choices, store, filter }: { choices: Choices; store: FilterStore; filter: Filter }) {
  const item = (key: keyof Filter, placeholder: string, items: Choice[]) => (
    // The dropdown remembers positions, not ids, so other items need a new dropdown.
    <DropdownFilterBarItem
      key={key + items.map((i) => i.id).join()}
      filterItemKey={key}
      placeholder={placeholder}
      items={withHeaders(items)}
      selection={new DropdownMultiSelection()}
      showFilterBox
      noItemsText="Nothing to choose"
    />
  );
  return (
    <FilterBar filter={store}>
      {item("projects", "Project", choices.projects)}
      {item("repositories", "Repository", repositoriesIn(choices, filter.projects))}
      {item("authors", "Author", choices.authors)}
      {item("tags", "Tag", choices.tags)}
    </FilterBar>
  );
}

function Board({ api }: { api: Api }) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [filter, setFilter] = useState(NO_FILTER);
  const [rows, setRows] = useState<Row[]>();
  const [shown, setShown] = useState<Shown>("all");
  const [store] = useState(() => new FilterStore());
  const found = useMemo(() => select(data?.prs ?? [], filter), [data, filter]);

  function load() {
    setRows(undefined);
    setError(undefined);
    read(api).then(setData, setError);
  }
  useEffect(load, [api]);

  useEffect(() => {
    if (!data) return;
    const changed = () => {
      const chosen = (key: keyof Filter) => store.getFilterItemValue<string[]>(key) ?? [];
      const projects = chosen("projects");
      const possible = repositoriesIn(data.choices, projects).map((r) => r.id);
      const repositories = chosen("repositories").filter((id) => possible.includes(id));
      if (repositories.length < chosen("repositories").length) {
        // This calls changed() again.
        store.setFilterItemState("repositories", { value: repositories });
        return;
      }
      setFilter({ projects, repositories, authors: chosen("authors"), tags: chosen("tags") });
    };
    store.subscribe(changed, FILTER_CHANGE_EVENT);
    return () => store.unsubscribe(changed, FILTER_CHANGE_EVENT);
  }, [data, store]);

  useEffect(() => {
    if (!data) return;
    let current = true;
    void readRows(api, found.slice(0, MAX), data.status).then((read) => current && setRows(read));
    return () => {
      current = false;
    };
  }, [api, data, found]);

  return (
    <Page className="flex-grow">
      <Header
        title={rows ? openPullRequests(found.length) : "Open pull requests"}
        titleSize={TitleSize.Large}
        commandBarItems={[
          { id: "refresh", text: "Refresh", iconProps: { iconName: "Refresh" }, important: true, onActivate: load },
        ]}
      />
      {rows && <Tabs rows={rows} shown={shown} choose={setShown} />}
      <div className="page-content page-content-top rhythm-vertical-16">
        {data && <Filters choices={data.choices} store={store} filter={filter} />}
        {error ? (
          <LoadError error={error} />
        ) : rows ? (
          <Card className="bolt-table-card" contentProps={{ contentPadding: false }}>
            <PullRequests rows={rows} shown={shown} />
          </Card>
        ) : (
          <Spinner label="Loading" />
        )}
        {found.length > MAX && (
          <p className="secondary-text">
            Showing the {MAX} oldest of {found.length}.
          </p>
        )}
      </div>
    </Page>
  );
}

await SDK.init({ loaded: false });
render(<Board api={await connect()} />, document.getElementById("root"));
await SDK.notifyLoadSucceeded();
