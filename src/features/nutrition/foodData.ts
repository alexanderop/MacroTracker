import type { MacroRates } from '@/db'

/**
 * Food data resolved from outside this device — a scanned barcode or a text
 * search — normalised per 100 g.
 *
 * Provider-neutral on purpose. Open Food Facts is the only source today, and
 * everything downstream of this type is written against the shape rather than
 * against that API, so a second source is a new `openFoodFacts.ts` sibling
 * rather than a change to the sheet.
 */
export interface ExternalFood {
  readonly name: string
  readonly brand: string | null
  /** The manufacturer's stated serving, when it published one. */
  readonly servingGrams: number | null
  readonly per100g: MacroRates
}

/** An external food plus a key stable enough for a list to render it. */
export interface ExternalFoodHit extends ExternalFood {
  /** Provider-side identity — a barcode, for Open Food Facts. */
  readonly id: string
}

export type BarcodeLookup =
  | { readonly status: 'found'; readonly food: ExternalFood }
  | { readonly status: 'not-found' }
  | { readonly status: 'unusable' }

/**
 * Outcome of a text search against an external food database.
 *
 * "No hits" is a successful search with an empty list, not a failure — the panel
 * says different things about the two, and conflating them would report a
 * working service as unreachable every time someone searches for a typo.
 */
export type FoodSearchLookup =
  | { readonly status: 'ok'; readonly foods: ReadonlyArray<ExternalFoodHit> }
  | { readonly status: 'unusable' }
