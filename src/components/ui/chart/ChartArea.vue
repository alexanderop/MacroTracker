<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { area, curveLinear, curveMonotoneX } from 'd3-shape'
import { computed, useId } from 'vue'
import { cn } from '@/lib/utils'
import type { ChartPoint } from '@/lib/chartScale'

/**
 * The filled region between `points` and `baseline`, in pixel space.
 *
 * The fill is a vertical gradient from `currentColor` to transparent, so a
 * caller tints the whole mark with a single `text-*` utility and the fade
 * comes for free. The gradient needs a document-unique id — `useId()` gives
 * one that is stable across SSR and client render, which a counter or a random
 * string would not be.
 *
 * Pairs with `<ChartLine>` over the same points when the edge should be
 * emphasised; this component deliberately does not stroke its own outline,
 * because then the caller would have to fight it to style the two separately.
 */
const props = withDefaults(
  defineProps<{
    points: readonly ChartPoint[]
    baseline: number
    curve?: 'monotone' | 'linear'
    class?: HTMLAttributes['class']
  }>(),
  { curve: 'monotone' },
)

const gradientId = useId()

const d = computed(
  () =>
    area<ChartPoint>()
      .x((point) => point.x)
      .y0(props.baseline)
      .y1((point) => point.y)
      .curve(props.curve === 'linear' ? curveLinear : curveMonotoneX)(props.points) ?? '',
)
</script>

<template>
  <g v-if="d" data-slot="chart-area">
    <defs>
      <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="currentColor" stop-opacity="0.28" />
        <stop offset="100%" stop-color="currentColor" stop-opacity="0" />
      </linearGradient>
    </defs>
    <path :d="d" :fill="`url(#${gradientId})`" :class="cn(props.class)" />
  </g>
</template>
