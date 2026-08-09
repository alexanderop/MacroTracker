---
type: Convention
title: Charts
description: Why this app draws its own charts on top of d3's maths instead of installing a chart library, and the split between the geometry in src/lib and the marks in src/components/ui/chart.
tags: [ui, charts, d3, svg, visualization]
status: stable
sources:
  - resource: https://github.com/f5/unovis
    id: unovis
    title: unovis — the chart library this layer is modelled on and deliberately does not depend on
  - resource: https://d3js.org/d3-shape
    id: d3-shape
    title: d3-shape — the path generators
---

# Charts

Charts here are our components, our SVG, our Tailwind classes, using d3 as a
**maths library and nothing else**. Same relationship as
[UI components](ui-components.md) has with Reka: we take the hard part and
own the rendering.

## Vue renders the SVG; d3 only computes numbers

This is the whole rule, and it is the one thing to check in review.

Every chart library worth looking at — unovis included — is built the other
way round. unovis's Vue wrapper renders literally this:

```vue
<!-- packages/vue/src/components/line/index.vue, upstream -->
<template>
  <div data-vis-component />
</template>
```

…and then `d3-selection` builds the entire subtree imperatively inside it,
with `selectAll().data().enter().merge().exit()` and `d3-transition` tweening
attributes. It is a retained-mode rendering engine parked inside a Vue
component. That approach is coherent, and it is wrong for this codebase:

- Vue devtools sees an empty div, so does anything else that walks the tree.
- Nothing carries a `data-slot`, so the [STATE lever](ui-components.md) does
  not exist and a parent cannot target a part.
- The a11y and visual tiers assert against rendered markup. Markup Vue never
  produced is markup those tests cannot describe.
- Styling arrives as `.attr('stroke', …)` from a config object, not as
  Tailwind classes resolving our tokens, so dark mode needs a second code path.

So `d3-selection` and `d3-transition` are **not dependencies and must not
become ones**. If a change needs them, the change is being made in the wrong
layer.

## The two halves

| Where | What | Depends on |
| --- | --- | --- |
| `src/lib/chartScale.ts` | `plot()`, `linearScale()`, `bandScale()` — values to pixels, and ticks | `d3-scale`, `d3-array` |
| `src/lib/chartPath.ts` | `roundedRectPath()` — the one path d3 does not generate | nothing |
| `src/components/ui/chart/*.vue` | The marks: `ChartSvg`, `ChartLine`, `ChartArea`, `ChartBars`, `ChartRule`, `ChartGrid`, `ChartDot` | `d3-shape` |
| A feature's `charts.ts` | Which domain, which target, what to round to — e.g. `src/features/nutrition/charts.ts` | the above |

The geometry lives in `src/lib` rather than behind the
`@/components/ui/chart` barrel for two reasons. It is pure logic, not a
component. And the fast `unit` tier runs **without the Vue plugin**, so
anything reachable from a `.vue` import is unreachable from it — putting the
maths behind the barrel would have forced every geometry test into the slow
browser tier. See [testing strategy](testing-strategy.md).

That split is what makes the interesting decisions testable as plain
functions: `weekCalorieChart` is asserted against real calorie numbers in
`src/__tests__/unit/nutrition/charts.spec.ts`, not against a screenshot.

## Marks take pixels, not data

Every mark component's props are already in the SVG's coordinate space — a
`ChartPoint[]`, a `ChartBar[]`, a `y`. None of them knows what a calorie is,
none accepts an accessor function, and none reads a scale from a provider.

The alternative — passing raw data plus accessors plus a scale config, the
way unovis's `LineConfigInterface` does — is what grows a chart component into
forty props. Composition over configuration applies here exactly as it does to
[dialogs](ui-components.md#composition-over-configuration): the caller
computes the geometry in a `computed`, and the mark draws it.

A practical consequence: to colour bars conditionally, return **two arrays**
and render two `<ChartBars>` with different `class` tints. Do not add a colour
accessor.

## Import curves and scales by name

```ts
import { curveMonotoneX } from 'd3-shape' // yes
import { Curve } from './types/curve' //     no — a barrel of all 18
```

unovis maps all eighteen curve factories into one `Curve` object and all
sixteen scales into one `Scale` object (`packages/ts/src/types/curve.ts`).
It reads nicely and defeats tree-shaking completely: importing one pulls
every one. Named imports are why the whole chart layer costs ~11 kB brotli
rather than the ~40 kB the library ships.

Measured, brotlied, so the trade is explicit next time someone wants a scale:

| Import | Cost |
| --- | --- |
| `d3-shape` — `line`, `area`, two curves, `stack` | 2.4 kB |
| `d3-array` — `ticks`, `extent`, `max` | 0.5 kB |
| `d3-scale` — `scaleBand` | 0.9 kB |
| `d3-scale` — `scaleLinear` | 7.1 kB |
| `d3-scale` — `scaleTime` | 8.7 kB |

`scaleLinear` is expensive because it drags in `d3-interpolate`, `d3-color`
and `d3-format` for generic interpolation and `tickFormat()`. We use neither —
tick labels are formatted by the caller through `vue-i18n`'s `n()`, which is
what keeps them localised. Adding `scaleTime` for a date axis would cost more
than every other chart import combined; space points evenly and label them
from `Intl.DateTimeFormat` instead.

The budget in `package.json` (`size-limit`) is the backstop. It was raised
from 185 kB to 197 kB when this layer landed.

## Aspect ratio, not resize observers

`ChartSvg` takes a `width`/`height` in **user space**, which fixes the
coordinate system and the aspect ratio. CSS sizes the element; the `viewBox`
scales the drawing into it. There is no `ResizeObserver` anywhere in the
layer, and the whole render stays a pure function of the data.

Two things follow, and both have bitten already:

- **Do not reach for `preserveAspectRatio="none"`** to make a chart fill an
  arbitrary box. It scales x and y by different factors, which turns a corner
  radius into an ellipse and makes strokes thicker vertically than
  horizontally. Pick the aspect through `width`/`height` instead.
- **Stroked marks need `vector-effect="non-scaling-stroke"`**, because uniform
  scaling multiplies stroke width too — a `stroke-width: 2` in a 120-unit-wide
  viewBox renders at 6px on a 360px card.

## Labels are HTML, never `<text>`

Since the frame scales to the element, an SVG `<text>` would render at a size
that depends on how wide the card happens to be, and would sidestep the app's
type scale and i18n formatting.

Labels therefore live in HTML positioned over the chart, in **percentages of
the frame's user space** — which is the one unit that survives the scaling:

```vue
:style="{ top: `${(tick.position / chart.height) * 100}%` }"
```

`weekCalorieChart` returns `centers` (the pixel x of each column) and `from`
(where the plot starts after the axis gutter) for exactly this. `DashboardView`
is the worked example.

## Charts are `aria-hidden`

`ChartSvg` sets `aria-hidden="true"` and does not make it configurable. Every
chart in this app draws numbers that are already on the page as text — the
weekly columns sit above the day totals, the sparkline sits under the value it
trends. A chart that carries information the text does not is a different
component with a real accessible name and a table fallback, not a flag on this
one.

## Never draw data you do not have

The charts this layer replaced were hardcoded `d` attributes — a fixed rising
curve captioned "Expenditure", and a fixed falling curve on the weight card
that ignored the `trendWeights()` result computed three lines above it. They
looked like insight and were decoration.

If a series is too short to draw, return no points and let the card show
copy that says so (`sparkline()` returns empty below two readings, and
`dashboard.weight.building` is the string). An invented curve is worse than an
empty card.
