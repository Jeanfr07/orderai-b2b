import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Variables ficticias: las pruebas unitarias nunca tocan Neon ni Gemini.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://test:test@localhost:5432/orderai_unit',
      GEMINI_API_KEY: 'test-key-not-real',
      CORS_ORIGIN: 'http://localhost:5173',
    },
    restoreMocks: true,
  },
});
