/**
 * Tenantry-Popup (Entwurf „Graphite“): Suche, Filter, Favoriten, A–Z-Liste
 * mit aufklappender Trefferzeile; Unteransichten für Update, Sicherung,
 * Diagnose und Mehr. Farbschema automatisch oder per Knopf.
 */
import {
  COLOR_LABEL,
  START_PAGES,
  TAB_GROUP_COLORS,
  type BackupResult,
  type Container,
  type ContainerColor,
  type DiagStatus,
  type PopupRequest,
  type PopupState,
  type Result,
  type UpdateInfo,
} from '../shared/types';
import { tu, type UpdateKey } from '../shared/updateText';
import { LANG_KEY, collator, getLang, loadLang, t, tn, type LangPref, type MsgKey } from '../shared/i18n';

type Item = Container & { tabCount: number };
type Filter = 'all' | 'open' | 'fav';
type Theme = 'auto' | 'light' | 'dark';
type View = 'main' | 'update' | 'backup' | 'more' | 'help';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const EXTERNAL_IDP_ORIGINS = ['https://*/*'];
const START_KEY = 'popup.startPage';
const THEME_KEY = 'tenantry.theme';

/** Website (GitHub Pages unter eigener Domain) und Problemberichte. */
const SITE_URL = 'https://tenantry.kroczak.de/';
const PRIVACY_URL = 'https://tenantry.kroczak.de/privacy/';
const ISSUES_URL = 'https://github.com/fkroczak/Tenantry/issues';
/** Wie lange „Löschen?“ auf die Bestätigung wartet. */
const CONFIRM_MS = 4000;

/** Schnellzugriffe in der aufgeklappten Zeile (zusätzlich zu „+ Tab“). */
const QUICK_APPS = [
  { label: 'Admin', url: 'https://admin.microsoft.com/' },
  { label: 'Outlook', url: 'https://outlook.office.com/mail/' },
  { label: 'Entra', url: 'https://entra.microsoft.com/' },
] as const;

const ICONS = {
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>',
  light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
};

const ui = {
  state: null as PopupState | null,
  query: '',
  filter: 'all' as Filter,
  /** Aufgeklappte Zeile: "<abschnitt>:<containerId>" */
  openKey: null as string | null,
  editing: null as string | null,
  confirmDelete: null as string | null,
  newColor: 'green' as ContainerColor,
  view: 'main' as View,
  lastBackup: undefined as number | null | undefined,
  diagRecording: false,
};

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------

async function call<T>(msg: PopupRequest): Promise<T> {
  const res = (await chrome.runtime.sendMessage(msg)) as Result<T> | undefined;
  if (!res) throw new Error(t('errNoResponse'));
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

function showError(e: unknown): void {
  const el = $('error');
  el.textContent = e ? (e instanceof Error ? e.message : String(e)) : '';
  el.hidden = !e;
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> & { style?: string } = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  const { style, ...rest } = props;
  Object.assign(el, rest);
  if (style) el.setAttribute('style', style);
  el.append(...children);
  return el;
}

function icon(svg: string): HTMLSpanElement {
  const s = h('span', { style: 'display:contents' });
  s.innerHTML = svg; // nur feste Konstanten aus ICONS
  return s;
}

function dot(color: ContainerColor): HTMLSpanElement {
  return h('span', { className: 'dot', style: `background:var(--group-${color})` });
}

function saveFile(content: string, name: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

/** Name mit hervorgehobenem Suchtreffer. */
function highlighted(name: string, q: string): (Node | string)[] {
  if (!q) return [name];
  const i = name.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return [name];
  return [name.slice(0, i), h('mark', {}, name.slice(i, i + q.length)), name.slice(i + q.length)];
}

function startUrl(): string {
  return ($('startPage') as HTMLSelectElement).value || (START_PAGES[0]?.url ?? 'https://admin.microsoft.com/');
}

// ---------------------------------------------------------------------------
// Farbschema
// ---------------------------------------------------------------------------

function getTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' ? t : 'auto';
  } catch {
    return 'auto';
  }
}

function setTheme(theme: Theme): void {
  try {
    if (theme === 'auto') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* nur für diese Sitzung */
  }
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  renderTheme();
}

