import { Context, Effect, Layer, Schedule, Schema } from 'effect'
import * as FetchHttpClient from 'effect/unstable/http/FetchHttpClient'
import * as HttpClient from 'effect/unstable/http/HttpClient'
import type { BarcodeLookup, FoodSearchLookup } from './foodData'
import { parseBarcodeLookup, parseFoodSearch, productUrl, searchUrl } from './openFoodFacts'

/**
 * The external food database could not be reached, or answered something this
 * app cannot use.
 *
 * One error rather than a taxonomy, because the caller has exactly one response
 * to all of it: show a quiet line and leave the user's own library — which
 * rendered synchronously and never waited on any of this — alone. What the
 * *food* turned out to be (found, not-found, unusable) is a success value, not a
 * failure; only "we never got an answer" lands here.
 */
export class FoodApiUnavailable extends Schema.TaggedError<FoodApiUnavailable>()(
  'Nutrition.FoodApiUnavailable',
  {
    operation: Schema.String,
    cause: Schema.Defect(),
  },
) {}

/**
 * Bounds the whole call including retries, not each attempt — three attempts
 * that each wait ten seconds is a minute of a spinner on a phone.
 */
const CALL_TIMEOUT = '10 seconds'

/**
 * How many times one request is sent, first attempt included.
 *
 * Open Food Facts' search backend sheds load by answering with an HTML 503,
 * often several times in a row while the very next request succeeds. A single
 * attempt therefore reports "unreachable" for a service that is answering — the
 * same empty panel this whole feature exists to stop showing. Three is where the
 * added wait stops buying much.
 */
const MAX_ATTEMPTS = 3
/** Backoff before the second and third attempt. Short: a phone is waiting. */
const RETRY_BASE = '400 millis'

export class FoodApi extends Context.Service<
  FoodApi,
  {
    lookupBarcode: (barcode: string) => Effect.Effect<BarcodeLookup, FoodApiUnavailable>
    search: (query: string) => Effect.Effect<FoodSearchLookup, FoodApiUnavailable>
  }
>()('macro-tracker/nutrition/FoodApi') {
  /**
   * The service over whatever `HttpClient` is in context.
   *
   * Split out from `layer` so the transport is a seam rather than a hard-wired
   * `fetch`: the unit tier provides an `HttpClient.make(…)` stub and can then
   * assert the things that are only visible from the transport side — how many
   * requests a 503 actually costs, that a 404 is not one of them, that a 200
   * carrying HTML fails instead of retrying.
   */
  static readonly layerWithClient = Layer.effect(
    FoodApi,
    Effect.gen(function* () {
      const client = HttpClient.retryTransient(yield* HttpClient.HttpClient, {
        // Transport failures *and* the 408/429/5xx family, which is the shape
        // this endpoint's load-shedding takes. A 404 is deliberately outside
        // that set: an unknown barcode is an answer, and asking again is rude.
        retryOn: 'errors-and-responses',
        // `times` counts *retries*, not sends: Effect always runs the source
        // once before any policy applies, and `Schedule.while(…, attempt <=
        // times)` bounds what comes after. Passing MAX_ATTEMPTS here would send
        // four requests to a service that is already shedding load — see the
        // `times: 2` → three-attempts assertion in Effect's own
        // packages/effect/test/unstable/http/HttpClient.test.ts.
        times: MAX_ATTEMPTS - 1,
        schedule: Schedule.exponential(RETRY_BASE),
      })

      /**
       * `null` means the API answered "there is nothing here" — a 404, which
       * both callers turn into an empty result rather than a failure.
       */
      const requestJson = Effect.fn('FoodApi.request')(function* (operation: string, url: string) {
        const response = yield* client.get(url).pipe(
          // Tracing headers off, and this is load-bearing rather than a
          // preference: `HttpClient` propagates the current span as a
          // `traceparent` header by default, which makes this a non-simple
          // cross-origin request. The browser then sends a CORS preflight, and
          // Open Food Facts' `access-control-allow-headers` does not list
          // `traceparent` — so every search and every scan is blocked before it
          // is sent. Node has no CORS, which is why the unit tier and a plain
          // `curl` both say this works. There is nothing to trace across:
          // the other end is not ours.
          Effect.provideService(HttpClient.TracerPropagationEnabled, false),
          Effect.timeout(CALL_TIMEOUT),
          Effect.mapError((cause) => new FoodApiUnavailable({ operation, cause })),
        )
        if (response.status === 404) return null
        if (response.status >= 400) {
          return yield* Effect.fail(
            new FoodApiUnavailable({ operation, cause: `HTTP ${response.status}` }),
          )
        }
        // A 200 carrying something that is not JSON is a captive portal or a
        // rewritten response, not a server under load — and not worth a retry.
        return yield* response.json.pipe(
          Effect.mapError((cause) => new FoodApiUnavailable({ operation, cause })),
        )
      })

      return FoodApi.of({
        lookupBarcode: Effect.fn('FoodApi.lookupBarcode')(function* (barcode) {
          const json = yield* requestJson('lookup barcode', productUrl(barcode))
          return json === null ? ({ status: 'not-found' } as const) : parseBarcodeLookup(json)
        }),
        search: Effect.fn('FoodApi.search')(function* (query) {
          const json = yield* requestJson('search foods', searchUrl(query))
          return json === null ? ({ status: 'ok', foods: [] } as const) : parseFoodSearch(json)
        }),
      })
    }),
  )

  /** What the app runs on: the service above, over the browser's `fetch`. */
  static readonly layer = FoodApi.layerWithClient.pipe(Layer.provide(FetchHttpClient.layer))
}

export const lookupBarcode = (barcode: string) => FoodApi.use((api) => api.lookupBarcode(barcode))
export const searchExternalFoods = (query: string) => FoodApi.use((api) => api.search(query))
