export interface EvalQuestion {
  q: string
  type: 'answerable' | 'unanswerable' | 'trick'
  /** What a good reply says, in plain words. Shown on the results page. */
  expected: string
  /** The clause that holds the answer. Leave out if the app should refuse. */
  clause?: string
  /** Every pattern must appear in a correct answer. */
  must?: RegExp[]
  /** None of these may appear. */
  mustNot?: RegExp[]
  /** Refusing is also a good reply, even though a clause is given. */
  refusalOk?: boolean
}
