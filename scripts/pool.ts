/** Runs `work` over every item, a few at a time, keeping results in order. */
export async function pool<A, B>(items: A[], size: number, work: (item: A) => Promise<B>): Promise<B[]> {
  const results = Array.from<B>({ length: items.length })
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await work(items[i])
    }
  }
  await Promise.all(Array.from({ length: size }, worker))
  return results
}
