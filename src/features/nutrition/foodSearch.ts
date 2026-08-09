import type { Food } from '@/db'
import type { ExternalFoodHit } from './foodData'

const DIACRITICS = /\p{Diacritic}/gu

/**
 * Fold a food name or brand down to something a one-handed, mid-meal search can
 * actually hit: case-insensitive and diacritic-insensitive, so "musli" finds
 * "Müsli".
 *
 * German ß is deliberately left alone. Unicode normalisation does not decompose
 * it, so mapping it to "ss" would be a second, hand-written rule rather than a
 * consequence of the accent folding — and one that has to be right in both
 * directions to be worth having.
 */
export function normalizeForSearch(value: string): string {
  return value.normalize('NFD').replaceAll(DIACRITICS, '').toLowerCase()
}

/**
 * Filter the food library by a free-text query over name and brand.
 *
 * An empty query returns the input untouched. The library atom sorts by
 * `lastUsedAt` descending, so "no query" already means "recents" — which is what
 * the sheet shows the moment it opens, before anything has been typed.
 */
export function searchFoods(foods: ReadonlyArray<Food>, query: string): ReadonlyArray<Food> {
  const needle = normalizeForSearch(query.trim())
  if (needle.length === 0) return foods
  return foods.filter((food) =>
    normalizeForSearch(`${food.name} ${food.brand ?? ''}`).includes(needle),
  )
}

function identityKey(food: { name: string; brand: string | null }): string {
  return normalizeForSearch(`${food.name.trim()}|${food.brand?.trim() ?? ''}`)
}

/**
 * Drop remote hits the user already owns a food for.
 *
 * Matched against the whole library, not just the rows this query surfaced: a
 * food is "already yours" regardless of whether this particular search found it,
 * and offering to create a second copy is how a library ends up with three
 * Skyrs. Name *and* brand have to match — Arla's Skyr and Lidl's are genuinely
 * different foods with genuinely different macros.
 */
export function excludeLibraryDuplicates(
  hits: ReadonlyArray<ExternalFoodHit>,
  library: ReadonlyArray<Food>,
): ReadonlyArray<ExternalFoodHit> {
  const known = new Set(library.map((food) => identityKey(food)))
  return hits.filter((hit) => !known.has(identityKey(hit)))
}
