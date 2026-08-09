<script setup lang="ts">
import { AsyncResult, useAtomValue } from '@effect/atom-vue'
import { ChevronRight, Scale, TrendingUp, Utensils } from '@lucide/vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { RouteNames } from '@/router'
import {
  ChartArea,
  ChartBars,
  ChartDot,
  ChartGrid,
  ChartLine,
  ChartRule,
  ChartSvg,
} from '@/components/ui/chart'
import { foodEntriesAtom, weightEntriesAtom } from '@/features/nutrition/atoms'
import { sparkline, weekCalorieChart } from '@/features/nutrition/charts'
import {
  DAILY_TARGETS,
  averageIntake,
  dailyTotals,
  entriesForDay,
  loggedDays,
  percent,
  trendWeights,
  weightDelta,
} from '@/features/nutrition/domain'

const { t, n, locale } = useI18n()
const foodResult = useAtomValue(() => foodEntriesAtom)
const weightResult = useAtomValue(() => weightEntriesAtom)
const food = computed(() => AsyncResult.getOrElse(foodResult.value, () => []))
const weights = computed(() => AsyncResult.getOrElse(weightResult.value, () => []))

// The week ends today, so its last day is today's totals — no second pass over
// the food history to compute the same four numbers.
const week = computed(() => dailyTotals(food.value, Date.now()))
const totals = computed(() => week.value.at(-1)!)
const todayEntries = computed(() => entriesForDay(food.value, Date.now()))
const calorieBalance = computed(() => DAILY_TARGETS.calories - totals.value.calories)

const formattedDate = computed(() =>
  new Intl.DateTimeFormat(locale.value, { month: 'short', day: 'numeric' }).format(new Date()),
)
const integer = (value: number): string => n(Math.round(value))

/**
 * The four macros as one list rather than four near-identical blocks. The
 * colour is a Tailwind class per macro because the tokens (`--protein`,
 * `--carbs`, …) are already defined that way in style.css.
 */
const macros = computed(() => [
  {
    key: 'calories',
    label: t('dashboard.macros.calories'),
    value: integer(totals.value.calories),
    fill: percent(totals.value.calories, DAILY_TARGETS.calories),
    text: 'text-primary',
    bar: 'bg-primary',
  },
  {
    key: 'protein',
    label: t('dashboard.macros.protein'),
    value: `${integer(totals.value.protein)}g`,
    fill: percent(totals.value.protein, DAILY_TARGETS.protein),
    text: 'text-protein',
    bar: 'bg-protein',
  },
  {
    key: 'fat',
    label: t('dashboard.macros.fat'),
    value: `${integer(totals.value.fat)}g`,
    fill: percent(totals.value.fat, DAILY_TARGETS.fat),
    text: 'text-fat',
    bar: 'bg-fat',
  },
  {
    key: 'carbs',
    label: t('dashboard.macros.carbs'),
    value: `${integer(totals.value.carbs)}g`,
    fill: percent(totals.value.carbs, DAILY_TARGETS.carbs),
    text: 'text-carbs',
    bar: 'bg-carbs',
  },
])

// One formatter per locale rather than one per column: the constructor is the
// expensive half of `Intl.DateTimeFormat`, `format` is cheap.
const weekDays = computed(() => {
  const weekday = new Intl.DateTimeFormat(locale.value, { weekday: 'narrow' })
  return week.value.map((day) => ({ day: day.day, label: weekday.format(day.day) }))
})
const weekChart = computed(() =>
  weekCalorieChart(
    week.value.map((day) => day.calories),
    DAILY_TARGETS.calories,
    integer,
  ),
)
const complete = computed(() => loggedDays(week.value))
const intakeSpark = computed(() => sparkline(complete.value.map((day) => day.calories)))
const average = computed(() => averageIntake(week.value))

// The atom returns weights already ascending by `loggedAt`, so the latest is
// simply the last — sorting a second time here would copy the whole history.
const weightSeries = computed(() => trendWeights(weights.value))
const weightSpark = computed(() => sparkline(weightSeries.value))
const latestWeight = computed(() => weights.value.at(-1))
const formattedDelta = computed(() => {
  const delta = weightDelta(weightSeries.value)
  if (delta === undefined) return t('dashboard.weight.building')
  return `${delta > 0 ? '+' : ''}${n(Number(delta.toFixed(1)))} kg`
})
</script>

