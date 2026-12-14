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

export const COLOR_LABEL: Record<ContainerColor, string> = {
  grey: 'Grau',
  blue: 'Blau',
  red: 'Rot',
  yellow: 'Gelb',
  green: 'Grün',
  pink: 'Pink',
  purple: 'Lila',
  cyan: 'Türkis',
  orange: 'Orange',
};

export interface Container {
  id: string;
  name: string;
  color: ContainerColor;
  createdAt: number;
  /** Im Popup oben unter „Favoriten“ angeheftet. */
  favorite?: boolean;
}

export const START_PAGES = [
  { label: 'Microsoft 365 Admin Center', url: 'https://admin.microsoft.com/' },
  { label: 'Outlook Web', url: 'https://outlook.office.com/mail/' },
  { label: 'Microsoft 365 (Start)', url: 'https://www.office.com/' },
  { label: 'Entra Admin Center', url: 'https://entra.microsoft.com/' },
  { label: 'Azure-Portal', url: 'https://portal.azure.com/' },
] as const;

// ---- Nachrichten -----------------------------------------------------------

export interface PopupState {
  containers: (Container & { tabCount: number })[];
  current: { tabId: number; containerId: string | null; url: string | null } | null;
  externalIdpEnabled: boolean;
  vault: VaultStatus;
}

export interface VaultSettings {
  /** Sperre nach so vielen Minuten ohne Eingabe am Rechner; 0 = nie. */
  idleMinutes: number;
  /** Sperre, sobald Windows gesperrt wird (Win+L, Bildschirmschoner mit Sperre). */
  lockOnScreenLock: boolean;
}

export interface VaultStatus extends VaultSettings {
  enabled: boolean;
  locked: boolean;
  /** Zeitpunkt, ab dem nach Fehlversuchen wieder entsperrt werden darf. */
  retryAt: number | null;
  /** Mit dem Wiederherstellungsschlüssel entsperrt: neues Kennwort festlegen. */
  mustSetPassword: boolean;
  /** Eingerichtete Geräte für Windows Hello / Passkey. */
  devices: { id: string; label: string; createdAt: number }[];
}

export type SecretKind = 'password' | 'recovery' | 'webauthn';

/** Fehlertext, an dem das Popup erkennt, dass eine Sicherung ein Kennwort braucht. */
export const BACKUP_NEEDS_PASSWORD = 'Diese Sicherung ist mit einem Kennwort geschützt.';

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
  | { type: 'backup:export'; includeCookies: boolean; password?: string }
  | { type: 'backup:import'; json: string; password?: string }
  | { type: 'backup:status' }
  | { type: 'vault:status' }
  | { type: 'vault:enable'; password: string; recoveryKey: string }
  | { type: 'vault:unlock'; kind: SecretKind; secret: string }
  | { type: 'vault:lock' }
  | { type: 'vault:changePassword'; kind: SecretKind; current: string; next: string }
  | { type: 'vault:newRecoveryKey'; current: string; recoveryKey: string }
  | { type: 'vault:disable'; current: string }
  | { type: 'vault:reset'; confirm: string }
  | { type: 'vault:settings'; idleMinutes?: number; lockOnScreenLock?: boolean }
  | { type: 'vault:verifyPassword'; password: string }
  | { type: 'vault:webauthnOptions' }
  | { type: 'vault:addDevice'; password: string; credentialId: string; salt: string; prf: string; label: string }
  | { type: 'vault:removeDevice'; credentialId: string };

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
  /** Tenantry ist gesperrt: Seite verdecken. */
  locked?: boolean;
}

/** Background -> Content (Bridge): Sperre anzeigen / aufheben. */
export interface LockPush {
  type: 'bg:lock';
  locked: boolean;
}

/** Background -> Content (Bridge) */
export interface CookiePush {
  type: 'bg:cookies';
  cid: string;
  cookies: CookieTuple[];
}

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
