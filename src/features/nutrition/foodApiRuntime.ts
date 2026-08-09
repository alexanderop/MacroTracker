import { Effect, Exit, ManagedRuntime } from 'effect'
import { FoodApi } from './foodApi'

/**
 * The runtime behind the external food database.
 *
 * Separate from the db runtime on purpose: they share no services, and the whole
 * point of `src/db/layer.ts` being one definition is that nothing else quietly
 * merges into it. Built lazily on first search and kept for the lifetime of the
 * page, like `runDb`'s.
 */
const runtime = ManagedRuntime.make(FoodApi.layer)

/**
 * Run a food-API program, cancelled by `signal`.
 *
 * Returns an `Exit` rather than the value, and that is the interesting part: a
 * query the user has already typed past is *interrupted*, and an interrupted
 * program has no answer to render. Making the caller open the `Exit` is what
 * stops a slow answer to "ska" landing on top of a fast answer to "skyr" — the
 * failure mode a bare promise makes easy to write and hard to see.
 *
 * The error channel is `never` for the same reason it is at `runDb`: every
 * expected failure is handled inside Effect with `Effect.catchTag` first, so the
 * only non-success exits are interruption and defects.
 */
export function runFoodApi<A>(
  effect: Effect.Effect<A, never, FoodApi>,
  signal: AbortSignal,
): Promise<Exit.Exit<A>> {
  return runtime.runPromiseExit(effect, { signal })
}