function renderTheme(): void {
  const theme = getTheme();
  const label = t(({ auto: 'themeLabelAuto', light: 'themeLabelLight', dark: 'themeLabelDark' } as const)[theme]);
  const btn = $('themeBtn');
  btn.replaceChildren(icon(ICONS[theme]));
  btn.title = t('themeBtnTitle', label);
  btn.setAttribute('aria-label', label);
  ($('themeSelect') as HTMLSelectElement).value = theme;
}

// ---------------------------------------------------------------------------
// Ansichten
// ---------------------------------------------------------------------------

function showView(v: View): void {
  ui.view = v;
  const map: Record<View, string> = { main: 'viewMain', update: 'viewUpdate', backup: 'viewBackup', more: 'viewMore', help: 'viewHelp' };
  for (const [k, id] of Object.entries(map)) {
    const el = document.getElementById(id); // viewUpdate fehlt im Store-Kanal
    if (el) el.hidden = k !== v;
  }
  const nav: Partial<Record<View, string>> = { backup: 'navBackup', more: 'navMore', help: 'navHelp' };
  for (const [k, id] of Object.entries(nav)) {
    if (k === v) $(id).setAttribute('aria-current', 'page');
    else $(id).removeAttribute('aria-current');
  }
  showError(null);
  if (v === 'main') $('search').focus();
  if (v === 'help') pollDiag();
}

// ---------------------------------------------------------------------------
// Container-Liste
// ---------------------------------------------------------------------------

async function refresh(): Promise<void> {
  try {
    ui.state = await call<PopupState>({ type: 'popup:state' });
    render();
  } catch (e) {
    showError(e);
  }
}

function sorted(list: Item[]): Item[] {
  return [...list].sort((a, b) => collator().compare(a.name, b.name));
}

interface Row {
  key: string;
  c: Item;
  letter: string;
}

/** Abschnitte und Zeilen gemäß Suche und Filter. */
function computeRows(): { sections: { title: string; rows: Row[] }[]; hits: number } {
  const all = sorted(ui.state?.containers ?? []);
  const q = ui.query.trim().toLowerCase();
  let base = all;
  if (ui.filter === 'open') base = base.filter((c) => c.tabCount > 0);
  if (ui.filter === 'fav') base = base.filter((c) => c.favorite);
  if (q) {
    // Rang: Namensanfang < Wortanfang < irgendwo; innerhalb gleich alphabetisch.
    const rank = (name: string) => {
      const n = name.toLowerCase();
      if (n.startsWith(q)) return 0;
      if (n.split(/[\s\-_.&/]+/).some((w) => w.startsWith(q))) return 1;
      return n.includes(q) ? 2 : 3;
    };
    base = base.filter((c) => rank(c.name) < 3).sort((a, b) => rank(a.name) - rank(b.name) || collator().compare(a.name, b.name));
    return { sections: [{ title: '', rows: base.map((c) => ({ key: `r:${c.id}`, c, letter: '' })) }], hits: base.length };
  }

  const withLetters = (prefix: string, list: Item[]): Row[] => {
    let last = '';
    return list.map((c) => {
      const l = c.name.charAt(0).toLocaleUpperCase(getLang());
      const letter = l !== last ? l : '';
      last = l;
      return { key: `${prefix}:${c.id}`, c, letter };
    });
  };

  if (q || ui.filter !== 'all') {
    return { sections: [{ title: '', rows: withLetters('r', base) }], hits: base.length };
  }
  const favs = base.filter((c) => c.favorite);
  const sections = [];
  if (favs.length) sections.push({ title: t('favoritesSection'), rows: favs.map((c) => ({ key: `f:${c.id}`, c, letter: '' })) });
  sections.push({ title: favs.length ? t('allSection') : '', rows: withLetters('a', base) });
  return { sections, hits: base.length };
}

function navigableKeys(): string[] {
  return computeRows().sections.flatMap((s) => s.rows.map((r) => r.key));
}

