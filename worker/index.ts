import { handleAsk } from './ask.ts'

export { QuotaGuard } from './quota.ts'

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/ask') {
      if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
      return handleAsk(request, env, ctx.exports.QuotaGuard)
    }
    return new Response(null, { status: 404 })
  },
} satisfies ExportedHandler<Env>
