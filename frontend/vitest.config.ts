import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    // jsdom не предоставляет localStorage для about:blank — нужен http-ориджин
    // (токен авторизации фронт/тесты хранят в localStorage)
    environmentOptions: {
      jsdom: {
        url: 'http://localhost:5173',
      },
    },
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
