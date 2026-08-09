import { describe, expect, it } from '@effect/vitest'
import { Effect } from 'effect'
import { decodeBackup, exportData, importData } from '@/db/backup'
import { BackupInvalidError } from '@/db/errors'
import { NutritionRepo } from '@/db/repositories/nutrition'

const backup = {
  app: 'macro-tracker' as const,
  version: 1 as const,
  exportedAt: '2026-08-08T12:00:00.000Z',
  foodEntries: [
    {
      id: 'food-1',
      name: 'Oats',
      meal: 'breakfast' as const,
      calories: 420,
      protein: 22,
      carbs: 58,
      fat: 12,
      loggedAt: 1,
    },
  ],
  weightEntries: [{ id: 'weight-1', kilograms: 112.4, loggedAt: 1 }],
}

describe('nutrition backup', () => {
  it.effect('validates the complete local-first payload', () =>
    Effect.gen(function* () {
      const decoded = yield* decodeBackup(backup)
      expect(decoded.foodEntries).toHaveLength(1)
      expect(decoded.weightEntries).toHaveLength(1)
    }),
  )

  it.effect('rejects files from another app', () =>
    Effect.gen(function* () {
      const error = yield* decodeBackup({ ...backup, app: 'other' }).pipe(Effect.flip)
      expect(error).toBeInstanceOf(BackupInvalidError)
    }),
  )

  it.effect('round-trips food and weight through the repository', () =>
    Effect.gen(function* () {
      expect(yield* importData(backup)).toBe(2)
      const exported = yield* exportData
      expect(exported.app).toBe('macro-tracker')
      expect(exported.foodEntries).toMatchObject([{ name: 'Oats', calories: 420 }])
      expect(exported.weightEntries).toMatchObject([{ kilograms: 112.4 }])
    }).pipe(Effect.provide(NutritionRepo.testLayer)),
  )
})
