import { describe, expect, it } from 'vitest'
import {
  parseBarcodeLookup,
  parseFoodSearch,
  productUrl,
  searchUrl,
} from '@/features/nutrition/openFoodFacts'

const nutriments = {
  'energy-kcal_100g': 63,
  proteins_100g: 11,
  carbohydrates_100g: 4,
  fat_100g: 0.2,
}

describe('request urls', () => {
  it('escapes a barcode rather than pasting it into the path', () => {
    expect(productUrl('../admin')).toContain('%2F')
  })

  it('asks the search endpoint for JSON and a bounded page', () => {
    const url = new URL(searchUrl('skyr protein'))
    expect(url.searchParams.get('search_terms')).toBe('skyr protein')
    expect(url.searchParams.get('json')).toBe('1')
    expect(url.searchParams.get('page_size')).toBe('20')
  })
})

describe('parsing a barcode lookup', () => {
  it('maps a complete product', () => {
    const result = parseBarcodeLookup({
      status: 1,
      product: {
        product_name: ' Skyr ',
        brands: 'Arla,Arla Foods',
        serving_quantity: 150,
        nutriments,
      },
    })

    expect(result).toEqual({
      status: 'found',
      food: {
        name: 'Skyr',
        brand: 'Arla',
        servingGrams: 150,
        per100g: { calories: 63, protein: 11, carbs: 4, fat: 0.2 },
      },
    })
  })

  /**
   * The single most common shape in this data set, and the one that used to
   * fail whole products: OFF spells "not known" as an explicit `null` as often
   * as by leaving the key out.
   */
  it('treats an explicit null the same as a missing key', () => {
    const result = parseBarcodeLookup({
      status: 1,
      product: { product_name: 'Skyr', brands: null, serving_quantity: null, nutriments },
    })

    expect(result).toMatchObject({ status: 'found', food: { brand: null, servingGrams: null } })
  })

  it('accepts the numeric strings legacy entries carry', () => {
    const result = parseBarcodeLookup({
      status: 1,
      product: { product_name: 'Skyr', nutriments: { ...nutriments, proteins_100g: '10.6' } },
    })

    expect(result).toMatchObject({ status: 'found', food: { per100g: { protein: 10.6 } } })
  })

  it('converts kilojoules when there is no kcal figure', () => {
    const result = parseBarcodeLookup({
      status: 1,
      product: { product_name: 'Skyr', nutriments: { energy_100g: 418.4 } },
    })

    expect(result.status === 'found' && result.food.per100g.calories).toBeCloseTo(100, 10)
  })

  it('reports an unknown barcode as not-found rather than as a failure', () => {
    expect(parseBarcodeLookup({ status: 0 })).toEqual({ status: 'not-found' })
  })

  it('refuses a body with no verdict attached', () => {
    expect(parseBarcodeLookup({ product: { product_name: 'Skyr' } })).toEqual({
      status: 'unusable',
    })
  })

  /**
   * A `nutriments` that came back as an array must not decode as "an object with
   * every optional field absent" — that would report a real product with a
   * silent 0 kcal for every macro.
   */
  it('rejects a malformed nutriments rather than reading it as all zeroes', () => {
    expect(
      parseBarcodeLookup({ status: 1, product: { product_name: 'Skyr', nutriments: [] } }),
    ).toEqual({ status: 'unusable' })
  })
})

describe('parsing a search page', () => {
  it('reads both the key the CGI uses and the one Search-a-licious uses', () => {
    const product = { code: '123', product_name: 'Skyr', nutriments }
    expect(parseFoodSearch({ products: [product] })).toMatchObject({ status: 'ok' })
    expect(parseFoodSearch({ hits: [product] })).toMatchObject({ status: 'ok' })
  })

  it('skips one bad entry instead of blanking the page', () => {
    const result = parseFoodSearch({
      products: [{ code: '1', product_name: 'Skyr', nutriments }, 'not a product'],
    })

    expect(result).toMatchObject({ status: 'ok' })
    expect(result.status === 'ok' && result.foods).toHaveLength(1)
  })

  it('drops entries with a name but no nutrition data at all', () => {
    const result = parseFoodSearch({ products: [{ code: '1', product_name: 'Mystery' }] })

    expect(result).toEqual({ status: 'ok', foods: [] })
  })

  it('falls back to the position when a hit carries no usable barcode', () => {
    const result = parseFoodSearch({
      products: [{ code: '  ', product_name: 'Skyr', nutriments }],
    })

    expect(result.status === 'ok' && result.foods[0]?.id).toBe('off-0')
  })

  it('reports no hits as a successful empty search, not as unreachable', () => {
    expect(parseFoodSearch({ products: [] })).toEqual({ status: 'ok', foods: [] })
  })

  it('reports a body that is not a search response as unusable', () => {
    expect(parseFoodSearch({ error: 'rate limited' })).toEqual({ status: 'unusable' })
  })
})
