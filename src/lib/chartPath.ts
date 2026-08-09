/**
 * Path strings that `d3-shape` does not generate.
 *
 * `roundedRectPath` is adapted from unovis (`packages/ts/src/utils/path.ts`),
 * which solves the awkward part: a bar with only its *leading* corners
 * rounded, so a column growing out of a baseline keeps a flat foot. The trick
 * is that an unrounded corner still emits an arc — of radius zero — followed
 * by the straight `h`/`v` pair that fills the gap it would have cut. That
 * keeps the command sequence identical for all sixteen corner combinations,
 * which is what makes the path interpolable if it is ever animated.
 */
export interface RoundedRectOptions {
  x: number
  y: number
  width: number
  height: number
  radius: number
  topLeft?: boolean
  topRight?: boolean
  bottomLeft?: boolean
  bottomRight?: boolean
}

export function roundedRectPath({
  x,
  y,
  width,
  height,
  radius,
  topLeft = false,
  topRight = false,
  bottomLeft = false,
  bottomRight = false,
}: RoundedRectOptions): string {
  // A radius past half the shorter side would make opposite arcs overlap and
  // fold the outline inside out.
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))

  // For each corner: the arc radius when rounded, and the straight fill when
  // not. Exactly one of the two is non-zero.
  const arc = (rounded: boolean): number => (rounded ? r : 0)
  const fill = (rounded: boolean): number => (rounded ? 0 : r)

  const tr = arc(topRight)
  const trFill = fill(topRight)
  const br = arc(bottomRight)
  const brFill = fill(bottomRight)
  const bl = arc(bottomLeft)
  const blFill = fill(bottomLeft)
  const tl = arc(topLeft)
  const tlFill = fill(topLeft)

  return (
    `M${x + r},${y}` +
    `h${width - 2 * r}` +
    `a${tr},${tr} 0 0 1 ${tr},${tr}h${trFill}v${trFill}` +
    `v${height - 2 * r}` +
    `a${br},${br} 0 0 1 ${-br},${br}v${brFill}h${-brFill}` +
    `h${2 * r - width}` +
    `a${bl},${bl} 0 0 1 ${-bl},${-bl}h${-blFill}v${-blFill}` +
    `v${2 * r - height}` +
    `a${tl},${tl} 0 0 1 ${tl},${-tl}v${-tlFill}h${tlFill}` +
    'z'
  )
}
