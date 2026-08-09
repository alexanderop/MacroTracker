/**
 * The maths half of the chart layer: data values in, pixel coordinates out.
 *
 * This is where `d3-scale` and `d3-array` are allowed to live, and the only
 * place. `d3-selection` and `d3-transition` are deliberately not dependencies
 * — the mark components render through Vue's template, so nothing here ever
 * touches the DOM. See docs/charts.md for why that boundary is the whole
 * point of writing our own charts instead of installing a chart library.
 *
 * Everything is a plain function over plain numbers, which makes the geometry
 * unit-testable without mounting anything.
 */
import { extent, ticks } from 'd3-array'
import { scaleBand, scaleLinear } from 'd3-scale'

/** A point already resolved to pixel space, ready for a path generator. */
export interface ChartPoint {
  x: number
  y: number
}

/** A bar already resolved to pixel space. */
export interface ChartBar {
  x: number
  y: number
  width: number
  height: number
}

/** A tick already resolved to pixel space, with its formatted label. */
export interface ChartTick {
  position: number
  label: string
}

/**
 * The drawable rectangle inside an SVG once the axis gutters are removed.
 *
 * Charts are laid out in a fixed user-space coordinate system and scaled to
 * the element by `viewBox` + `preserveAspectRatio`, so nothing here needs a
 * ResizeObserver. That is a deliberate trade: it costs one degree of freedom
 * (stroke widths scale with the card) and buys the whole render staying a
 * pure function of the data.
 */
export interface Plot {
  width: number
  height: number
  left: number
  top: number
  right: number
  bottom: number
}

export interface PlotOptions {
  width: number
  height: number
  padding?: Partial<Pick<Plot, 'left' | 'top' | 'right' | 'bottom'>>
}

export function plot({ width, height, padding }: PlotOptions): Plot {
  const left = padding?.left ?? 0
  const top = padding?.top ?? 0
  const right = padding?.right ?? 0
  const bottom = padding?.bottom ?? 0
  return {
    width: Math.max(0, width - left - right),
    height: Math.max(0, height - top - bottom),
    left,
    top,
    right,
    bottom,
  }
}

export interface LinearScaleOptions {
  /** Extend the domain to round values, so ticks land on readable numbers. */
  nice?: boolean
  /** Keep zero in the domain even when the data sits far away from it. */
  zero?: boolean
}

export interface LinearScale {
  (value: number): number
  domain: [number, number]
  ticks: (count: number, format: (value: number) => string) => ChartTick[]
}

/**
 * A continuous scale over `values`, mapping the data extent onto `range`.
 *
 * `range` is given in the caller's orientation: for a y axis that means
 * `[bottom, top]`, since SVG's y grows downward and a chart's values grow
 * upward. Passing it that way round keeps the inversion at the one call site
 * that knows about it rather than hiding it in here.
 *
 * A flat series (every value identical, including a series of all zeroes) has
 * a zero-width domain, which `d3-scale` maps entirely to `range[0]`. That is
 * the correct degenerate answer but a bad-looking one, so it is padded to a
 * unit domain and the line renders through the middle.
 */
export function linearScale(
  values: readonly number[],
  range: [number, number],
  options?: LinearScaleOptions,
): LinearScale {
  const [dataMin = 0, dataMax = 0] = extent(values)
  let min = options?.zero ? Math.min(0, dataMin) : dataMin
  let max = options?.zero ? Math.max(0, dataMax) : dataMax

  if (min === max) {
    min -= 0.5
    max += 0.5
  }

  const scale = scaleLinear().domain([min, max]).range(range)
  if (options?.nice) scale.nice()

  const scaled = (value: number): number => scale(value)
  scaled.domain = scale.domain() as [number, number]
  scaled.ticks = (count: number, format: (value: number) => string): ChartTick[] => {
    const [low, high] = scaled.domain
    return ticks(low, high, count).map((value) => ({
      position: scale(value),
      label: format(value),
    }))
  }
  return scaled
}

export interface BandScale {
  (index: number): number
  bandwidth: number
  /** Centre of the band, which is where a point mark or label belongs. */
  center: (index: number) => number
}

/**
 * A discrete scale over `count` evenly spaced slots — one per bar.
 *
 * `padding` is the fraction of each slot left empty, so `0.3` gives bars that
 * occupy 70% of their slot. Indices are used as the domain rather than labels
 * because the label is a presentation concern that belongs to the axis.
 */
export function bandScale(count: number, range: [number, number], padding = 0.3): BandScale {
  const scale = scaleBand<number>()
    .domain(Array.from({ length: count }, (_, index) => index))
    .range(range)
    .padding(padding)

  const scaled = (index: number): number => scale(index) ?? range[0]
  scaled.bandwidth = scale.bandwidth()
  scaled.center = (index: number): number => scaled(index) + scaled.bandwidth / 2
  return scaled
}
