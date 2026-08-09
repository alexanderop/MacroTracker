<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { curveLinear, curveMonotoneX, line } from 'd3-shape'
import { computed } from 'vue'
import { cn } from '@/lib/utils'
import type { ChartPoint } from '@/lib/chartScale'

/**
 * A stroked path through `points`, which are already in pixel space.
 *
 * The curve is the one piece of genuinely hard maths worth a dependency:
 * `curveMonotoneX` fits a cubic through the points that never overshoots
 * between them, so a smooth weight line cannot invent a dip the data does not
 * contain. `curveLinear` is offered for series where the segments themselves
 * are the message.
 *
 * Only the two curves this app uses are imported. unovis maps all eighteen
 * into one `Curve` object (`packages/ts/src/types/curve.ts`), which reads
 * nicely and defeats tree-shaking completely — importing one pulls them all.
 */
const props = withDefaults(
  defineProps<{
    points: readonly ChartPoint[]
    curve?: 'monotone' | 'linear'
    class?: HTMLAttributes['class']
  }>(),
  { curve: 'monotone' },
)

const d = computed(
  () =>
    line<ChartPoint>()
      .x((point) => point.x)
      .y((point) => point.y)
      .curve(props.curve === 'linear' ? curveLinear : curveMonotoneX)(props.points) ?? '',
)
</script>

<template>
  <path
    v-if="d"
    data-slot="chart-line"
    :d="d"
    fill="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    vector-effect="non-scaling-stroke"
    :class="cn('[stroke-width:2]', props.class)"
  />
</template>
