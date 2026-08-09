import { describe, expect, it } from '@effect/vitest'
import { Effect, Fiber, Layer, Ref } from 'effect'
import { TestClock } from 'effect/testing'
import * as HttpClient from 'effect/unstable/http/HttpClient'
import type * as HttpClientRequest from 'effect/unstable/http/HttpClientRequest'
import * as HttpClientResponse from 'effect/unstable/http/HttpClientResponse'
import { FoodApi, lookupBarcode, searchExternalFoods } from '@/features/nutrition/foodApi'

/**
 * The food API from the transport side.
 *
 * `FoodApi.layerWithClient` leaves `HttpClient` unprovided precisely so this
 * tier can answer the questions only the transport can: how many requests a
 * shedding backend actually costs, which responses are worth asking again for,
 * and what leaves in the request headers. None of that is observable through the
 * service's return values, which is why the retry bound was off by one for as
 * long as there was no test here.
 */
const stub = (respond: (attempt: number) => Response) =>
  Effect.gen(function* () {
    const requests = yield* Ref.make<ReadonlyArray<HttpClientRequest.HttpClientRequest>>([])
    const client = HttpClient.make((request) =>
      Effect.gen(function* () {
        const seen = yield* Ref.updateAndGet(requests, (all) => [...all, request])
        return HttpClientResponse.fromWeb(request, respond(seen.length))
      }),
    )
    const layer = FoodApi.layerWithClient.pipe(
      Layer.provide(Layer.succeed(HttpClient.HttpClient, client)),
    )
    return { requests, layer } as const
  })

const product = {
  status: 1,
  product: {
    product_name: 'Skyr',
    brands: 'Arla',
    serving_quantity: 150,
    nutriments: {
      'energy-kcal_100g': 63,
      proteins_100g: 11,
      carbohydrates_100g: 4,
      fat_100g: 0.2,
    },
  },
}

describe('FoodApi retry bounds', () => {
  /**
   * The constant is named MAX_ATTEMPTS and means it: three requests reach the
   * network, not four. `times` in `retryTransient` counts retries — Effect runs
   * the source once before any policy applies — so this is the assertion that
   * stops that off-by-one coming back and quadrupling the load this app puts on
   * a public API that is already answering 503.
   */
  it.effect('sends one request and two retries before giving up on a 503', () =>
    Effect.gen(function* () {
      const { requests, layer } = yield* stub(() => new Response(null, { status: 503 }))

      const fiber = yield* Effect.forkChild(
        searchExternalFoods('skyr').pipe(Effect.flip, Effect.provide(layer)),
      )
      // Backoff is 400 ms then 800 ms. Five seconds clears both and stays well
      // inside the 10 s call timeout, so what fails here is the retry bound
      // rather than the deadline.
      yield* TestClock.adjust('5 seconds')
      const error = yield* Fiber.join(fiber)

      expect(error._tag).toBe('Nutrition.FoodApiUnavailable')
      expect(error.operation).toBe('search foods')
      expect(yield* Ref.get(requests)).toHaveLength(3)
    }),
  )

  it.effect('stops as soon as one of the retries answers', () =>
    Effect.gen(function* () {
      const { requests, layer } = yield* stub((attempt) =>
        attempt === 1 ? new Response(null, { status: 503 }) : Response.json(product),
      )

      const fiber = yield* Effect.forkChild(
        lookupBarcode('737628064502').pipe(Effect.provide(layer)),
      )
      yield* TestClock.adjust('5 seconds')
      const result = yield* Fiber.join(fiber)

      expect(result).toMatchObject({ status: 'found', food: { name: 'Skyr' } })
      expect(yield* Ref.get(requests)).toHaveLength(2)
    }),
  )

  /**
   * An unknown barcode is an answer, not a fault. Asking Open Food Facts three
   * times whether a barcode it has never heard of exists is rude and slow, and
   * the caller turns all three into the same empty panel.
   */
  it.effect('does not retry a 404, and reports it as a result', () =>
    Effect.gen(function* () {
      const { requests, layer } = yield* stub(() => new Response(null, { status: 404 }))

      const result = yield* lookupBarcode('0000000000000').pipe(Effect.provide(layer))

      expect(result).toEqual({ status: 'not-found' })
      expect(yield* Ref.get(requests)).toHaveLength(1)
    }),
  )

  /**
   * A 200 carrying HTML is a captive portal or a rewritten response — a thing
   * that will answer identically however many times it is asked.
   */
  it.effect('fails a 200 that is not JSON without asking again', () =>
    Effect.gen(function* () {
      const { requests, layer } = yield* stub(
        () =>
          new Response('<html>sign in to continue</html>', {
            status: 200,
            headers: { 'content-type': 'text/html' },
          }),
      )

      const error = yield* searchExternalFoods('skyr').pipe(Effect.flip, Effect.provide(layer))

      expect(error._tag).toBe('Nutrition.FoodApiUnavailable')
      expect(yield* Ref.get(requests)).toHaveLength(1)
    }),
  )

  it.effect('does not retry a 4xx that is not a 404', () =>
    Effect.gen(function* () {
      const { requests, layer } = yield* stub(() => new Response(null, { status: 400 }))

      const error = yield* searchExternalFoods('skyr').pipe(Effect.flip, Effect.provide(layer))

      expect(error.cause).toBe('HTTP 400')
      expect(yield* Ref.get(requests)).toHaveLength(1)
    }),
  )
})

describe('FoodApi request headers', () => {
  /**
   * The one assertion standing between this feature and being entirely broken in
   * a browser. `HttpClient` propagates the current span as a `traceparent`
   * header by default, which makes the request non-simple; Open Food Facts'
   * `access-control-allow-headers` does not list it, so the preflight fails and
   * every search and scan is blocked before it is sent. Node has no CORS, so
   * nothing else in any tier would notice the header coming back.
   */
  it.effect('sends no traceparent — the header that CORS-blocks every request', () =>
    Effect.gen(function* () {
      const { requests, layer } = yield* stub(() => Response.json(product))

      yield* lookupBarcode('737628064502').pipe(Effect.provide(layer))

      const [request] = yield* Ref.get(requests)
      expect(request?.headers).not.toHaveProperty('traceparent')
      expect(request?.headers).not.toHaveProperty('b3')
    }),
  )
})
