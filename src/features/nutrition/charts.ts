/**
 * Chart geometry for the dashboard — domain values in, pixel marks out.
 *
 * This sits between `domain.ts` (which knows what a calorie is) and
 * `@/lib/chartScale` (which knows how to map a number to a pixel), and it is where
 * the decisions that make a chart readable live: what the y domain is, whether
 * zero is in it, how much room the target rule needs. Keeping it in plain
 * functions rather than inside the view means those decisions are unit-tested
 * against real numbers instead of asserted against a screenshot.
 */
import {
  bandScale,
  linearScale,
  plot,
  type ChartBar,
  type ChartPoint,
  type ChartTick,
} from '@/lib/chartScale'
import { DAILY_TARGETS } from './domain'

/** User-space size of the weekly calorie chart. Sets its aspect ratio. */
export const WEEK_CHART = { width: 240, height: 96 } as const

/** User-space size of the sparklines in the insight cards. */
export const SPARK_CHART = { width: 120, height: 34 } as const

/** User-space size of the full-width weight chart on the insights screen. */
const WEIGHT_CHART = { width: 280, height: 96 } as const

export interface WeekChart {
  width: number
  height: number
  /** Bars for days at or under the calorie target. */
  under: ChartBar[]
  /** Bars for days over it — drawn separately so they can be tinted apart. */
  over: ChartBar[]
  /** Pixel y of the daily calorie target. */
  targetY: number
  gridTicks: ChartTick[]
  from: number
  to: number
  /** Pixel x of each column's centre, for aligning the day labels. */
  centers: number[]
}

/**
 * Seven calorie columns against the daily target.
 *
 * The y domain is forced to include both zero and the target, so the rule is
 * always on screen and the bars are always read against it — a week spent
 * under target would otherwise auto-scale until the rule fell off the top and
 * every day looked full. It is also `nice()`d, which is what makes the
 * gridline labels land on round numbers.
 *
 * Over-target days come back as a separate array rather than carrying a colour
 * or a flag: the caller renders two `<ChartBars>` and tints each with a
 * Tailwind class, so the palette stays in one place.
 */
export function weekCalorieChart(
  calories: readonly number[],
  target: number = DAILY_TARGETS.calories,
  formatTick: (value: number) => string = String,
): WeekChart {
  const { width, height } = WEEK_CHART
  // The left gutter is where the gridline labels go. They are HTML rather than
  // `<text>` (see ChartGrid), but the plot still has to leave room for them or
  // they would sit on top of the first bar.
  const area = plot({ width, height, padding: { left: 26, top: 6, bottom: 2 } })

  const y = linearScale([0, target, ...calories], [area.top + area.height, area.top], {
    zero: true,
    nice: true,
  })
  const x = bandScale(calories.length, [area.left, area.left + area.width], 0.34)
  const baseline = y(0)

  const bars = calories.map<ChartBar>((value, index) => {
    const top = y(value)
    return { x: x(index), y: top, width: x.bandwidth, height: Math.max(0, baseline - top) }
  })

  return {
    width,
    height,
    under: bars.filter((_, index) => (calories[index] ?? 0) <= target),
    over: bars.filter((_, index) => (calories[index] ?? 0) > target),
    targetY: y(target),
    // Zero sits on the baseline where the bars already start, so drawing a
    // gridline there is redundant ink. The topmost tick is dropped too when it
    // lands on the target, since the dashed rule already marks that value and
    // the two labels would overprint.
    gridTicks: y
      .ticks(3, formatTick)
      .filter((tick) => tick.position !== baseline && tick.position !== y(target)),
    from: area.left,
    to: area.left + area.width,
    centers: calories.map((_, index) => x.center(index)),
  }
}

export interface WeightChart {
  width: number
  height: number
  /** The raw scale readings — the noisy series, drawn underneath. */
  scale: ChartPoint[]
  /** The smoothed trend, drawn on top. */
  trend: ChartPoint[]
  gridTicks: ChartTick[]
  from: number
  to: number
}

/**
 * Scale readings and their smoothed trend on one frame.
 *
 * Both series share a single y scale built from both — they are the same
 * quantity, and scaling them apart would let the trend line cross above the
 * readings it is smoothing. Zero is deliberately out of the domain for the same
 * reason as `sparkline`: a body weight charted from zero is a flat line.
 *
 * Fewer than two readings cannot describe a trend, so both series come back
 * empty and the caller shows its own placeholder. Inventing a plausible curve
 * for an empty account would make the one screen whose job is telling the user
 * whether they are losing weight the one screen that lies.
 */
export function weightTrendChart(
  scaleValues: readonly number[],
  trendValues: readonly number[],
  formatTick: (value: number) => string = String,
): WeightChart {
  const { width, height } = WEIGHT_CHART
  // Left gutter for the gridline labels, and enough top/bottom air that the
  // end-of-series dot is not clipped by the frame.
  const area = plot({ width, height, padding: { left: 30, top: 6, bottom: 6 } })
  const empty = { width, height, scale: [], trend: [], gridTicks: [], from: area.left, to: width }

  if (scaleValues.length < 2 && trendValues.length < 2) return empty

  const y = linearScale([...scaleValues, ...trendValues], [area.top + area.height, area.top], {
    nice: true,
  })
  const along = (values: readonly number[]): ChartPoint[] => {
    if (values.length < 2) return []
    const step = area.width / (values.length - 1)
    return values.map<ChartPoint>((value, index) => ({
      x: area.left + index * step,
      y: y(value),
    }))
  }

  return {
    width,
    height,
    scale: along(scaleValues),
    trend: along(trendValues),
    gridTicks: y.ticks(3, formatTick),
    from: area.left,
    to: area.left + area.width,
  }
}

export interface Sparkline {
  width: number
  height: number
  points: ChartPoint[]
  last: ChartPoint | undefined
  baseline: number
}

/**
 * A sparkline over `values`, evenly spaced along x.
 *
 * Zero is deliberately *not* forced into the domain: a weight series that
 * moves between 80 and 83 kg would otherwise render as a flat line at the top
 * of a chart that is 96% empty. The domain is `nice()`d so the curve keeps a
 * little air above and below rather than touching the frame.
 *
 * Fewer than two values cannot describe a trend, so the result is empty and
 * the caller shows its own placeholder instead of a misleading flat line.
 */
export function sparkline(values: readonly number[]): Sparkline {
  const { width, height } = SPARK_CHART
  const area = plot({ width, height, padding: { top: 3, bottom: 3 } })

  if (values.length < 2) {
    return { width, height, points: [], last: undefined, baseline: area.top + area.height }
  }

  const y = linearScale(values, [area.top + area.height, area.top], { nice: true })
  const step = area.width / (values.length - 1)
  const points = values.map<ChartPoint>((value, index) => ({
    x: area.left + index * step,
    y: y(value),
  }))

  return { width, height, points, last: points.at(-1), baseline: height }
}
