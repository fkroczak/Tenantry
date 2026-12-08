import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __CHANNEL__: JSON.stringify('github'), __DEV__: 'false' },
  // CSS nicht leeren: test/contrast.test.ts liest popup.css per `?raw`.
  test: { css: { include: [/popup\.css/] } },
});
