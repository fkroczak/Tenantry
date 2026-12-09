import type { MsgKey } from './i18n';
import type { CookieTuple } from './payload';

export const TAB_GROUP_COLORS = [
  'grey',
  'blue',
  'red',
  'yellow',
  'green',
  'pink',
  'purple',
  'cyan',
  'orange',
] as const;
export type ContainerColor = (typeof TAB_GROUP_COLORS)[number];

/** Anzeigefarben (entsprechen grob den Chrome-Tab-Group-Farben). */
export const COLOR_HEX: Record<ContainerColor, string> = {
  grey: '#5f6368',
  blue: '#1a73e8',
  red: '#d93025',
  yellow: '#f9ab00',
  green: '#188038',
  pink: '#d01884',
  purple: '#a142f4',
  cyan: '#007b83',
  orange: '#fa903e',
};

/** Übersetzungsschlüssel der Farbnamen (siehe static/_locales). */
export const COLOR_LABEL: Record<ContainerColor, MsgKey> = {
  grey: 'colorGrey',
  blue: 'colorBlue',
  red: 'colorRed',
  yellow: 'colorYellow',
  green: 'colorGreen',
  pink: 'colorPink',
  purple: 'colorPurple',
  cyan: 'colorCyan',
  orange: 'colorOrange',
};

export interface Container {
  id: string;
  name: string;
  color: ContainerColor;
  createdAt: number;
  /** Im Popup oben unter „Favoriten“ angeheftet. */
  favorite?: boolean;
}

export const START_PAGES: readonly { label: MsgKey; url: string }[] = [
  { label: 'startAdmin', url: 'https://admin.microsoft.com/' },
  { label: 'startOutlook', url: 'https://outlook.office.com/mail/' },
  { label: 'startHome', url: 'https://www.office.com/' },
  { label: 'startEntra', url: 'https://entra.microsoft.com/' },
  { label: 'startAzure', url: 'https://portal.azure.com/' },
];

// ---- Nachrichten -----------------------------------------------------------

export interface PopupState {
  containers: (Container & { tabCount: number })[];
  current: { tabId: number; containerId: string | null; url: string | null } | null;
  externalIdpEnabled: boolean;
  /** Regeln konnten zuletzt nicht gesetzt werden (Badge „!“), sonst null. */
  ruleError: string | null;
}

export type PopupRequest =
  | { type: 'popup:state' }
  | { type: 'container:create'; name: string; color: ContainerColor }
  | { type: 'container:update'; id: string; name?: string; color?: ContainerColor; favorite?: boolean }
  | { type: 'container:delete'; id: string }
  | { type: 'container:openTab'; id: string; url: string }
  | { type: 'tab:reopenIn'; tabId: number; id: string }
  | { type: 'maintenance:clearServiceWorkers' }
  | { type: 'diag:status' }
  | { type: 'diag:start' }
  | { type: 'diag:stop' }
  | { type: 'diag:clear' }
  | { type: 'diag:export' }
  | { type: 'update:status' }
  | { type: 'update:check' }
  | { type: 'update:reload' }
  | { type: 'backup:export'; includeCookies: boolean }
  | { type: 'backup:import'; json: string }
  | { type: 'backup:status' };

export interface UpdateInfo {
  current: string;
  latest: string | null;
  available: boolean;
  pageUrl: string;
  zipUrl: string | null;
  notes: string | null;
  checkedAt: number | null;
  error: string | null;
}

export interface BackupResult {
  added: number;
  updated: number;
  cookies: number;
}

export interface DiagStatus {
  recording: boolean;
  since: number | null;
  count: number;
}

export type ContentRequest =
  | { type: 'content:hello' }
  | { type: 'content:setCookie'; cookie: string };

export interface HelloResponse {
  cid: string | null;
  cookies: CookieTuple[];
}

/** Background -> Content (Bridge) */
export interface CookiePush {
  type: 'bg:cookies';
  cid: string;
  cookies: CookieTuple[];
}

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