function render(): void {
  const s = ui.state;
  if (!s) return;

  // Kopf: aktueller Container
  const chip = $('currentChip');
  const cur = s.current?.containerId ? s.containers.find((c) => c.id === s.current!.containerId) : undefined;
  chip.hidden = false;
  chip.replaceChildren(...(cur ? [dot(cur.color), cur.name] : [t('noContainer')]));
  chip.title = cur ? t('chipTitleIn', cur.name) : t('chipTitleNone');

  // Suche
  const n = s.containers.length;
  ($('search') as HTMLInputElement).placeholder = n ? tn('searchPlaceholder', n) : t('searchPlaceholderEmpty');
  // Leerer Zustand: Filter und Tastaturhinweise haben noch keine Funktion.
  $('filters').hidden = !n;
  $('keys').hidden = !n;
  $('ruleError').hidden = !s.ruleError;
  renderBackupDot();
  $('clearSearch').hidden = !ui.query;

  // Filter
  const counts = {
    all: s.containers.length,
    open: s.containers.filter((c) => c.tabCount > 0).length,
    fav: s.containers.filter((c) => c.favorite).length,
  };
  const labels: Record<Filter, string> = { all: t('filterAll', counts.all), open: t('filterOpen', counts.open), fav: t('filterFav', counts.fav) };
  $('filters').replaceChildren(
    ...(['all', 'open', 'fav'] as Filter[]).map((f) => {
      const b = h('button', { type: 'button' }, labels[f]);
      b.setAttribute('aria-pressed', String(ui.filter === f));
      b.addEventListener('click', () => {
        ui.filter = f;
        ui.openKey = null;
        render();
      });
      return b;
    }),
  );

  // Liste
  const { sections, hits } = computeRows();
  const hitCount = $('hitCount');
  hitCount.hidden = !ui.query;
  hitCount.textContent = tn('hits', hits);

  const keys = sections.flatMap((x) => x.rows.map((r) => r.key));
  if (ui.openKey && !keys.includes(ui.openKey)) ui.openKey = null;
  if (ui.query && !ui.openKey && keys.length) ui.openKey = keys[0] ?? null;

  const list = $('list');
  const nodes: Node[] = [];
  for (const sec of sections) {
    if (sec.title) nodes.push(h('div', { className: 'section' }, sec.title));
    for (const r of sec.rows) nodes.push(row(r, s));
  }
  const q = ui.query.trim();
  if (q && !s.containers.some((c) => c.name.toLowerCase() === q.toLowerCase())) {
    const b = h('button', { type: 'button', className: 'create-hit' }, icon(ICONS.plus), t('createHit', q));
    b.addEventListener('click', () => openCreate(q));
    nodes.push(b);
  }
  if (!nodes.length && !s.containers.length) {
    // Erster Start: noch keine Container.
    const b = h('button', { type: 'button', className: 'primary' }, icon(ICONS.plus), t('emptyCreate'));
    b.addEventListener('click', () => openCreate(''));
    nodes.push(
      h(
        'div',
        { className: 'empty' },
        h('strong', {}, t('emptyTitle')),
        h('p', {}, t('emptyText')),
        b,
        h('p', { className: 'small hint' }, t('emptyHint')),
      ),
    );
  } else if (!nodes.length) {
    nodes.push(
      h('div', { className: 'empty' }, ui.filter === 'fav' ? t('emptyFav') : t('emptyOpen')),
    );
  }
  // Fokus über das Neuzeichnen hinweg erhalten (Tastatur/Screenreader).
  const active = document.activeElement as HTMLElement | null;
  const focusKey = active?.closest<HTMLElement>('[data-key]')?.dataset.key;
  const focusPart = active?.classList.contains('star') ? '.star' : '.line';
  list.replaceChildren(...nodes);
  if (focusKey && list.contains(active) === false) {
    list.querySelector<HTMLElement>(`[data-key="${CSS.escape(focusKey)}"] ${focusPart}`)?.focus();
  }
  list.querySelector('.item.open')?.scrollIntoView({ block: 'nearest' });
}

