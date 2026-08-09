import { Atom } from '@effect/atom-vue'
import type { Effect } from 'effect'
import { dbLayer, type DbServices } from './layer'

/**
 * Reactivity key for the nutrition tables (`foodEntries`, `weightEntries`). A
 * mutation run through `dbMutation` invalidates it, and every read atom wired
 * with `Atom.withReactivity([NUTRITION_KEY])` re-reads — that is what replaces
 * the old "every store method re-reads after writing" convention. A feature
 * whose data is written independently brings its own key alongside this one.
 */
export const NUTRITION_KEY = 'nutrition'

/**
 * One Atom runtime for the whole persistence layer, built from the same
 * layer stack `runDb` uses (`./layer.ts` — one definition, so a service added
 * for one runtime cannot go missing from the other). The layer is constructed
 * lazily per registry and torn down with it, which is how browser tests get a
 * fresh db runtime by providing a fresh registry.
 */
export const dbRuntime = Atom.runtime(dbLayer)

/**
 * The write edge of the db: a fn atom that executes a mutation program and
 * then invalidates `NUTRITION_KEY`, so read atoms refresh from what is actually
 * persisted.
 *
 * Effect still does not stop at the Vue boundary. The argument type only
 * admits `Effect<unknown, never, DbServices>` — a program whose every tagged
 * failure was already handled with `Effect.catchTag`/`Effect.catchTags` — so
 * an unhandled `DatabaseError` is a type error here, exactly as it is at
 * `runDb`. Components compose the program (repo call, success taps, failure
 * branches) and hand it to the setter from
 * `useAtomSet(() => dbMutation, { mode: 'promise' })`; the returned promise
 * rejects only on a defect, which Vue routes to `app.config.errorHandler`
 * when the handler returns it.
 *
 * `concurrent: true` matters: without it a second mutation would interrupt
 * one still in flight — a delete silently undone by a quick pin-tap. With
 * it, every program runs its own fiber to completion.
 */
export const dbMutation = dbRuntime.fn(
  (program: Effect.Effect<unknown, never, DbServices>) => program,
  { reactivityKeys: [NUTRITION_KEY], concurrent: true },
)
