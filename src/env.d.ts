/** Build-Konstanten, von esbuild (scripts/build.mjs) bzw. vitest (vitest.config.ts) gesetzt. */
/** Vertriebskanal: "store" = Chrome Web Store, "github" = entpackte Installation mit eigenem Updater. */
declare const __CHANNEL__: 'store' | 'github';
/** true nur im Watch-/Entwicklungsmodus (npm run dev). */
declare const __DEV__: boolean;