function row(r: Row, s: PopupState): HTMLDivElement {
  const c = r.c;
  const open = ui.openKey === r.key;
  const isCurrent = s.current?.containerId === c.id;

  const star = h('button', { type: 'button', className: 'star' + (c.favorite ? ' on' : ''), title: c.favorite ? t('favRemove') : t('favAdd') }, icon(ICONS.star));
  star.setAttribute('aria-label', t('favAria', c.name));
  star.setAttribute('aria-pressed', String(!!c.favorite));
  star.addEventListener('click', async (e) => {
    e.stopPropagation();
    try {
      await call({ type: 'container:update', id: c.id, favorite: !c.favorite });
      await refresh();
    } catch (err) {
      showError(err);
    }
  });

  // Zeilenkopf als echter Button (fokussierbar, Enter/Leertaste), Stern daneben.
  const line = h(
    'button',
    { type: 'button', className: 'line' },
    h('span', { className: 'letter' }, r.letter),
    dot(c.color),
    h('span', { className: 'name', title: c.name }, ...highlighted(c.name, ui.query.trim())),
    h('span', { className: 'count', title: tn('tabsOpen', c.tabCount) }, c.tabCount ? String(c.tabCount) : ''),
  );
  line.setAttribute('aria-expanded', String(open));
  line.setAttribute(
    'aria-label',
    `${c.name}${isCurrent ? `, ${t('rowCurrent')}` : ''}${c.tabCount ? `, ${tn('tabsOpen', c.tabCount)}` : ''}`,
  );
  line.addEventListener('click', () => {
    ui.openKey = open ? null : r.key;
    ui.editing = null;
    ui.confirmDelete = null;
    render();
  });

  const el = h('div', { className: 'item' + (open ? ' open' : '') + (isCurrent ? ' current' : '') }, h('div', { className: 'head' }, line, star));
  el.dataset.key = r.key;
  if (open) el.append(ui.editing === c.id ? editForm(c) : actions(c, s));
  return el;
}

async function openTab(cid: string, url: string): Promise<void> {
  try {
    await call({ type: 'container:openTab', id: cid, url });
    window.close();
  } catch (e) {
    showError(e);
  }
}

function actions(c: Item, s: PopupState): HTMLDivElement {
  const plus = h('button', { type: 'button', className: 'primary', title: t('plusTabTitle', t(START_PAGES.find((p) => p.url === startUrl())?.label ?? 'startAdmin')) }, t('plusTab'));
  plus.addEventListener('click', () => void openTab(c.id, startUrl()));
  const apps = h('div', { className: 'apps' }, plus);
  for (const a of QUICK_APPS) {
    const b = h('button', { type: 'button', title: t('quickOpenTitle', a.label, c.name) }, a.label);
    b.addEventListener('click', () => void openTab(c.id, a.url));
    apps.append(b);
  }

  const tools = h('div', { className: 'tools' });
  const cur = s.current;
  if (cur && /^https?:/.test(cur.url ?? '') && cur.containerId !== c.id) {
    const move = h('button', { type: 'button', title: t('reopenHereTitle') }, t('reopenHere'));
    move.addEventListener('click', async () => {
      try {
        await call({ type: 'tab:reopenIn', tabId: cur.tabId, id: c.id });
        window.close();
      } catch (e) {
        showError(e);
      }
    });
    tools.append(move);
  }
  const edit = h('button', { type: 'button' }, t('renameColor'));
  edit.addEventListener('click', () => {
    ui.editing = c.id;
    render();
  });
  const confirm = ui.confirmDelete === c.id;
  const del = h('button', { type: 'button', className: 'del' + (confirm ? ' confirm' : '') }, confirm ? t('deleteConfirm') : t('delete'));
  del.addEventListener('click', async () => {
    if (!confirm) {
      ui.confirmDelete = c.id;
      render();
      $('list').querySelector<HTMLElement>('.del')?.focus();
      // Ohne zweiten Klick nach kurzer Zeit wieder zurücksetzen.
      setTimeout(() => {
        if (ui.confirmDelete !== c.id) return;
        ui.confirmDelete = null;
        render();
      }, CONFIRM_MS);
      return;
    }
    try {
      await call({ type: 'container:delete', id: c.id });
      ui.confirmDelete = null;
      ui.openKey = null;
      await refresh();
    } catch (e) {
      showError(e);
    }
  });
  tools.append(edit, del);
  return h('div', { className: 'actions' }, apps, tools);
}

function swatches(selected: ContainerColor, onPick: (c: ContainerColor) => void): HTMLDivElement {
  const wrap = h('div', { className: 'swatches' });
  wrap.setAttribute('role', 'radiogroup');
  wrap.setAttribute('aria-label', t('color'));
  const pick = (b: HTMLButtonElement, col: ContainerColor) => {
    onPick(col);
    wrap.querySelectorAll<HTMLButtonElement>('.swatch').forEach((x) => {
      x.setAttribute('aria-checked', String(x === b));
      x.tabIndex = x === b ? 0 : -1; // ein Tab-Stopp für die ganze Gruppe
    });
  };
  for (const col of TAB_GROUP_COLORS) {
    const b = h('button', { type: 'button', className: 'swatch', title: t(COLOR_LABEL[col]), style: `background:var(--group-${col})` });
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(col === selected));
    b.setAttribute('aria-label', t(COLOR_LABEL[col]));
    b.tabIndex = col === selected ? 0 : -1;
    b.addEventListener('click', () => pick(b, col));
    wrap.append(b);
  }
  // Pfeiltasten wechseln die Farbe (Radiogruppe nach ARIA-Muster).
  wrap.addEventListener('keydown', (e) => {
    const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!delta) return;
    e.preventDefault();
    e.stopPropagation();
    const all = [...wrap.querySelectorAll<HTMLButtonElement>('.swatch')];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = (i + delta + all.length) % all.length;
    const b = all[next]!;
    pick(b, TAB_GROUP_COLORS[next]!);
    b.focus();
  });
  return wrap;
}

