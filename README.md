# Ask the Handbook

A small demo that answers questions about a staff handbook and highlights the exact lines each answer came from. If the handbook doesn't cover something, it says so.

Live at https://handbook-ai.shamar-webdev.workers.dev

The handbook is sample content. Tansy & Rook Homewares is a fictional shop.

## How it works

1. The question is turned into a vector and matched against the handbook's 60 clauses in Vectorize.
2. The four closest clauses go to a text model, with an ID on every line. If nothing is close enough, the app refuses without calling the text model.
3. The model returns a short answer and the IDs of the lines it used. The Worker rejects any reply that cites a line it wasn't given.
4. The page highlights those lines.

Everything runs in one Cloudflare Worker: a React page, `POST /api/ask`, and a Durable Object that counts usage.

## Staying free

The app runs on the Workers Free plan. It stops itself well below the free limits:

- 4,000 Neurons a day for the whole site, out of 10,000 a day for the account
- 4 questions a minute and 15 a day for each visitor
- 25,000 searches a month
- A Turnstile check on every question

The numbers are in `shared/limits.ts`. If the counter can't be reached, no AI is called. `pnpm run deploy` also refuses to run if the account has a paid plan it doesn't recognise.

The suggested questions use saved answers, so they keep working when the limit is reached.

## Run it locally

```sh
pnpm install
cp .dev.vars.example .dev.vars
pnpm dev
```

Workers AI and Vectorize have no local version, so questions asked locally use the account's real daily allowance (about 5 Neurons each). The automated tests are offline and use none.

| Command | What it does |
| --- | --- |
| `pnpm check` | Type check, lint and tests |
| `pnpm ingest` | Loads the handbook into Vectorize. Run it after editing `content/handbook` |
| `pnpm save-answers` | Saves answers to the suggested questions |
| `pnpm evaluate` | Asks the 30 test questions three times each and updates the results page (about 450 Neurons) |
| `pnpm run deploy` | Checks the plan, runs the tests and deploys |

After changing the handbook, prompt or models, run `pnpm ingest`, `pnpm save-answers` and `pnpm evaluate`. A test fails until the saved files match.

## Test results

The app's results page shows every test question, including failures. The 30 questions are in `evals/test-questions.ts`. A separate set of 20 in `evals/tuning-questions.ts` was used for tuning and isn't counted.

Scoring is automatic. After checking the answers by hand, set `handChecked` to `true` in `content/review.json`, and the results page will say so.
