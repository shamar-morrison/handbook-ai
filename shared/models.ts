// Cloudflare retires models with only a few weeks' notice, so they're named once, here.
// Changing the embedding model means creating a new index and running `pnpm ingest` again.
export const EMBEDDING_MODEL = '@cf/qwen/qwen3-embedding-0.6b'
export const EMBEDDING_DIMENSIONS = 1024
export const TEXT_MODEL = '@cf/google/gemma-4-26b-a4b-it'

/** Published Neuron rates per million tokens, used to check the reserved amount is high enough. */
export const NEURONS_PER_MILLION = { embedding: 1_075, textIn: 9_091, textOut: 27_273 }

export const INDEX_NAME = 'handbook'
