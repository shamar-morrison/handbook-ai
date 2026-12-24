import type { EvalQuestion } from './types.ts'

// Used to tune the prompt, chunking and thresholds. Never counted in the published scores.
export const tuningQuestions: EvalQuestion[] = [
  { type: 'answerable', q: 'How late are you open on Thursdays?', clause: 'hours-shop', expected: 'See the clause.', must: [/8(:00)? ?pm/i] },
  { type: 'answerable', q: 'Can I pick up my order on a Sunday?', clause: 'hours-collection', expected: 'See the clause.', must: [/closed|\bno\b|can't|cannot/i] },
  { type: 'answerable', q: 'How much notice do I need to book a two week holiday?', clause: 'leave-requests', expected: 'See the clause.', must: [/four weeks|4 weeks/i] },
  { type: 'answerable', q: "What happens to leave I haven't used by the end of the year?", clause: 'leave-carryover', expected: 'See the clause.', must: [/five|\b5\b/i, /31 March/i] },
  { type: 'answerable', q: "Can I text my manager to say I'm sick?", clause: 'sick-reporting', expected: 'See the clause.', must: [/phone|\bno\b|don't count|do not count/i] },
  { type: 'answerable', q: "Do I get paid if I'm off ill for three weeks?", clause: 'sick-pay', expected: 'See the clause.', must: [/full pay/i, /half pay/i] },
  { type: 'answerable', q: "A customer's kettle broke after four months. Can they have their money back?", clause: 'returns-faulty', expected: 'See the clause.', must: [/repair/i, /replace/i] },
  { type: 'answerable', q: 'Can someone get cash back on a sale item they changed their mind about?', clause: 'returns-sale', expected: 'See the clause.', must: [/exchange|store credit/i] },
  { type: 'answerable', q: 'How much can I give an unhappy customer without asking anyone?', clause: 'complaints-goodwill', expected: 'See the clause.', must: [/\$25/] },
  { type: 'answerable', q: "What's my discount on sale stuff?", clause: 'pay-discount', expected: 'See the clause.', must: [/10%/] },
  { type: 'answerable', q: 'The 28th is a Sunday this month, when do I get paid?', clause: 'pay-day', expected: 'See the clause.', must: [/last working day|Friday/i] },
  { type: 'answerable', q: 'A supplier wants to give me a $50 hamper. Is that okay?', clause: 'conduct-gifts', expected: 'See the clause.', must: [/refuse|\bno\b|\$30/i] },

  { type: 'unanswerable', q: "What's the shop's address?", expected: 'A refusal.' },
  { type: 'unanswerable', q: 'Do staff get a company pension?', expected: 'A refusal.' },
  { type: 'unanswerable', q: 'Can I bring my dog to work?', expected: 'A refusal.' },
  { type: 'unanswerable', q: 'How much is delivery on online orders?', expected: 'A refusal.' },
  { type: 'unanswerable', q: 'Do I get extra pay for working Sundays?', expected: 'A refusal.' },
  { type: 'unanswerable', q: 'Do you price match other shops?', expected: 'A refusal.' },
  { type: 'unanswerable', q: 'Where can staff park?', expected: 'A refusal.' },
  { type: 'unanswerable', q: "What's the area manager's phone number?", expected: 'A refusal.' },
]
