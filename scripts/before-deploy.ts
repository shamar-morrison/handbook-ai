// Stops a deploy unless every account-level subscription is known to be safe.
// Anything unrecognised counts as unsafe, so a new paid plan can't slip through.
import { LIVE_SITE_KEY } from '../shared/turnstile-key.ts'
import { cf } from './cf.ts'

interface Subscription {
  rate_plan?: { id?: string; public_name?: string; scope?: string }
}

// r2_paid is pay-as-you-go storage. This app has no R2 binding, so it can't add to that bill.
const SAFE_PLANS = new Set(['r2_paid', 'teams_free'])

if (!LIVE_SITE_KEY) {
  console.error('Deploy stopped. Add the live Turnstile site key to shared/turnstile-key.ts first.')
  process.exit(1)
}

try {
  const subscriptions = await cf<Subscription[]>('accounts', 'subscriptions', 'get')
  if (!Array.isArray(subscriptions)) throw new Error('Unexpected reply from Cloudflare')

  const unsafe = subscriptions
    .map((subscription) => subscription.rate_plan)
    .filter((plan) => plan?.scope !== 'zone' && !SAFE_PLANS.has(plan?.id ?? ''))
  if (unsafe.length > 0) {
    const names = unsafe.map((plan) => plan?.public_name ?? plan?.id ?? 'unknown plan').join(', ')
    console.error(`Deploy stopped. This account has: ${names}.\nAsk the Handbook must only run on a Workers Free account.`)
    process.exit(1)
  }
  console.log('Plan check passed: no Workers Paid plan on this account.')
} catch (error) {
  console.error("Deploy stopped. Couldn't confirm the account's plan.", error)
  process.exit(1)
}
