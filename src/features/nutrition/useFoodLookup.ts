import { tryOnScopeDispose } from '@vueuse/core'
import { Effect, Exit } from 'effect'
import type { BarcodeLookup } from './foodData'
import { lookupBarcode } from './foodApi'
import { runFoodApi } from './foodApiRuntime'

/**
 * Barcode lookup against the external food database.
 *
 * `unusable` covers both "the API answered with something we cannot log" and
 * "we never got an answer": the scanner says the same thing to the user either
 * way, and a scan is cheap to repeat. Only `not-found` is worth its own message,
 * because that one is about the *product* and no amount of re-scanning fixes it.
 */
export function useFoodLookup(): {
  lookup: (barcode: string) => Promise<BarcodeLookup>
} {
  const controller = new AbortController()
  // Leaving the scan tab, or closing the sheet, while a lookup is in flight.
  tryOnScopeDispose(() => controller.abort())

  async function lookup(barcode: string): Promise<BarcodeLookup> {
    const exit = await runFoodApi(
      lookupBarcode(barcode).pipe(
        Effect.catchTag('Nutrition.FoodApiUnavailable', (error) =>
          Effect.logError(error).pipe(
            Effect.annotateLogs({
              boundary: 'nutrition',
              operation: 'look up barcode',
              failure: error._tag,
            }),
            Effect.as({ status: 'unusable' } as const),
          ),
        ),
      ),
      controller.signal,
    )
    return Exit.isSuccess(exit) ? exit.value : { status: 'unusable' }
  }

  return { lookup }
}
