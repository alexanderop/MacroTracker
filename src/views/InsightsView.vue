<script setup lang="ts">
import { AsyncResult, useAtomValue } from '@effect/atom-vue'
import { ArrowLeft, Plus, TrendingDown } from '@lucide/vue'
import { computed, defineAsyncComponent, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ChartDot, ChartGrid, ChartLine, ChartSvg } from '@/components/ui/chart'
import { foodEntriesAtom, weightEntriesAtom } from '@/features/nutrition/atoms'
import { weightTrendChart } from '@/features/nutrition/charts'
import {
  DAY_MS,
  averageIntake,
  dailyTotals,
  loggedDays,
  trendWeights,
  weightDelta,
} from '@/features/nutrition/domain'

/**
 * Weighing in lives here rather than behind the nav's "+", which now opens the
 * food sheet: this is the screen a weight trend is read on, so it is the screen
 * a reading is added from. Loaded on first tap — the dialog machinery has no
 * business on the startup path of a chart.
 */
const QuickAddWeightSheet = defineAsyncComponent(
  () => import('@/features/nutrition/components/QuickAddWeightSheet.vue'),
)

const { t, n, locale } = useI18n()
const router = useRouter()
const weightSheetOpen = ref(false)
const weightSheetMounted = ref(false)

function openWeightSheet(): void {
  weightSheetMounted.value = true
  weightSheetOpen.value = true
}
const foodResult = useAtomValue(() => foodEntriesAtom)
const weightResult = useAtomValue(() => weightEntriesAtom)
const food = computed(() => AsyncResult.getOrElse(foodResult.value, () => []))
// The atom returns weights already ascending by `loggedAt`, which is the order
// every trend calculation here needs; re-sorting would be a second copy.
const weights = computed(() => AsyncResult.getOrElse(weightResult.value, () => []))
const days = computed(() => dailyTotals(food.value, Date.now()))
const scaleValues = computed(() => weights.value.map((weight) => weight.kilograms))
const trend = computed(() => trendWeights(weights.value))

const delta = computed(() => weightDelta(trend.value))
const averageWeight = computed(() =>
  trend.value.length === 0
    ? undefined
    : trend.value.reduce((sum, value) => sum + value, 0) / trend.value.length,
)
const averageCalories = computed(() => averageIntake(days.value))
const completeDays = computed(() => loggedDays(days.value).length)

// One formatter per locale rather than one per label: constructing an
// `Intl.DateTimeFormat` is the expensive half of the API, `format` is cheap.
const weekday = computed(() => new Intl.DateTimeFormat(locale.value, { weekday: 'narrow' }))
const dateRange = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, { month: 'short', day: 'numeric' })
  return `${format.format(Date.now() - 6 * DAY_MS)} – ${format.format(Date.now())}`
})

const oneDecimal = (value: number): string => n(Number(value.toFixed(1)))
const chart = computed(() => weightTrendChart(scaleValues.value, trend.value, oneDecimal))
</script>

