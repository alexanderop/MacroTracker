import { describe, expect, it } from 'vitest'
import { roundedRectPath } from '@/lib/chartPath'
import { bandScale, linearScale, plot } from '@/lib/chartScale'

describe('plot', () => {
  it('removes the gutters from the drawable area', () => {
    expect(plot({ width: 100, height: 50, padding: { left: 20, top: 5, bottom: 5 } })).toEqual({
      width: 80,
      height: 40,
      left: 20,
      top: 5,
      right: 0,
      bottom: 5,
    })
  })

  it('never reports a negative area when the padding exceeds the frame', () => {
    const area = plot({ width: 10, height: 10, padding: { left: 30, right: 30 } })
    expect(area.width).toBe(0)
  })
})

describe('linearScale', () => {
  it('maps the data extent onto the range', () => {
    const y = linearScale([0, 10], [100, 0])
    expect(y(0)).toBe(100)
    expect(y(10)).toBe(0)
    expect(y(5)).toBe(50)
  })

  it('leaves zero out of the domain unless asked, so a narrow series fills the frame', () => {
    const y = linearScale([80, 83], [100, 0])
    expect(y.domain).toEqual([80, 83])
    expect(y(80)).toBe(100)
  })

  it('includes zero on request, so bars are read against a real baseline', () => {
    expect(linearScale([1800, 2100], [100, 0], { zero: true }).domain[0]).toBe(0)
  })

  /**
   * The degenerate case that a naive scale renders as a line pinned to one
   * edge: every value identical gives a zero-width domain, which d3 maps
   * entirely onto `range[0]`.
   */
  it('pads a flat series so it draws through the middle instead of along an edge', () => {
    const y = linearScale([5, 5, 5], [100, 0])
    expect(y(5)).toBe(50)
  })

  it('pads an all-zero series the same way rather than dividing by zero', () => {
    expect(Number.isFinite(linearScale([0, 0], [100, 0])(0))).toBe(true)
  })

  it('rounds the domain outwards when nice, so ticks land on readable numbers', () => {
    const y = linearScale([0, 1873], [100, 0], { zero: true, nice: true })
    expect(y.domain[1]).toBe(2000)
  })

  it('returns ticks already in pixel space, with formatted labels', () => {
    const y = linearScale([0, 100], [100, 0])
    const ticks = y.ticks(2, (value) => `${value}kcal`)

    expect(ticks.map((tick) => tick.label)).toContain('50kcal')
    expect(ticks.find((tick) => tick.label === '50kcal')?.position).toBe(50)
  })
})

describe('bandScale', () => {
  it('spaces one slot per index across the range', () => {
    const x = bandScale(4, [0, 100], 0)
    expect(x.bandwidth).toBe(25)
    expect(x(0)).toBe(0)
    expect(x(3)).toBe(75)
  })

  /**
   * `padding()` sets d3's inner *and* outer padding, so the gaps between bars
   * and the gaps at each end are the same fraction of a step. With two bands
   * at 0.5 that is a step of 100 / (2 - 0.5 + 2 × 0.5) = 40, half of it bar.
   */
  it('leaves the padding fraction empty between the bars and at both ends', () => {
    const x = bandScale(2, [0, 100], 0.5)
    expect(x.bandwidth).toBe(20)
    expect(x(0)).toBe(20)
  })

  it('centres a label or point mark inside its slot', () => {
    const x = bandScale(2, [0, 100], 0)
    expect(x.center(0)).toBe(25)
    expect(x.center(1)).toBe(75)
  })

  it('starts at the range for an index outside the domain rather than returning NaN', () => {
    expect(Number.isFinite(bandScale(3, [10, 100])(9))).toBe(true)
  })
})

describe('roundedRectPath', () => {
  it('emits a closed path anchored at the requested corner', () => {
    const d = roundedRectPath({ x: 5, y: 10, width: 20, height: 30, radius: 0 })
    expect(d.startsWith('M5,10')).toBe(true)
    expect(d.endsWith('z')).toBe(true)
  })

  /**
   * The reason a zero-radius corner still emits an `a0,0` arc: the command
   * sequence has to be identical for every corner combination, or two paths
   * could not be interpolated into one another.
   */
  it('keeps the same command sequence whichever corners are rounded', () => {
    const commands = (d: string): string => d.replaceAll(/[\d.-]+/g, '')
    const flat = roundedRectPath({ x: 0, y: 0, width: 10, height: 10, radius: 2 })
    const topped = roundedRectPath({
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      radius: 2,
      topLeft: true,
      topRight: true,
    })

    expect(commands(topped)).toBe(commands(flat))
  })

  it('caps the radius at half the shorter side so the outline cannot fold over', () => {
    const squat = roundedRectPath({
      x: 0,
      y: 0,
      width: 40,
      height: 3,
      radius: 8,
      topLeft: true,
      topRight: true,
    })

    // Capped to height / 2 = 1.5, so the top edge is 40 - 2 * 1.5 = 37 long.
    expect(squat).toContain('M1.5,0h37')
  })
})