function editForm(c: Item): HTMLFormElement {
  let color = c.color;
  const name = h('input', { type: 'text', value: c.name, maxLength: 40, required: true });
  name.setAttribute('aria-label', t('name'));
  const cancel = h('button', { type: 'button', className: 'ghost' }, t('cancel'));
  cancel.addEventListener('click', () => {
    ui.editing = null;
    render();
  });
  const form = h(
    'form',
    { className: 'actions edit' },
    name,
    swatches(color, (x) => (color = x)),
    h('div', { className: 'row end' }, cancel, h('button', { type: 'submit', className: 'primary' }, t('save'))),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await call({ type: 'container:update', id: c.id, name: name.value, color });
      ui.editing = null;
      showError(null);
      await refresh();
    } catch (err) {
      showError(err);
    }
  });
  queueMicrotask(() => name.select());
  return form;
}

// ---------------------------------------------------------------------------
// Neuer Container
// ---------------------------------------------------------------------------

function openCreate(prefill = ''): void {
  const form = $('createForm');
  form.hidden = false;
  const input = $('newName') as HTMLInputElement;
  input.value = prefill;
  // Noch nicht verwendete Farbe vorschlagen.
  const used = new Set(ui.state?.containers.map((c) => c.color));
  ui.newColor = TAB_GROUP_COLORS.find((c) => !used.has(c)) ?? 'blue';
  $('newColor').replaceWith(Object.assign(swatches(ui.newColor, (c) => (ui.newColor = c)), { id: 'newColor' }));
  input.focus();
}

function closeCreate(): void {
  $('createForm').hidden = true;
}

// ---------------------------------------------------------------------------
// Tastatur
// ---------------------------------------------------------------------------

function onKey(e: KeyboardEvent): void {
  if (ui.view !== 'main') {
    if (e.key === 'Escape') {
      e.preventDefault();
      showView('main');
    }
    return;
  }
  const target = e.target as HTMLElement;
  const inSearch = target.id === 'search';
  const inOtherField = !inSearch && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName);

  if (e.key === 'Escape') {
    e.preventDefault();
    if (!$('createForm').hidden) closeCreate();
    else if (ui.editing) ui.editing = null;
    else if (ui.query) {
      ui.query = '';
      ($('search') as HTMLInputElement).value = '';
      ui.openKey = null;
    } else if (ui.openKey) ui.openKey = null;
    else window.close();
    render();
    $('search').focus();
    return;
  }
  if (inOtherField) return;
  if (e.key === '/' && !inSearch) {
    e.preventDefault();
    $('search').focus();
    return;
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const keys = navigableKeys();
    if (!keys.length) return;
    const i = ui.openKey ? keys.indexOf(ui.openKey) : -1;
    const next = e.key === 'ArrowDown' ? Math.min(keys.length - 1, i + 1) : Math.max(0, i === -1 ? 0 : i - 1);
    ui.openKey = keys[next] ?? null;
    ui.editing = null;
    ui.confirmDelete = null;
    render();
    // Kam die Taste aus einer Zeile, folgt der Fokus der neuen Zeile.
    if (target.closest('#list') && ui.openKey) $('list').querySelector<HTMLElement>(`[data-key="${CSS.escape(ui.openKey)}"] .line`)?.focus();
    return;
  }
  if (e.key === 'Enter' && (inSearch || target === document.body)) {
    e.preventDefault();
    const cid = ui.openKey?.split(':')[1];
    if (cid) void openTab(cid, startUrl());
    else if (ui.query.trim()) openCreate(ui.query.trim());
  }
}

// ---------------------------------------------------------------------------
// Update, Sicherung, Diagnose, Mehr
// ---------------------------------------------------------------------------

