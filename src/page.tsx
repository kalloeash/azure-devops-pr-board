import * as SDK from "azure-devops-extension-sdk";
import { Card } from "azure-devops-ui/Card";
import { DropdownFilterBarItem } from "azure-devops-ui/Dropdown";
import { FilterBar } from "azure-devops-ui/FilterBar";
import { Header, TitleSize } from "azure-devops-ui/Header";
import { getUnselectableRanges, ListBoxItemType, type IListBoxItem } from "azure-devops-ui/ListBox";
import { Page } from "azure-devops-ui/Page";
import { Spinner } from "azure-devops-ui/Spinner";
import { KeywordFilterBarItem } from "azure-devops-ui/TextFilterBarItem";
import { DropdownMultiSelection } from "azure-devops-ui/Utilities/DropdownSelection";
import { Filter as FilterStore, FILTER_CHANGE_EVENT } from "azure-devops-ui/Utilities/Filter";
import { useEffect, useMemo, useState } from "react";
import { render } from "react-dom";
import type { Api } from "./api.ts";
import { choicesFrom, repositoriesIn, type Choice, type Choices } from "./choices.ts";
import { connect } from "./connect.ts";
import { LoadError, PullRequests, readRows, Tabs, type Row, type Shown } from "./list.tsx";
import {
  matches,
  NO_FILTER,
  openPullRequests,
  select,
  statusOf,
  type Filter,
  type PullRequest,
  type Status,
} from "./pulls.ts";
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

/** The chosen ones first, then a line and the rest. */
function chosenFirst(choices: Choice[], chosen: string[]): IListBoxItem[] {
  const top = choices.filter(({ id }) => chosen.includes(id)).map(({ id, text }) => ({ id, text }));
  const rest = withHeaders(choices.filter(({ id }) => !chosen.includes(id)));
  return top.length && rest.length
    ? [...top, { id: "line", type: ListBoxItemType.Divider }, ...rest]
    : [...top, ...rest];
}

function Filters({ choices, store, filter }: { choices: Choices; store: FilterStore; filter: Filter }) {
  const [lists] = useState(() => new Map<string, { items: IListBoxItem[]; selection: DropdownMultiSelection }>());
  const item = (name: keyof Filter, placeholder: string, all: Choice[]) => {
    // The dropdown remembers positions, not ids, so other choices need a new dropdown.
    const key = name + all.map((c) => c.id).join();
    const list = lists.get(key) ?? {
      items: chosenFirst(all, filter[name]),
      selection: new DropdownMultiSelection(),
    };
    lists.set(key, list);
    // Only when it opens: in an open list the item would jump away from under the mouse.
    // In the same array, because the dropdown drops the choice when it gets other items.
    const sort = () => {
      const { items, selection } = list;
      const chosen = all.filter(({ id }) => filter[name].includes(id)).length;
      items.splice(0, items.length, ...chosenFirst(all, filter[name]));
      selection.unselectableRanges = getUnselectableRanges(items);
      selection.value = chosen ? [{ beginIndex: 0, endIndex: chosen - 1 }] : [];
    };
    return (
      <DropdownFilterBarItem
        key={key}
        filterItemKey={name}
        placeholder={placeholder}
        items={list.items}
        selection={list.selection}
        onExpand={sort}
        showFilterBox
        noItemsText="Nothing to choose"
      />
    );
  };
  return (
    <FilterBar filter={store}>
      <KeywordFilterBarItem filterItemKey="search" placeholder="Search title, repository, author or tag" />
      {item("projects", "Project", choices.projects)}
      {item("repositories", "Repository", repositoriesIn(choices, filter.projects))}
      {item("authors", "Author", choices.authors)}
      {item("tags", "Tag", choices.tags)}
    </FilterBar>
  );
}

function Board({ api, me }: { api: Api; me: string }) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [filter, setFilter] = useState(NO_FILTER);
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Row[]>();
  const [shown, setShown] = useState<Shown>("all");
  const [store] = useState(() => new FilterStore());
  const found = useMemo(
    () => select(data?.prs ?? [], filter).filter((pr) => matches(pr, search)),
    [data, filter, search],
  );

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
      setSearch(store.getFilterItemValue<string>("search") ?? "");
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
      {rows && <Tabs rows={rows} shown={shown} me={me} choose={setShown} />}
      <div className="page-content page-content-top rhythm-vertical-16">
        {data && <Filters choices={data.choices} store={store} filter={filter} />}
        {error ? (
          <LoadError error={error} />
        ) : rows ? (
          <Card className="bolt-table-card" contentProps={{ contentPadding: false }}>
            <PullRequests rows={rows} shown={shown} me={me} />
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
render(<Board api={await connect()} me={SDK.getUser().id} />, document.getElementById("root"));
await SDK.notifyLoadSucceeded();
