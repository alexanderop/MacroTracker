<script setup lang="ts">
import { AsyncResult, useAtomSet, useAtomValue } from '@effect/atom-vue'
import { Barcode, PenLine, Plus, Search, Trash2, Zap } from '@lucide/vue'
import { Effect } from 'effect'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { dbMutation, deleteFoodEntry, type Meal } from '@/db'
import { useReportFailure } from '@/composables/useReportFailure'
import { foodEntriesAtom } from '@/features/nutrition/atoms'
import { isBarcodeScanSupported } from '@/features/nutrition/barcodeDetector'
import { DAILY_TARGETS, entriesForDay, groupByMeal, totalMacros } from '@/features/nutrition/domain'
import { useQuickAddStore } from '@/stores/quickAdd'
import { useToastStore } from '@/stores/toast'

const { t, n } = useI18n()
const toast = useToastStore()
const quickAdd = useQuickAddStore()
const result = useAtomValue(() => foodEntriesAtom)
const entries = computed(() =>
  entriesForDay(
    AsyncResult.getOrElse(result.value, () => []),
    Date.now(),
  ),
)
const totals = computed(() => totalMacros(entries.value))
const runMutation = useAtomSet(() => dbMutation, { mode: 'promise' })
const reportFailure = useReportFailure('nutrition')

/**
 * The three ways into the sheet, as the tab each one lands on.
 *
 * Scan is dropped rather than disabled where the browser cannot do it — a greyed
 * button invites a tap that can never work, and `BarcodeDetector` is absent on
 * every iOS browser. The "AI" button that used to sit here is gone: it was
 * disabled because there is no such feature, and a permanently dead control is
 * an unkept promise, not a roadmap.
 */
const actions = computed(() =>
  (
    [
      { tab: 'scan', label: t('foodLog.actions.scan'), icon: Barcode },
      { tab: 'search', label: t('foodLog.actions.search'), icon: Search },
      { tab: 'quick', label: t('foodLog.actions.quick'), icon: Zap },
      { tab: 'custom', label: t('foodLog.actions.custom'), icon: PenLine },
    ] as const
  ).filter((action) => action.tab !== 'scan' || isBarcodeScanSupported()),
)

const MEAL_TIMES: Record<Meal, string> = {
  breakfast: '8 AM',
  lunch: '12 PM',
  dinner: '6 PM',
  snack: '9 PM',
}

/**
 * The timeline as one row per meal, in the order `groupByMeal` declares.
 *
 * Name, time, entries and calorie subtotal come out together rather than from
 * three parallel per-meal tables — and the subtotal is reduced once here rather
 * than from a template expression, which would re-run on every render of the
 * view including ones caused by the sheet opening.
 */
const meals = computed(() => {
  const grouped = groupByMeal(entries.value)
  const names: Record<Meal, string> = {
    breakfast: t('nutrition.meals.breakfast'),
    lunch: t('nutrition.meals.lunch'),
    dinner: t('nutrition.meals.dinner'),
    snack: t('nutrition.meals.snack'),
  }
  return (Object.keys(grouped) as Array<Meal>).map((meal) => ({
    meal,
    name: names[meal],
    time: MEAL_TIMES[meal],
    entries: grouped[meal],
    calories: totalMacros(grouped[meal]).calories,
  }))
})

/** "150 g · Arla" — the provenance line, omitted entirely when there is none. */
function detailLine(entry: { grams: number | null; brand: string | null }): string {
  const parts = [
    entry.grams === null
      ? undefined
      : `${n(Math.round(entry.grams))} ${t('nutrition.units.grams')}`,
    entry.brand ?? undefined,
  ].filter((part): part is string => part !== undefined)
  return parts.join(' · ')
}

function remove(id: string): Promise<unknown> {
  return runMutation(
    deleteFoodEntry(id).pipe(
      Effect.tap(() => Effect.sync(() => toast.showToast(t('nutrition.toast.foodDeleted')))),
      Effect.catchTag(
        'Db.DatabaseError',
        reportFailure('delete food entry', t('nutrition.toast.deleteFailed')),
      ),
    ),
  )
}
</script>

