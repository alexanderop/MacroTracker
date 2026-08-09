import { describe, expect, it } from 'vitest'
import type { Food } from '@/db'
import type { ExternalFoodHit } from '@/features/nutrition/foodData'
import {
  excludeLibraryDuplicates,
  normalizeForSearch,
  searchFoods,
} from '@/features/nutrition/foodSearch'

function food(name: string, brand: string | null = null, id = name): Food {
  return {
    id,
    name,
    brand,
    per100g: { calories: 100, protein: 10, carbs: 5, fat: 1 },
    servingGrams: 100,
    createdAt: 1,
    lastUsedAt: 1,
  }
}

function hit(name: string, brand: string | null = null): ExternalFoodHit {
  return {
    id: `off-${name}`,
    name,
    brand,
    servingGrams: null,
    per100g: { calories: 100, protein: 10, carbs: 5, fat: 1 },
  }
}

describe('folding a query', () => {
  it('ignores case and accents, so "musli" finds "Müsli"', () => {
    expect(normalizeForSearch('Müsli')).toBe(normalizeForSearch('musli'))
  })

  it('leaves ß alone rather than half-implementing a second rule', () => {
    expect(normalizeForSearch('Weißbrot')).toBe('weißbrot')
  })
})

describe('searching the library', () => {
  const library = [food('Müsli'), food('Skyr', 'Arla'), food('Skyr', 'Lidl', 'skyr-lidl')]

  it('returns everything for an empty query, which is what makes "no query" mean recents', () => {
    expect(searchFoods(library, '   ')).toEqual(library)
  })

  it('matches the brand as well as the name', () => {
    expect(searchFoods(library, 'arla').map((entry) => entry.id)).toEqual(['Skyr'])
  })

  it('matches through accents', () => {
    expect(searchFoods(library, 'musl')).toHaveLength(1)
  })
})

describe('deduping online hits against the library', () => {
  it('drops a hit the user already owns', () => {
    expect(excludeLibraryDuplicates([hit('Skyr', 'Arla')], [food('Skyr', 'Arla')])).toEqual([])
  })

  /** Same name, different manufacturer, genuinely different macros. */
  it('keeps a hit whose brand differs', () => {
    expect(excludeLibraryDuplicates([hit('Skyr', 'Lidl')], [food('Skyr', 'Arla')])).toHaveLength(1)
  })

  it('matches the whole library, not just what the current query surfaced', () => {
    const library = [food('Oats'), food('Skyr', 'Arla')]
    expect(excludeLibraryDuplicates([hit('Skyr', 'Arla'), hit('Rice')], library)).toEqual([
      hit('Rice'),
    ])
  })
})
