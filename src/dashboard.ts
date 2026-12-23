// The part of the dashboard contract this extension uses. Microsoft's azure-devops-extension-api
// has these types too, but it does not accept version 5 of the SDK.
import type { CustomSettings } from "./settings.ts";

export interface WidgetSettings {
  name: string;
  customSettings: { data: string | null };
}

export interface WidgetStatus {
  statusType: number;
}

export interface Widget {
  preload(settings: WidgetSettings): Promise<WidgetStatus>;
  load(settings: WidgetSettings): Promise<WidgetStatus>;
  reload(settings: WidgetSettings): Promise<WidgetStatus>;
}

export interface ConfigurationContext {
  notify(event: string, args: { data: CustomSettings }): Promise<unknown>;
}

export interface WidgetConfiguration {
  load(settings: WidgetSettings, context: ConfigurationContext): Promise<WidgetStatus>;
  onSave(): Promise<{ isValid: boolean; customSettings: CustomSettings }>;
}

export const SUCCESS: WidgetStatus = { statusType: 0 };
export const CONFIGURATION_CHANGE = "ms.vss-dashboards-web.configurationChange";
