import type { IconName } from "./components/Icon";
import type { ViewId } from "./state/route";

export interface NavItem {
  view: ViewId;
  label: string;
  icon: IconName;
}

export const NAV: readonly NavItem[] = [
  { view: "quick", label: "Quick stats", icon: "quick" },
  { view: "sessions", label: "Sessions", icon: "sessions" },
  { view: "claims", label: "Hour claims", icon: "claims" },
  { view: "claim", label: "Log my hours", icon: "claim" },
  { view: "mine", label: "My hours", icon: "mine" },
  { view: "projects", label: "Projects", icon: "projects" },
  { view: "students", label: "Students", icon: "students" },
  { view: "teams", label: "Teams", icon: "teams" },
  { view: "map", label: "Map", icon: "map" },
  { view: "cal", label: "Calendar", icon: "cal" },
  { view: "work", label: "Workshop", icon: "work" },
  { view: "summary", label: "Summary", icon: "summary" },
  { view: "accounts", label: "Accounts", icon: "accounts" },
  { view: "account", label: "My account", icon: "account" },
  { view: "docs", label: "Help", icon: "docs" },
];
