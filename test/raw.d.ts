/** Vite/vitest: Dateiinhalt als String (`import x from './datei?raw'`). */
declare module '*?raw' {
  const content: string;
  export default content;
}

interface ImportMeta {
  /** Vite/vitest: Dateien zur Testzeit einlesen (hier als Rohtext). */
  glob(pattern: string | string[], opts: { query: '?raw'; import: 'default'; eager: true }): Record<string, string>;
}