function renderUpdate(u: UpdateInfo): void {
  const chip = $('updateChip');
  chip.hidden = !u.available;
  chip.textContent = `${u.latest} ↑`;
  chip.title = tu('updateChipTitle', u.latest ?? '');
  $('updateTitle').textContent = tu('updateTitle', u.current, u.latest ?? '');
  ($('updatePage') as HTMLAnchorElement).href = u.pageUrl;
  const zip = $('updateZip') as HTMLAnchorElement;
  zip.hidden = !u.zipUrl;
  if (u.zipUrl) zip.href = u.zipUrl;
  const when = u.checkedAt ? new Date(u.checkedAt).toLocaleString(getLang()) : tu('never');
  $('updateInfo').textContent = u.error
    ? tu('updateFailed', u.error)
    : u.available
      ? tu('updateAvailable', u.latest ?? '')
      : tu('updateCurrent', when);
}

/** Erinnerung nur, wenn es etwas zu sichern gibt und noch keine Sicherung existiert. */
function renderBackupDot(): void {
  $('backupDot').hidden = ui.lastBackup !== null || !ui.state?.containers.length;
}

function renderBackup(last: number | null): void {
  ui.lastBackup = last;
  renderBackupDot();
  $('backupInfo').textContent = last ? t('backupLast', new Date(last).toLocaleString(getLang())) : t('backupNone');
}

function renderDiag(s: DiagStatus): void {
  ui.diagRecording = s.recording;
  const toggle = $('diagToggle');
  toggle.textContent = s.recording ? t('diagStop') : t('diagStart');
  toggle.className = s.recording ? 'danger' : 'primary';
  $('diagDot').hidden = !s.recording;
  const since = s.since ? new Date(s.since).toLocaleTimeString(getLang()) : null;
  $('diagInfo').textContent = tn('diagEntries', s.count) + (s.recording && since ? ` · ${t('diagRunning', since)}` : '');
  ($('diagExport') as HTMLButtonElement).disabled = !s.count;
}

function pollDiag(): void {
  void call<DiagStatus>({ type: 'diag:status' }).then(renderDiag, () => undefined);
}

function bind(id: string, fn: () => Promise<unknown> | void): void {
  $(id).addEventListener('click', async () => {
    try {
      showError(null);
      await fn();
    } catch (e) {
      showError(e);
    }
  });
}

/** Statische Texte aus popup.html (data-i18n*) in der gewählten Sprache setzen. */
function applyStaticTexts(): void {
  document.documentElement.lang = getLang();
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = t(el.dataset.i18n as MsgKey);
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria as MsgKey));
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle as MsgKey);
  for (const el of document.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder as MsgKey);
}

