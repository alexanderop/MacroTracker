<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'
import type { ChartTick } from '@/lib/chartScale'

/**
 * Horizontal gridlines at each tick position.
 *
 * Only the lines are drawn here. The labels belong in HTML next to the chart,
 * not in `<text>`: `<ChartSvg>` scales its whole user space to the element, so
 * an SVG label's rendered size would depend on how wide the card happens to
 * be, and it would sidestep the app's type scale entirely. A caller positions
 * each label at `tick.position / height` of the frame's height instead, which
 * is a percentage and therefore survives the same scaling.
 */
const props = defineProps<{
  ticks: readonly ChartTick[]
  from: number
  to: number
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <g data-slot="chart-grid" :class="cn('text-border', props.class)">
    <line
      v-for="tick in props.ticks"
      :key="tick.position"
      :x1="props.from"
      :x2="props.to"
      :y1="tick.position"
      :y2="tick.position"
      stroke="currentColor"
      vector-effect="non-scaling-stroke"
      stroke-width="1"
    />
  </g>
</template>
