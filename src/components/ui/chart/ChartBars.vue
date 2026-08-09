<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { cn } from '@/lib/utils'
import { roundedRectPath } from '@/lib/chartPath'
import type { ChartBar } from '@/lib/chartScale'

/**
 * A column per entry in `bars`, already resolved to pixel space.
 *
 * Only the top corners are rounded: a column growing out of a baseline should
 * keep a flat foot, or it reads as floating above the axis. `radius` is capped
 * to half the bar height inside `roundedRectPath`, so a nearly-empty day
 * degenerates to a flat sliver rather than a bulging lozenge.
 *
 * Which bar is which is the caller's business — pass a `class` with the tint,
 * or render two `<ChartBars>` over disjoint subsets when they differ. That is
 * cheaper than a per-bar colour accessor and keeps the colours in Tailwind
 * where the rest of the app's palette lives.
 */
const props = withDefaults(
  defineProps<{
    bars: readonly ChartBar[]
    radius?: number
    class?: HTMLAttributes['class']
  }>(),
  { radius: 3 },
)

const paths = computed(() =>
  props.bars
    .filter((bar) => bar.width > 0 && bar.height > 0)
    .map((bar) =>
      roundedRectPath({
        x: bar.x,
        y: bar.y,
        width: bar.width,
        height: bar.height,
        radius: props.radius,
        topLeft: true,
        topRight: true,
      }),
    ),
)
</script>

<template>
  <g data-slot="chart-bars" fill="currentColor" :class="cn(props.class)">
    <path v-for="(d, index) in paths" :key="index" :d="d" />
  </g>
</template>