async function init(): Promise<void> {
  const langPref = await loadLang();
  applyStaticTexts();
  const langSel = $('langSelect') as HTMLSelectElement;
  langSel.value = langPref;
  langSel.addEventListener('change', async () => {
    await chrome.storage.local.set({ [LANG_KEY]: langSel.value as LangPref });
    location.reload();
  });
  $('version').textContent = 'v' + chrome.runtime.getManifest().version;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.back')) {
    b.replaceChildren(icon(ICONS.back));
    b.addEventListener('click', () => showView('main'));
  }
  renderTheme();
  $('themeBtn').addEventListener('click', () => {
    const order: Theme[] = ['auto', 'light', 'dark'];
    setTheme(order[(order.indexOf(getTheme()) + 1) % order.length] ?? 'auto');
  });
  $('themeSelect').addEventListener('change', (e) => setTheme((e.target as HTMLSelectElement).value as Theme));

  // Startseite
  const sel = $('startPage') as HTMLSelectElement;
  for (const p of START_PAGES) sel.append(h('option', { value: p.url }, t(p.label)));
  const stored = (await chrome.storage.local.get(START_KEY))[START_KEY];
  if (typeof stored === 'string' && START_PAGES.some((p) => p.url === stored)) sel.value = stored;
  sel.addEventListener('change', () => void chrome.storage.local.set({ [START_KEY]: sel.value }));

  // Suche
  const search = $('search') as HTMLInputElement;
  search.addEventListener('input', () => {
    ui.query = search.value;
    ui.openKey = null;
    render();
  });
  bind('clearSearch', () => {
    search.value = '';
    ui.query = '';
    ui.openKey = null;
    render();
    search.focus();
  });
  document.addEventListener('keydown', onKey);

  // Neuer Container
  $('addBtn').addEventListener('click', () => ($('createForm').hidden ? openCreate(ui.query.trim()) : closeCreate()));
  $('createCancel').addEventListener('click', closeCreate);
  $('createForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const c = await call<Container>({ type: 'container:create', name: ($('newName') as HTMLInputElement).value, color: ui.newColor });
      closeCreate();
      search.value = '';
      ui.query = '';
      ui.filter = 'all';
      ui.openKey = `a:${c.id}`;
      showError(null);
      await refresh();
    } catch (err) {
      showError(err);
    }
  });

  // Navigation
  const nav = (v: View) => () => showView(ui.view === v ? 'main' : v);
  $('navBackup').addEventListener('click', nav('backup'));
  $('navMore').addEventListener('click', nav('more'));
  $('navHelp').addEventListener('click', nav('help'));
  ($('linkHelp') as HTMLAnchorElement).href = SITE_URL;
  ($('linkPrivacy') as HTMLAnchorElement).href = PRIVACY_URL;
  ($('linkIssues') as HTMLAnchorElement).href = ISSUES_URL;

  // Update (nur GitHub-Kanal; im Store aktualisiert Chrome selbst)
  if (__CHANNEL__ === 'github') {
    for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-update]')) el.textContent = tu(el.dataset.i18nUpdate as UpdateKey);
    $('updateChip').addEventListener('click', () => showView('update'));
    bind('updateCheck', async () => {
      $('updateInfo').textContent = tu('updateChecking');
      renderUpdate(await call<UpdateInfo>({ type: 'update:check' }));
    });
    bind('updateReload', async () => {
      await call({ type: 'update:reload' });
      window.close();
    });
  }

  // Sicherung
  bind('backupExport', async () => {
    const withCookies = ($('backupCookies') as HTMLInputElement).checked;
    const json = await call<string>({ type: 'backup:export', includeCookies: withCookies });
    saveFile(json, `${t('backupFileName')}-${withCookies ? `${t('backupFileWithLogins')}-` : ''}${stamp()}.json`);
    renderBackup(await call<number | null>({ type: 'backup:status' }));
  });
  const file = $('backupFile') as HTMLInputElement;
  $('backupImport').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      const r = await call<BackupResult>({ type: 'backup:import', json: await f.text() });
      $('backupInfo').textContent =
        t('backupRestored', r.added, r.updated) + (r.cookies ? t('backupRestoredCookies', r.cookies) : '') + '.';
      showError(null);
      await refresh();
    } catch (e) {
      showError(e);
    }
  });

  // Diagnose
  bind('diagToggle', async () => {
    const cur = await call<DiagStatus>({ type: 'diag:status' });
    renderDiag(await call<DiagStatus>({ type: cur.recording ? 'diag:stop' : 'diag:start' }));
  });
  bind('diagClear', async () => renderDiag(await call<DiagStatus>({ type: 'diag:clear' })));
  bind('diagExport', async () => saveFile(await call<string>({ type: 'diag:export' }), `${t('diagFileName')}-${stamp()}.json`));

  // Mehr
  $('externalIdp').addEventListener('change', async (e) => {
    const box = e.target as HTMLInputElement;
    try {
      if (box.checked) box.checked = await chrome.permissions.request({ origins: EXTERNAL_IDP_ORIGINS });
      else await chrome.permissions.remove({ origins: EXTERNAL_IDP_ORIGINS });
    } catch (err) {
      showError(err);
    }
  });
  bind('clearSw', async () => {
    await call({ type: 'maintenance:clearServiceWorkers' });
    $('clearSw').textContent = t('clearSwDone');
  });

  await refresh();
  ($('externalIdp') as HTMLInputElement).checked = !!ui.state?.externalIdpEnabled;
  search.focus();

  // Status im Hintergrund nachladen
  if (__CHANNEL__ === 'github') void call<UpdateInfo>({ type: 'update:status' }).then(renderUpdate, () => undefined);
  void call<number | null>({ type: 'backup:status' }).then(renderBackup, () => undefined);
  pollDiag();
  // Nur abfragen, solange die Hilfe offen ist oder eine Aufzeichnung läuft.
  setInterval(() => {
    if (ui.view === 'help' || ui.diagRecording) pollDiag();
  }, 1500);
}

void init();
