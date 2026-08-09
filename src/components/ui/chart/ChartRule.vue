<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'

/**
 * A horizontal reference line across the plot — a target, a mean, a limit.
 *
 * This is the mark that makes a bar chart readable: bars alone say how much,
 * bars against a rule say how much *compared to what*. `y` is already in pixel
 * space, so the caller decides what it references.
 */
const props = defineProps<{
  y: number
  from: number
  to: number
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <line
    data-slot="chart-rule"
    :x1="props.from"
    :x2="props.to"
    :y1="props.y"
    :y2="props.y"
    stroke="currentColor"
    stroke-linecap="round"
    vector-effect="non-scaling-stroke"
    :class="cn('[stroke-dasharray:3_3] [stroke-width:1]', props.class)"
  />
</template>
