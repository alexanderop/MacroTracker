<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'
import type { ChartPoint } from '@/lib/chartScale'

/**
 * A marker at a single point — in practice the latest reading on a sparkline,
 * which is the one value a glance is looking for.
 *
 * The halo is a stroke in the card's own background colour rather than a gap
 * in the line beneath, so the dot stays legible where it sits on top of the
 * line without the line having to know about it.
 */
const props = withDefaults(
  defineProps<{
    at: ChartPoint
    radius?: number
    class?: HTMLAttributes['class']
  }>(),
  { radius: 2.5 },
)
</script>

<template>
  <circle
    data-slot="chart-dot"
    :cx="props.at.x"
    :cy="props.at.y"
    :r="props.radius"
    fill="currentColor"
    :class="cn('stroke-card [stroke-width:1.5]', props.class)"
  />
</template>
