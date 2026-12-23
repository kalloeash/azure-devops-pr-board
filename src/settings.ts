export interface Settings {
  scope: "project" | "all";
  author: string;
  tag: string;
  drafts: boolean;
}

export interface CustomSettings {
  data: string;
  version: { major: number; minor: number; patch: number };
}

const DEFAULTS: Settings = { scope: "all", author: "", tag: "", drafts: false };

/** A new widget has no saved settings: `data` is then null or empty. */
export function readSettings(data?: string | null): Settings {
  return { ...DEFAULTS, ...(JSON.parse(data || "{}") as Partial<Settings>) };
}

export function writeSettings(settings: Settings): CustomSettings {
  return { data: JSON.stringify(settings), version: { major: 1, minor: 0, patch: 0 } };
}
