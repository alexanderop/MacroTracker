import { Result, Schema } from 'effect'
import type { MacroRates } from '@/db'
import type { BarcodeLookup, ExternalFood, ExternalFoodHit, FoodSearchLookup } from './foodData'

/**
 * A number as Open Food Facts returns it: usually a number, but legacy
 * crowd-sourced entries carry numeric strings ("10.6"). Anything else — a
 * non-numeric string, an infinity — is rejected rather than coerced to zero,
 * because a silent zero here is a food that reads as calorie-free.
 */
const NumericValue = Schema.Union([Schema.Finite, Schema.FiniteFromString])

/**
 * Macros per 100 g (per 100 ml for drinks, which OFF also reports under the
 * `_100g` keys). `energy_100g` is kilojoules and is only a fallback for the
 * kcal figure being absent.
 */
const Nutriments = Schema.Struct({
  'energy-kcal_100g': Schema.optionalKey(NumericValue),
  energy_100g: Schema.optionalKey(NumericValue),
  proteins_100g: Schema.optionalKey(NumericValue),
  carbohydrates_100g: Schema.optionalKey(NumericValue),
  fat_100g: Schema.optionalKey(NumericValue),
})

/**
 * Brands as either backend spells them: the CGI serves one comma-separated
 * string, Search-a-licious an array of names.
 */
const Brands = Schema.Union([Schema.String, Schema.Array(Schema.String)])

const Product = Schema.Struct({
  code: Schema.optionalKey(Schema.String),
  product_name: Schema.optionalKey(Schema.String),
  brands: Schema.optionalKey(Brands),
  serving_quantity: Schema.optionalKey(NumericValue),
  nutriments: Schema.optionalKey(Nutriments),
})

/**
 * Response of `GET /api/v2/product/{barcode}`. `status` is 1 when the product
 * exists and 0 for unknown or invalid codes.
 *
 * Required rather than optional: the endpoint sends it on every answer, so a
 * body without it did not come from this API — and a `product` arriving with no
 * verdict attached is not grounds to log food from it.
 */
const ProductResponse = Schema.Struct({
  status: Schema.Literals([0, 1]),
  product: Schema.optionalKey(Product),
})

/**
 * A page of search results. Open Food Facts serves the same product shape under
 * two keys: the legacy `/cgi/search.pl` answers with `products`, the newer
 * Search-a-licious service with `hits`. Accepting both means moving to that
 * service — should it ever become usable from a browser, see `SEARCH_ENDPOINT` —
 * needs no change to the parsing.
 */
const SearchResponse = Schema.Struct({
  hits: Schema.optionalKey(Schema.Array(Schema.Unknown)),
  products: Schema.optionalKey(Schema.Array(Schema.Unknown)),
})

const decodeProductResponse = Schema.decodeUnknownResult(ProductResponse)
const decodeProduct = Schema.decodeUnknownResult(Product)
const decodeSearchResponse = Schema.decodeUnknownResult(SearchResponse)

const PRODUCT_ENDPOINT = 'https://world.openfoodfacts.org/api/v2/product/'
const PRODUCT_FIELDS = 'product_name,brands,serving_quantity,nutriments'

/**
 * The legacy `/cgi/search.pl`, on the same host as the barcode lookup, rather
 * than Search-a-licious at `search.openfoodfacts.org`.
 *
 * Search-a-licious is the better endpoint and it is unusable from a browser: it
 * answers with `Access-Control-Allow-Credentials: true` and no
 * `Access-Control-Allow-Origin` at all, so every request this app could make is
 * blocked at the CORS layer before the response is readable. That is a
 * server-side misconfiguration nothing here can work around — a proxy would need
 * a backend, and a local-first app does not have one.
 *
 * `world.openfoodfacts.org` sends `Access-Control-Allow-Origin: *`. The trade is
 * a slower, less available backend that sheds load with HTML 503s, which is why
 * the search retries before giving up.
 */
const SEARCH_ENDPOINT = 'https://world.openfoodfacts.org/cgi/search.pl'
/**
 * Worth sending even though the CGI only honours it at the top level: it takes a
 * page of 20 from roughly 790 kB to 35 kB. The remainder is `nutriments`, which
 * comes back complete — about 81 keys per product — whether or not five of them
 * are all that was asked for. The CGI has no syntax for selecting inside it, so
 * that cost is not removable from this side.
 */
const SEARCH_FIELDS = 'code,product_name,brands,serving_quantity,nutriments'
/** One screenful after the library dedupe. The list scrolls; nobody scrolls it far. */
const SEARCH_PAGE_SIZE = 20

export function productUrl(barcode: string): string {
  return `${PRODUCT_ENDPOINT}${encodeURIComponent(barcode)}?fields=${PRODUCT_FIELDS}`
}

export function searchUrl(query: string): string {
  const parameters = new URLSearchParams({
    search_terms: query,
    // The CGI serves the human search page by default; these two ask it for the
    // free-text search a query field means, and `json` for a body to parse.
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: String(SEARCH_PAGE_SIZE),
    fields: SEARCH_FIELDS,
  })
  return `${SEARCH_ENDPOINT}?${parameters.toString()}`
}

