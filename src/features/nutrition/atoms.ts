import { Atom } from '@effect/atom-vue'
import { Effect } from 'effect'
import { dbRuntime, listFoodEntries, listFoods, listWeightEntries, NUTRITION_KEY } from '@/db'

/**
 * The food library, most recently used first — which is what makes "no query"
 * mean "recents" in the search panel without a second sort anywhere.
 */
export const foodsAtom = dbRuntime
  .atom(
    listFoods.pipe(
      Effect.map((foods) => foods.toSorted((a, b) => b.lastUsedAt - a.lastUsedAt)),
      Effect.tapError((error) =>
        Effect.logError(error).pipe(
          Effect.annotateLogs({
            boundary: 'nutrition',
            operation: 'load food library',
            failure: error._tag,
          }),
        ),
      ),
    ),
  )
  .pipe(Atom.withReactivity([NUTRITION_KEY]))

export const foodEntriesAtom = dbRuntime
  .atom(
    listFoodEntries.pipe(
      Effect.map((entries) => entries.toSorted((a, b) => b.loggedAt - a.loggedAt)),
      Effect.tapError((error) =>
        Effect.logError(error).pipe(
          Effect.annotateLogs({
            boundary: 'nutrition',
            operation: 'load food entries',
            failure: error._tag,
          }),
        ),
      ),
    ),
  )
  .pipe(Atom.withReactivity([NUTRITION_KEY]))

export const weightEntriesAtom = dbRuntime
  .atom(
    listWeightEntries.pipe(
      Effect.map((entries) => entries.toSorted((a, b) => a.loggedAt - b.loggedAt)),
      Effect.tapError((error) =>
        Effect.logError(error).pipe(
          Effect.annotateLogs({
            boundary: 'nutrition',
            operation: 'load weight entries',
            failure: error._tag,
          }),
        ),
      ),
    ),
  )
  .pipe(Atom.withReactivity([NUTRITION_KEY]))