<template>
  <div class="mf-page">
    <header class="flex items-center justify-between">
      <h1 class="mf-title">{{ t('dashboard.title') }}</h1>
      <div class="mf-chip" :aria-label="t('dashboard.selectedDate')">{{ formattedDate }}</div>
    </header>

    <!-- Today: the one number a glance is actually looking for. -->
    <section class="mf-panel px-4 py-4" :aria-label="t('dashboard.today.label')">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-xs font-semibold text-muted-foreground">
            {{ t('dashboard.today.label') }}
          </p>
          <p class="mt-1 text-3xl font-black tracking-tight tabular-nums">
            {{
              calorieBalance >= 0
                ? t('dashboard.today.remaining', { calories: integer(calorieBalance) })
                : t('dashboard.today.over', { calories: integer(-calorieBalance) })
            }}
          </p>
          <p class="mt-1 text-[0.7rem] text-muted-foreground tabular-nums">
            {{
              t('dashboard.today.consumed', {
                consumed: integer(totals.calories),
                target: integer(DAILY_TARGETS.calories),
              })
            }}
          </p>
        </div>
        <RouterLink :to="{ name: RouteNames.foodLog }" class="mf-chip shrink-0 whitespace-nowrap">
          {{ t('dashboard.today.foodLog') }}
          <ChevronRight :size="14" aria-hidden="true" />
        </RouterLink>
      </div>

      <ul class="mt-4 grid grid-cols-4 gap-2.5">
        <li v-for="macro in macros" :key="macro.key">
          <p class="text-sm font-bold tabular-nums">{{ macro.value }}</p>
          <p class="text-[0.55rem] font-bold uppercase tracking-wide" :class="macro.text">
            {{ macro.label }}
          </p>
          <div class="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
            <div
              class="h-full rounded-full transition-[width]"
              :class="macro.bar"
              :style="{ width: `${macro.fill}%` }"
            />
          </div>
        </li>
      </ul>
    </section>

    <!-- The week, as calories against the target rule. -->
    <section class="mf-panel" :aria-label="t('dashboard.energy.title')">
      <div class="flex items-start justify-between gap-3 border-b mf-hairline px-4 py-3">
        <div>
          <h2 class="text-sm font-bold">{{ t('dashboard.energy.title') }}</h2>
          <p class="mt-0.5 text-[0.68rem] text-muted-foreground">
            {{ t('dashboard.energy.subtitle') }}
          </p>
        </div>
        <span class="mf-chip shrink-0 whitespace-nowrap text-[0.65rem]">
          {{ t('dashboard.energy.target', { calories: integer(DAILY_TARGETS.calories) }) }}
        </span>
      </div>

      <div class="px-4 pb-3 pt-3">
        <!-- Both label tracks are HTML positioned in percentages of the SVG's
             own user space, which is what keeps them pinned to the gridlines
             and columns as the frame scales to the card. `<text>` inside the
             SVG would scale with it and escape the app's type scale. -->
        <div class="relative">
          <ChartSvg :width="weekChart.width" :height="weekChart.height">
            <ChartGrid
              :ticks="weekChart.gridTicks"
              :from="weekChart.from"
              :to="weekChart.to"
              class="text-border/50"
            />
            <ChartBars :bars="weekChart.under" class="text-primary/40" />
            <ChartBars :bars="weekChart.over" class="text-primary" />
            <!-- Outranks the gridlines deliberately: the gridlines are a
                 background scale, the target is the thing being compared to. -->
            <ChartRule
              :y="weekChart.targetY"
              :from="weekChart.from"
              :to="weekChart.to"
              class="text-foreground/75 [stroke-width:1.5]"
            />
          </ChartSvg>
          <span
            v-for="tick in weekChart.gridTicks"
            :key="tick.position"
            aria-hidden="true"
            class="pointer-events-none absolute left-0 -translate-y-1/2 pr-1.5 text-right text-[0.55rem] font-semibold text-muted-foreground tabular-nums"
            :style="{
              top: `${(tick.position / weekChart.height) * 100}%`,
              width: `${(weekChart.from / weekChart.width) * 100}%`,
            }"
          >
            {{ tick.label }}
          </span>
        </div>

        <ul class="relative mt-1.5 h-3">
          <li
            v-for="(day, index) in weekDays"
            :key="day.day"
            class="absolute -translate-x-1/2 text-[0.6rem] font-bold text-muted-foreground"
            :style="{ left: `${((weekChart.centers[index] ?? 0) / weekChart.width) * 100}%` }"
          >
            {{ day.label }}
          </li>
        </ul>
      </div>
    </section>

    <section>
      <h2 class="mb-3 px-0.5 text-base font-black">{{ t('dashboard.insights.title') }}</h2>
      <div class="grid grid-cols-2 gap-3">
        <div class="mf-panel flex min-h-36 flex-col p-3.5">
          <div
            class="flex size-8 items-center justify-center rounded-full bg-primary/15 text-primary"
          >
            <TrendingUp :size="16" aria-hidden="true" />
          </div>
          <p class="mt-4 text-[0.68rem] font-semibold text-muted-foreground">
            {{ t('dashboard.insights.average.label') }}
          </p>
          <strong v-if="average !== undefined" class="mt-0.5 block text-xl tabular-nums">
            {{ integer(average) }}
          </strong>
          <strong v-else class="mt-0.5 block text-sm">
            {{ t('dashboard.insights.average.empty') }}
          </strong>
          <span class="text-[0.6rem] text-muted-foreground">
            {{ t('dashboard.insights.average.unit') }}
          </span>
          <ChartSvg
            :width="intakeSpark.width"
            :height="intakeSpark.height"
            class="mt-auto pt-2 text-primary"
          >
            <ChartArea :points="intakeSpark.points" :baseline="intakeSpark.baseline" />
            <ChartLine :points="intakeSpark.points" />
            <ChartDot v-if="intakeSpark.last" :at="intakeSpark.last" />
          </ChartSvg>
        </div>

        <RouterLink
          :to="{ name: RouteNames.insights }"
          class="mf-panel flex min-h-36 flex-col p-3.5"
          :aria-label="t('dashboard.weight.open')"
        >
          <div class="flex items-center justify-between">
            <div
              class="flex size-8 items-center justify-center rounded-full bg-weight/15 text-weight"
            >
              <Scale :size="16" aria-hidden="true" />
            </div>
            <ChevronRight :size="15" class="text-muted-foreground" aria-hidden="true" />
          </div>
          <p class="mt-4 text-[0.68rem] font-semibold text-muted-foreground">
            {{ t('dashboard.weight.label') }}
          </p>
          <strong v-if="latestWeight" class="mt-0.5 block text-xl tabular-nums">
            {{ n(Number(latestWeight.kilograms.toFixed(1))) }} <span class="text-xs">kg</span>
          </strong>
          <strong v-else class="mt-0.5 block text-sm">{{ t('dashboard.weight.add') }}</strong>
          <span class="text-[0.6rem] text-muted-foreground tabular-nums">{{ formattedDelta }}</span>
          <ChartSvg
            :width="weightSpark.width"
            :height="weightSpark.height"
            class="mt-auto pt-2 text-weight"
          >
            <ChartArea :points="weightSpark.points" :baseline="weightSpark.baseline" />
            <ChartLine :points="weightSpark.points" />
            <ChartDot v-if="weightSpark.last" :at="weightSpark.last" />
          </ChartSvg>
        </RouterLink>
      </div>
    </section>

    <section>
      <h2 class="mb-3 px-0.5 text-base font-black">{{ t('dashboard.habits.title') }}</h2>
      <div class="mf-panel divide-y divide-border">
        <div class="flex items-center gap-3 px-3.5 py-3">
          <div class="flex size-9 items-center justify-center rounded-lg bg-carbs/15 text-carbs">
            <Utensils :size="17" aria-hidden="true" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-bold">{{ t('dashboard.habits.nutrition') }}</p>
            <p class="text-[0.68rem] text-muted-foreground">
              {{ t('dashboard.habits.logged', { count: complete.length, total: week.length }) }}
            </p>
          </div>
          <div class="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
            <div
              class="h-full rounded-full bg-carbs transition-[width]"
              :style="{ width: `${percent(complete.length, week.length)}%` }"
            />
          </div>
        </div>
      </div>
    </section>

    <section
      v-if="todayEntries.length === 0"
      class="rounded-xl border border-dashed border-primary/40 bg-primary/5 px-4 py-3.5"
    >
      <h2 class="text-sm font-bold">{{ t('dashboard.empty.title') }}</h2>
      <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
        {{ t('dashboard.empty.body') }}
      </p>
    </section>
  </div>
</template>
