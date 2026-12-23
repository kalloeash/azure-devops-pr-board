import { Link } from "azure-devops-ui/Link";
import { Pill, PillSize } from "azure-devops-ui/Pill";
import { Status as StatusIcon, Statuses, StatusSize, type IStatusProps } from "azure-devops-ui/Status";
import { SimpleTableCell, Table, TwoLineTableCell, type ITableColumn } from "azure-devops-ui/Table";
import { Tab, TabBar, TabSize } from "azure-devops-ui/Tabs";
import { ArrayItemProvider } from "azure-devops-ui/Utilities/Provider";
import type { Api } from "./api.ts";
import { GROUPS, isAssignedTo, opened, STATUS, type Group, type PullRequest, type Status } from "./pulls.ts";

export interface Row {
  pr: PullRequest;
  status: Status;
  link: string;
}

export type Shown = Group | "all" | "mine";

const groups = Object.keys(GROUPS) as Group[];
const groupOf = (row: Row) => STATUS[row.status].group;

const ICONS: Record<Status, Pick<IStatusProps, "color" | "onRenderIcon">> = {
  ready: Statuses.Success,
  review: Statuses.Information,
  conflict: Statuses.Failed,
  rejected: Statuses.Failed,
  failed: Statuses.Failed,
  author: Statuses.Waiting,
  comments: Statuses.Warning,
  expired: Statuses.Warning,
  policy: Statuses.Warning,
  notStarted: Statuses.Queued,
  running: Statuses.Running,
  unknown: Statuses.Skipped,
  draft: Statuses.Queued,
};

/** Reads the checks of every pull request, and puts the ones that can be merged first. */
export async function readRows(api: Api, prs: PullRequest[], statusOf: (pr: PullRequest) => Promise<Status>) {
  const rows = await Promise.all(prs.map(async (pr) => ({ pr, status: await statusOf(pr), link: api.linkTo(pr) })));
  return rows.sort((a, b) => groups.indexOf(groupOf(a)) - groups.indexOf(groupOf(b)));
}

const title: ITableColumn<Row> = {
  id: "title",
  name: "Pull request",
  width: -100,
  renderCell: (_, columnIndex, tableColumn, { pr, link }) => (
    <TwoLineTableCell
      key="title"
      columnIndex={columnIndex}
      tableColumn={tableColumn}
      line1={
        <Link className="title text-ellipsis" href={link} target="_blank" rel="noopener" removeUnderline>
          {pr.title}
        </Link>
      }
      line2={
        <div className="flex-row flex-center secondary-text body-s">
          <span className="text-ellipsis">
            {pr.repository.project.name} / {pr.repository.name} · {pr.createdBy.displayName}
          </span>
          {pr.labels?.map(({ name }) => (
            <Pill key={name} className="tag" size={PillSize.compact}>
              {name}
            </Pill>
          ))}
        </div>
      }
    />
  ),
};

const status: ITableColumn<Row> = {
  id: "status",
  name: "Status",
  width: 190,
  renderCell: (_, columnIndex, tableColumn, { status }) => (
    <SimpleTableCell key="status" columnIndex={columnIndex} tableColumn={tableColumn}>
      <StatusIcon {...ICONS[status]} size={StatusSize.m} className="status-icon" />
      <span className="text-ellipsis">{STATUS[status].label}</span>
    </SimpleTableCell>
  ),
};

const since: ITableColumn<Row> = {
  id: "opened",
  name: "Opened",
  width: 120,
  renderCell: (_, columnIndex, tableColumn, { pr }) => (
    <SimpleTableCell key="opened" columnIndex={columnIndex} tableColumn={tableColumn}>
      <span className="secondary-text" title={new Date(pr.creationDate).toLocaleString()}>
        {opened(pr)}
      </span>
    </SimpleTableCell>
  ),
};

const icon: ITableColumn<Row> = {
  id: "icon",
  width: 32,
  renderCell: (_, columnIndex, tableColumn, { status }) => (
    <SimpleTableCell key="icon" columnIndex={columnIndex} tableColumn={tableColumn}>
      <span role="img" aria-label={STATUS[status].label} title={STATUS[status].label}>
        <StatusIcon {...ICONS[status]} size={StatusSize.m} />
      </span>
    </SimpleTableCell>
  ),
};

const WIDE = [title, status, since];
const NARROW = [icon, title];

/** A widget of two columns has no room for tabs, column names and dates. */
export const isNarrow = () => window.innerWidth < 500;

interface Props {
  rows: Row[];
  shown: Shown;
  /** The id of the person looking. Without it there is no tab for them. */
  me?: string;
}

function rowsIn({ rows, shown, me }: Props): Row[] {
  if (shown === "all") return rows;
  if (shown === "mine") return rows.filter((r) => me && isAssignedTo(r.pr, me));
  return rows.filter((r) => groupOf(r) === shown);
}

export function Tabs({ rows, shown, me, choose }: Props & { choose: (shown: Shown) => void }) {
  const tabs = groups
    .map((group) => ({ group, count: rowsIn({ rows, shown: group }).length }))
    .filter(({ group, count }) => count || group === shown);
  return (
    <TabBar selectedTabId={shown} onSelectedTabChanged={(id) => choose(id as Shown)} tabSize={TabSize.Compact}>
      <Tab id="all" name="All" badgeCount={rows.length} />
      {me && <Tab id="mine" name="Assigned to me" badgeCount={rowsIn({ rows, shown: "mine", me }).length} />}
      {tabs.map(({ group, count }) => (
        <Tab key={group} id={group} name={GROUPS[group]} badgeCount={count} />
      ))}
    </TabBar>
  );
}

export function PullRequests(props: Props) {
  const found = rowsIn(props);
  if (!found.length) return <p className="note secondary-text">No pull requests</p>;
  const narrow = isNarrow();
  return (
    <Table
      ariaLabel="Pull requests"
      columns={narrow ? NARROW : WIDE}
      itemProvider={new ArrayItemProvider(found)}
      role="table"
      showHeader={!narrow}
    />
  );
}

export function LoadError({ error }: { error: unknown }) {
  const reason = error instanceof Error ? error.message : String(error);
  return (
    <p className="note" role="alert">
      The pull requests could not be loaded. {reason}.
    </p>
  );
}
