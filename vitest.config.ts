import { defineConfig } from 'vitest/config';
export default defineConfig({
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
  test: { include: ['tests/**/*.test.ts'], coverage: { include: ['src/core/**'], thresholds: { 'src/core/engine.ts': { branches: 90 }, 'src/core/board.ts': { branches: 90 } } } },
});
