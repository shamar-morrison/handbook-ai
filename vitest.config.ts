import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

// Bindings are declared here instead of read from cloudflare.config.ts, so tests
// run offline, need no login and can never spend Neurons.
export default defineConfig({
  plugins: [
    cloudflareTest({
      main: './worker/index.ts',
      miniflare: {
        compatibilityDate: '2026-12-17',
        bindings: { TURNSTILE_SECRET_KEY: 'test-secret' },
        durableObjects: { QUOTA: { className: 'QuotaGuard', useSQLite: true } },
      },
    }),
  ],
  test: { include: ['test/**/*.test.ts'] },
})
