import { bindings, defineConfig, exports } from 'cf/config'
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  // This account must stay on Workers Free. `pnpm run deploy` refuses to continue if it isn't.
  accountId: '2b4096a513980a2b68cf98ee0063f371',
  worker: {
    name: 'handbook-ai',
    compatibilityDate: '2026-12-17',
    entrypoint,
    // Request logs would keep every visitor's IP address, so only our own error messages are logged.
    observability: { enabled: true, logs: { invocationLogs: false } },
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*'] },
    env: {
      // Neither service runs locally, so development uses the real ones and real quota.
      AI: bindings.ai({ dev: { remote: true } }),
      HANDBOOK: bindings.vectorize({ name: 'handbook', dev: { remote: true } }),
      TURNSTILE_SECRET_KEY: bindings.secret(),
    },
    exports: { QuotaGuard: exports.durableObject({ storage: 'sqlite' }) },
  },
})