<template>
  <div class="mf-page gap-3 pb-5">
    <header class="flex items-center justify-between pb-1">
      <div>
        <p class="text-xs font-semibold text-muted-foreground">{{ t('foodLog.today') }}</p>
        <h1 class="mf-title mt-0.5">{{ t('foodLog.title') }}</h1>
      </div>
      <div class="rounded-full border border-border px-3 py-1.5 text-xs font-bold tabular-nums">
        {{ n(totals.calories) }} / {{ n(DAILY_TARGETS.calories) }}
      </div>
    </header>

    <section class="mf-panel" :aria-label="t('foodLog.summary')">
      <div class="grid grid-cols-4 divide-x divide-border border-b mf-hairline text-center">
        <div class="py-2.5">
          <strong class="block text-sm tabular-nums">{{ n(totals.calories) }}</strong>
          <span class="text-[0.57rem] font-semibold uppercase text-muted-foreground">
            {{ t('dashboard.macros.calories') }}
          </span>
        </div>
        <div class="py-2.5">
          <strong class="block text-sm tabular-nums text-protein">{{ n(totals.protein) }}</strong>
          <span class="text-[0.57rem] font-semibold uppercase text-muted-foreground">
            {{ t('dashboard.macros.protein') }}
          </span>
        </div>
        <div class="py-2.5">
          <strong class="block text-sm tabular-nums text-fat">{{ n(totals.fat) }}</strong>
          <span class="text-[0.57rem] font-semibold uppercase text-muted-foreground">
            {{ t('dashboard.macros.fat') }}
          </span>
        </div>
        <div class="py-2.5">
          <strong class="block text-sm tabular-nums text-carbs">{{ n(totals.carbs) }}</strong>
          <span class="text-[0.57rem] font-semibold uppercase text-muted-foreground">
            {{ t('dashboard.macros.carbs') }}
          </span>
        </div>
      </div>

      <div class="flex px-2 py-2">
        <button
          v-for="action in actions"
          :key="action.tab"
          type="button"
          class="flex flex-1 flex-col items-center gap-1 rounded-lg py-2 transition-colors hover:bg-muted"
          @click="quickAdd.open('breakfast', action.tab)"
        >
          <component :is="action.icon" :size="18" aria-hidden="true" />
          <span class="text-[0.6rem] font-semibold">{{ action.label }}</span>
        </button>
      </div>
    </section>

    <div v-if="entries.length === 0" class="py-5 text-center">
      <h2 class="text-base font-bold">{{ t('foodLog.empty.title') }}</h2>
      <p class="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
        {{ t('foodLog.empty.body') }}
      </p>
    </div>

    <section :aria-label="t('foodLog.timeline')" class="mt-1">
      <h2 class="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
        {{ t('foodLog.timeline') }}
      </h2>
      <div class="mf-panel divide-y divide-border">
        <section v-for="meal in meals" :key="meal.meal" class="grid grid-cols-[3.25rem_1fr]">
          <div class="border-r mf-hairline px-2 py-3 text-center">
            <span class="text-[0.63rem] font-bold text-muted-foreground">{{ meal.time }}</span>
          </div>
          <div>
            <header class="flex items-center justify-between px-3 py-2.5">
              <div>
                <h3 class="text-xs font-bold">{{ meal.name }}</h3>
                <p class="mt-0.5 text-[0.6rem] tabular-nums text-muted-foreground">
                  {{ t('foodLog.mealCalories', { calories: n(meal.calories) }) }}
                </p>
              </div>
              <button
                type="button"
                class="flex size-7 items-center justify-center rounded-full bg-muted"
                :aria-label="t('foodLog.addToMeal', { meal: meal.name })"
                @click="quickAdd.open(meal.meal)"
              >
                <Plus :size="14" aria-hidden="true" />
              </button>
            </header>
            <p
              v-if="meal.entries.length === 0"
              class="border-t mf-hairline px-3 py-3 text-xs text-muted-foreground"
            >
              {{ t('foodLog.emptyMeal') }}
            </p>
            <ul v-else class="divide-y divide-border border-t mf-hairline">
              <li
                v-for="entry in meal.entries"
                :key="entry.id"
                class="flex items-center gap-3 px-3 py-2.5"
              >
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-semibold">{{ entry.name }}</p>
                  <p class="mt-0.5 text-[0.62rem] tabular-nums text-muted-foreground">
                    {{ t('nutrition.short.protein') }} {{ n(entry.protein) }} ·
                    {{ t('nutrition.short.fat') }} {{ n(entry.fat) }} ·
                    {{ t('nutrition.short.carbs') }} {{ n(entry.carbs) }}
                  </p>
                  <p
                    v-if="detailLine(entry).length > 0"
                    class="truncate text-[0.62rem] text-muted-foreground"
                  >
                    {{ detailLine(entry) }}
                  </p>
                </div>
                <span class="text-xs font-bold tabular-nums">{{ n(entry.calories) }}</span>
                <button
                  type="button"
                  class="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  :aria-label="t('foodLog.delete', { name: entry.name })"
                  @click="remove(entry.id)"
                >
                  <Trash2 :size="15" aria-hidden="true" />
                </button>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </section>

    <button
      type="button"
      class="sticky bottom-2 mt-2 flex h-11 items-center gap-2 rounded-full border border-border bg-card/95 px-4 text-sm font-semibold shadow-lg backdrop-blur"
      @click="quickAdd.open()"
    >
      <Search :size="17" class="text-muted-foreground" aria-hidden="true" />
      <span class="text-muted-foreground">{{ t('foodLog.searchPrompt') }}</span>
      <span
        class="ml-auto rounded-full bg-foreground px-3 py-1 text-[0.65rem] font-bold text-background"
      >
        {{ t('foodLog.logFoods') }}
      </span>
    </button>
  </div>
</template>
