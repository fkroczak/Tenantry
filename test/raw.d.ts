/** Vite/vitest: Dateiinhalt als String (`import x from './datei?raw'`). */
declare module '*?raw' {
  const content: string;
  export default content;
}
