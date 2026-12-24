import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = new URL('..', import.meta.url)
const bin = new URL('../node_modules/.bin/cf', import.meta.url).pathname

/** Runs a Cloudflare CLI command as the signed-in user and returns its JSON output. */
export async function cf<T>(...args: string[]): Promise<T> {
  const { stdout } = await run(bin, [...args, '--quiet'], { cwd: root, maxBuffer: 64 * 1024 * 1024 })
  return JSON.parse(stdout) as T
}

export const runModel = <T>(model: string, body: unknown) =>
  cf<T>('ai', 'run', model, '--body', JSON.stringify(body))