<template>
  <div class="mf-page gap-4">
    <header class="grid grid-cols-[2.5rem_1fr_2.5rem] items-center">
      <button
        type="button"
        class="flex size-9 items-center justify-center rounded-full hover:bg-muted"
        :aria-label="t('common.aria.goBack')"
        @click="router.back()"
      >
        <ArrowLeft :size="19" aria-hidden="true" />
      </button>
      <h1 class="text-center text-base font-black">{{ t('insights.title') }}</h1>
      <button
        type="button"
        class="flex size-9 items-center justify-center justify-self-end rounded-full bg-foreground text-background"
        :aria-label="t('dashboard.weight.add')"
        @click="openWeightSheet"
      >
        <Plus :size="18" aria-hidden="true" />
      </button>
    </header>

    <QuickAddWeightSheet v-if="weightSheetMounted" v-model:open="weightSheetOpen" />

    <section>
      <h2 class="mf-display text-center text-2xl">{{ t('insights.weight.trend') }}</h2>
      <div class="mt-5 grid grid-cols-2 gap-6 px-2">
        <div>
          <p class="text-[0.65rem] font-semibold text-muted-foreground">Average</p>
          <p class="mt-0.5 text-2xl font-light tabular-nums">
            {{ averageWeight === undefined ? '—' : oneDecimal(averageWeight) }}
            <span class="text-xs">kg</span>
          </p>
        </div>
        <div>
          <p class="text-[0.65rem] font-semibold text-muted-foreground">Difference</p>
          <p class="mt-0.5 text-2xl font-light tabular-nums">
            {{ delta === undefined ? '—' : `${delta > 0 ? '+' : ''}${oneDecimal(delta)}` }}
            <span class="text-xs">kg</span>
          </p>
        </div>
      </div>
      <p class="mt-1 px-2 text-[0.62rem] text-muted-foreground">{{ dateRange }}</p>

      <div class="mt-4 rounded-lg border border-border/50 bg-card/40 px-2 py-3">
        <!-- Gridline labels are HTML positioned in percentages of the SVG's own
             user space, the same arrangement as the dashboard's weekly chart:
             `<text>` inside the SVG would scale with it and escape the app's
             type scale. -->
        <div class="relative">
          <ChartSvg :width="chart.width" :height="chart.height" class="text-weight">
            <ChartGrid
              :ticks="chart.gridTicks"
              :from="chart.from"
              :to="chart.to"
              class="text-border/70"
            />
            <ChartLine :points="chart.scale" class="opacity-55 [stroke-width:1.6]" />
            <ChartLine :points="chart.trend" class="[stroke-width:2.4]" />
            <ChartDot v-for="point in chart.trend" :key="point.x" :at="point" :radius="2.3" />
          </ChartSvg>
          <span
            v-for="tick in chart.gridTicks"
            :key="tick.position"
            aria-hidden="true"
            class="pointer-events-none absolute left-0 -translate-y-1/2 pr-1.5 text-right text-[0.55rem] font-semibold text-muted-foreground tabular-nums"
            :style="{
              top: `${(tick.position / chart.height) * 100}%`,
              width: `${(chart.from / chart.width) * 100}%`,
            }"
          >
            {{ tick.label }}
          </span>
          <p
            v-if="chart.trend.length === 0"
            class="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground"
          >
            {{ t('dashboard.weight.building') }}
          </p>
        </div>
        <div class="mt-1 flex justify-between text-[0.58rem] text-muted-foreground">
          <span v-for="day in days" :key="day.day">{{ weekday.format(day.day) }}</span>
        </div>
      </div>

      <div class="mt-3 flex items-center justify-between gap-2">
        <div class="flex rounded-full bg-muted p-1">
          <span
            class="rounded-full bg-foreground px-3 py-1 text-[0.62rem] font-bold text-background"
            >1W</span
          >
          <span class="px-3 py-1 text-[0.62rem] font-bold text-muted-foreground">1M</span>
          <span class="px-3 py-1 text-[0.62rem] font-bold text-muted-foreground">3M</span>
          <span class="px-3 py-1 text-[0.62rem] font-bold text-muted-foreground">All</span>
        </div>
        <span class="mf-chip">Daily</span>
      </div>

      <div class="mt-3 flex gap-4 rounded-lg bg-card px-3 py-3 text-[0.65rem]">
        <span class="flex items-center gap-1.5 text-muted-foreground"
          ><i class="size-2 rounded-full bg-weight/55" />Scale Weight</span
        >
        <span class="flex items-center gap-1.5"
          ><i class="size-2 rounded-full bg-weight" />Trend Weight</span
        >
      </div>
    </section>

    <section class="mt-2">
      <h2 class="mb-3 text-base font-black">Insights & Data</h2>
      <div class="mf-panel divide-y divide-border">
        <div class="flex items-center justify-between px-3.5 py-3">
          <div>
            <p class="text-sm font-semibold">7-day weight change</p>
            <p class="text-[0.65rem] text-muted-foreground">Smoothed trend</p>
          </div>
          <span class="flex items-center gap-1 text-sm font-bold text-weight">
            <TrendingDown v-if="(delta ?? 0) <= 0" :size="15" aria-hidden="true" />
            {{ delta === undefined ? '—' : `${oneDecimal(delta)} kg` }}
          </span>
        </div>
        <div class="flex items-center justify-between px-3.5 py-3">
          <div>
            <p class="text-sm font-semibold">Average intake</p>
            <p class="text-[0.65rem] text-muted-foreground">{{ completeDays }} complete days</p>
          </div>
          <span class="text-sm font-bold tabular-nums">
            {{ averageCalories === undefined ? '—' : n(Math.round(averageCalories)) }} kcal
          </span>
        </div>
      </div>
    </section>

    <p class="px-1 text-[0.68rem] leading-relaxed text-muted-foreground">
      {{ t('insights.note') }}
    </p>
  </div>
</template>
