<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'

/**
 * The frame every mark is drawn into.
 *
 * `width` and `height` set a fixed *user-space* coordinate system, not a
 * rendered size: the element is sized by CSS and the `viewBox` scales the
 * drawing into it. That is what lets the geometry in `scale.ts` stay a pure
 * function of the data, with no ResizeObserver anywhere in the layer.
 *
 * The aspect ratio is deliberately preserved (`h-auto`, default
 * `preserveAspectRatio`) rather than stretched with `none`. Stretching is the
 * tempting way to fill an arbitrary box, but it scales x and y by different
 * factors, which turns a corner radius into an ellipse and makes a stroke
 * thicker vertically than horizontally. So the caller picks the aspect it
 * wants through `width`/`height`, and the height follows the width. Marks that
 * stroke should still set `vector-effect="non-scaling-stroke"`, since uniform
 * scaling multiplies stroke width too.
 *
 * `aria-hidden` is the default, and not configurable, because every chart in
 * this app draws numbers that are already on the page as text. A chart
 * carrying information the text does not is a different component's job, not a
 * flag on this one.
 */
const props = defineProps<{
  width: number
  height: number
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <svg
    data-slot="chart-svg"
    :viewBox="`0 0 ${props.width} ${props.height}`"
    aria-hidden="true"
    focusable="false"
    :class="cn('block h-auto w-full', props.class)"
  >
    <slot />
  </svg>
</template>
