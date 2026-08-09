import { watchDebounced, tryOnScopeDispose } from '@vueuse/core'
import { Effect, Exit } from 'effect'
import { computed, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import type { ExternalFoodHit } from './foodData'
import { searchExternalFoods } from './foodApi'
import { runFoodApi } from './foodApiRuntime'

/**
 * What the search panel shows *below* its own results.
 *
 * A discriminated union rather than `loading`/`failed`/`hits` refs: "searching
 * and failed" is not a reachable state, and a shape that can express it is one
 * the template has to defend against forever.
 */
export type RemoteFoodSearchState =
  | { readonly status: 'idle' }
  | { readonly status: 'searching' }
  | { readonly status: 'ready'; readonly foods: ReadonlyArray<ExternalFoodHit> }
  | { readonly status: 'unavailable' }

/**
 * Shortest query worth a round trip. Three is where real foods start ("egg",
 * "oat", "ham"); below it the result set is too broad to be worth the request.
 */
const MIN_QUERY_LENGTH = 3
/** Long enough to swallow a word being typed, short enough to feel like a search. */
const DEBOUNCE_MS = 350

/**
 * Free-text search against the external food database, *alongside* the local
 * library rather than instead of it.
 *
 * Deliberately additive and failure-tolerant: the same query drives the local
 * list synchronously, and this only ever appends a second section. Offline,
 * slow, and rate-limited all land in `unavailable`, which the panel renders as
 * one quiet line — the user's own foods keep working, which is the entire point
 * of the app being local-first.
 */
export function useRemoteFoodSearch(query: MaybeRefOrGetter<string>): {
  readonly state: Readonly<Ref<RemoteFoodSearchState>>
} {
  const state = ref<RemoteFoodSearchState>({ status: 'idle' })
  let inFlight: AbortController | null = null

  function cancelInFlight(): void {
    inFlight?.abort()
    inFlight = null
  }

  async function run(term: string): Promise<void> {
    cancelInFlight()
    const controller = new AbortController()
    inFlight = controller

    const exit = await runFoodApi(
      searchExternalFoods(term).pipe(
        Effect.map(
          (result): RemoteFoodSearchState =>
            result.status === 'ok'
              ? { status: 'ready', foods: result.foods }
              : { status: 'unavailable' },
        ),
        Effect.catchTag('Nutrition.FoodApiUnavailable', (error) =>
          Effect.logError(error).pipe(
            Effect.annotateLogs({
              boundary: 'nutrition',
              operation: 'search external foods',
              failure: error._tag,
            }),
            Effect.as({ status: 'unavailable' } as const),
          ),
        ),
      ),
      controller.signal,
    )

    // A non-success exit is the query having moved on mid-flight. There is
    // nothing to render for a term the field no longer holds.
    if (Exit.isSuccess(exit)) state.value = exit.value
  }

  const term = computed(() => toValue(query).trim())
  const searchable = computed(() => term.value.length >= MIN_QUERY_LENGTH)

  /**
   * Undebounced, so the instant the query changes the previous query's hits stop
   * being on screen and tappable. Debouncing this too would leave hits for
   * "skyr" stageable while the field already reads "skyr protein".
   */
  watch(
    term,
    () => {
      cancelInFlight()
      state.value = searchable.value ? { status: 'searching' } : { status: 'idle' }
    },
    // `immediate` matters: the panel unmounts on every tab switch and remounts
    // with the query still in the field, so a plain watcher would leave a
    // returning user with no remote section until they typed another letter.
    { immediate: true },
  )

  // Only the request itself is debounced.
  watchDebounced(
    term,
    (current) => {
      if (searchable.value) void run(current)
    },
    { debounce: DEBOUNCE_MS, immediate: true },
  )

  // The sheet closes mid-flight far more often than not — the user found what
  // they wanted in their own library before the network answered.
  tryOnScopeDispose(cancelInFlight)

  return { state }
}
