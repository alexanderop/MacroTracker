import { describe, expect, it } from 'vitest'
import {
  SPARK_CHART,
  WEEK_CHART,
  sparkline,
  weekCalorieChart,
  weightTrendChart,
} from '@/features/nutrition/charts'

describe('weekCalorieChart', () => {
  const week = [2000, 2400, 1800, 2600, 0, 2200, 2100]

  it('draws one column per day', () => {
    const chart = weekCalorieChart(week, 2400)
    expect(chart.under.length + chart.over.length).toBe(7)
  })

  it('splits the days that beat the target from the ones that did not', () => {
    const chart = weekCalorieChart(week, 2400)
    // Only the 2600 day is over; 2400 exactly is not.
    expect(chart.over).toHaveLength(1)
    expect(chart.under).toHaveLength(6)
  })

  /**
   * The failure this guards is subtle and was the original chart's whole
   * problem: if the domain were driven by the data alone, a week spent under
   * target would auto-scale until the busiest day filled the frame and every
   * day looked equally full. Pinning the target inside the domain is what
   * makes the columns mean something.
   */
  it('keeps the target rule on screen even when every day is far below it', () => {
    const chart = weekCalorieChart([300, 250, 400, 200, 350, 300, 280], 2400)
    expect(chart.targetY).toBeGreaterThanOrEqual(0)
    expect(chart.targetY).toBeLessThanOrEqual(WEEK_CHART.height)
  })

  it('keeps the target rule on screen when every day is far above it', () => {
    const chart = weekCalorieChart([9000, 9500, 9200, 9100, 9300, 9400, 9600], 2400)
    expect(chart.targetY).toBeLessThanOrEqual(WEEK_CHART.height)
    expect(chart.targetY).toBeGreaterThanOrEqual(0)
  })

  it('gives a day with nothing logged no column at all rather than a stub', () => {
    const chart = weekCalorieChart([0, 0, 0, 0, 0, 0, 0], 2400)
    expect([...chart.under, ...chart.over].every((bar) => bar.height === 0)).toBe(true)
  })

  it('leaves room for the axis labels before the first column', () => {
    const chart = weekCalorieChart(week, 2400)
    expect(chart.from).toBeGreaterThan(0)
    expect(Math.min(...chart.under.map((bar) => bar.x))).toBeGreaterThanOrEqual(chart.from)
  })

  it('centres one label position per column, in order', () => {
    const chart = weekCalorieChart(week, 2400)
    expect(chart.centers).toHaveLength(7)
    expect(chart.centers).toEqual([...chart.centers].toSorted((a, b) => a - b))
  })

  it('does not label the baseline or double-label the target', () => {
    const chart = weekCalorieChart(week, 2400)
    const baseline = Math.max(...[...chart.under, ...chart.over].map((bar) => bar.y + bar.height))

    expect(chart.gridTicks.some((tick) => tick.position === baseline)).toBe(false)
    expect(chart.gridTicks.some((tick) => tick.position === chart.targetY)).toBe(false)
  })

  it('formats tick labels through the caller, so they follow the locale', () => {
    const chart = weekCalorieChart(week, 2400, (value) => `#${value}`)
    expect(chart.gridTicks.every((tick) => tick.label.startsWith('#'))).toBe(true)
  })
})

describe('sparkline', () => {
  it('spreads the points evenly across the frame', () => {
    const spark = sparkline([1, 2, 3])
    expect(spark.points).toHaveLength(3)
    expect(spark.points[0]!.x).toBe(0)
    expect(spark.points.at(-1)!.x).toBe(SPARK_CHART.width)
  })

  it('reports the latest point, which is where the marker goes', () => {
    const spark = sparkline([1, 2, 3])
    expect(spark.last).toEqual(spark.points.at(-1))
  })

  /**
   * A single reading is a dot, not a trend. Returning nothing lets the card
   * show its own "build your trend" copy instead of a flat line that implies
   * a week of unchanged weight.
   */
  it('draws nothing from fewer than two readings', () => {
    expect(sparkline([80]).points).toEqual([])
    expect(sparkline([]).last).toBeUndefined()
  })

  it('fills the frame for a narrow series rather than flattening it', () => {
    const spark = sparkline([80.1, 80.4, 80.2, 79.9])
    const ys = spark.points.map((point) => point.y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(SPARK_CHART.height / 3)
  })

  it('stays inside the frame', () => {
    const spark = sparkline([0, 1000, 500, 2000])
    expect(spark.points.every((point) => point.y >= 0 && point.y <= SPARK_CHART.height)).toBe(true)
  })
})

describe('weightTrendChart', () => {
  const scale = [80.4, 80.1, 80.6, 79.8]
  const trend = [80.4, 80.3, 80.4, 80.2]

  it('puts both series on one scale, so the trend reads against the readings', () => {
    const chart = weightTrendChart(scale, trend)
    const ys = [...chart.scale, ...chart.trend].map((point) => point.y)
    // A shared domain means the highest reading is the topmost mark overall.
    const highest = chart.scale[2]!
    expect(highest.y).toBe(Math.min(...ys))
  })

  it('spans both series across the same x range', () => {
    const chart = weightTrendChart(scale, trend)
    expect(chart.scale[0]!.x).toBe(chart.trend[0]!.x)
    expect(chart.scale.at(-1)!.x).toBe(chart.trend.at(-1)!.x)
    expect(chart.scale.at(-1)!.x).toBe(chart.to)
  })

  /**
   * The insights screen exists to tell the user whether they are losing
   * weight. Drawing a curve for an account with no readings would make it the
   * one screen that lies, so it draws nothing and the caller says so.
   */
  it('draws nothing from fewer than two readings', () => {
    const chart = weightTrendChart([80], [80])
    expect(chart.scale).toEqual([])
    expect(chart.trend).toEqual([])
    expect(chart.gridTicks).toEqual([])
  })

  it('stays inside the frame', () => {
    const chart = weightTrendChart(scale, trend)
    const marks = [...chart.scale, ...chart.trend]
    expect(marks.every((point) => point.y >= 0 && point.y <= chart.height)).toBe(true)
  })

  it('formats tick labels through the caller, so they follow the locale', () => {
    const chart = weightTrendChart(scale, trend, (value) => `#${value}`)
    expect(chart.gridTicks.every((tick) => tick.label.startsWith('#'))).toBe(true)
  })
})