/**
 * Drop the keys Open Food Facts has no value for, before the schema sees them.
 *
 * It spells "not known" two ways — the key is absent, or it is present and
 * `null` because a crowd-sourced field was cleared — and both have to mean the
 * same thing here. Reconciling them once, up front, is why every field above can
 * stay a plain `optionalKey`. Letting `null` reach the schema instead fails the
 * *whole product*: `"serving_quantity": null` is common enough to drop about one
 * hit per search page, and on the barcode path it turns a scan of a real,
 * fully-populated product into a lookup error.
 *
 * Arrays are returned untouched, so a `nutriments` that came back as one stays
 * an array and the struct rejects it — rebuilding it as an object would make
 * every optional field vacuously absent, and the scan would report "found" with
 * a silent 0 kcal for every macro.
 */
function withoutNullFields(value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, field]) => field !== null)
      .map(([key, field]) => [key, withoutNullFields(field)]),
  )
}

const KILOJOULES_PER_KCAL = 4.184

type Nutriments = typeof Nutriments.Type
type Product = typeof Product.Type

function caloriesPer100g(nutriments: Nutriments): number {
  const kcal = nutriments['energy-kcal_100g']
  if (kcal !== undefined) return kcal
  const kilojoules = nutriments['energy_100g']
  return kilojoules === undefined ? 0 : kilojoules / KILOJOULES_PER_KCAL
}

function toMacroRates(nutriments: Nutriments | undefined): MacroRates {
  if (nutriments === undefined) return { calories: 0, protein: 0, carbs: 0, fat: 0 }
  return {
    calories: caloriesPer100g(nutriments),
    protein: nutriments['proteins_100g'] ?? 0,
    carbs: nutriments['carbohydrates_100g'] ?? 0,
    fat: nutriments['fat_100g'] ?? 0,
  }
}

/** OFF lists brands most-significant-first; the first one is the primary. */
function primaryBrand(brands: string | ReadonlyArray<string> | undefined): string | null {
  if (brands === undefined) return null
  const first = (typeof brands === 'string' ? brands.split(',', 1)[0] : brands[0])?.trim()
  return first !== undefined && first.length > 0 ? first : null
}

function servingGrams(quantity: number | undefined): number | null {
  return quantity !== undefined && quantity > 0 ? quantity : null
}

function hasAnyMacro(rates: MacroRates): boolean {
  return rates.calories > 0 || rates.protein > 0 || rates.carbs > 0 || rates.fat > 0
}

/**
 * Map a product response onto the provider-neutral `BarcodeLookup`. Exported
 * apart from the request so the mapping — which is where every crowd-sourced
 * oddity lands — stays unit-testable without a network.
 */
export function parseBarcodeLookup(json: unknown): BarcodeLookup {
  const parsed = decodeProductResponse(withoutNullFields(json))
  if (Result.isFailure(parsed)) return { status: 'unusable' }

  const { status, product } = parsed.success
  if (status === 0 || product === undefined) return { status: 'not-found' }

  const name = product.product_name?.trim() ?? ''
  if (name.length === 0 && product.nutriments === undefined) return { status: 'not-found' }

  return {
    status: 'found',
    food: {
      name,
      brand: primaryBrand(product.brands),
      servingGrams: servingGrams(product.serving_quantity),
      per100g: toMacroRates(product.nutriments),
    },
  }
}

/**
 * One search hit, or `null` for a product this app cannot log. Crowd-sourced
 * entries are frequently a name with no nutrition data at all, and staging one
 * would quietly add 0 kcal to the day.
 */
function toSearchHit(raw: unknown, index: number): ExternalFoodHit | null {
  const parsed = decodeProduct(withoutNullFields(raw))
  if (Result.isFailure(parsed)) return null

  const product: Product = parsed.success
  const name = product.product_name?.trim() ?? ''
  if (name.length === 0) return null

  const per100g = toMacroRates(product.nutriments)
  if (!hasAnyMacro(per100g)) return null

  const food: ExternalFood = {
    name,
    brand: primaryBrand(product.brands),
    servingGrams: servingGrams(product.serving_quantity),
    per100g,
  }
  // Falls back to the position when a hit carries no barcode — or a blank one,
  // which would hand every such hit the same list key. The id only has to be
  // unique within one response.
  const code = product.code?.trim()
  return { ...food, id: code === undefined || code.length === 0 ? `off-${index}` : code }
}

/**
 * Map a search response onto provider-neutral hits. A single malformed product
 * is skipped rather than failing the page: one bad crowd-sourced entry must not
 * blank a result list the user is waiting on.
 */
export function parseFoodSearch(json: unknown): FoodSearchLookup {
  const parsed = decodeSearchResponse(withoutNullFields(json))
  if (Result.isFailure(parsed)) return { status: 'unusable' }

  const products = parsed.success.hits ?? parsed.success.products
  if (products === undefined) return { status: 'unusable' }

  return {
    status: 'ok',
    foods: products
      .map((raw, index) => toSearchHit(raw, index))
      .filter((hit): hit is ExternalFoodHit => hit !== null),
  }
}
