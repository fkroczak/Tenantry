import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __CHANNEL__: JSON.stringify('github'), __DEV__: 'false' },
});
