<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()

const model = defineModel<string>({ default: '' })

/**
 * The binding is written out rather than left to `v-model` on purpose.
 *
 * `vModelText` casts the value to a number whenever the input carries
 * `type="number"` (`castToNumber = number || vnode.props?.type === 'number'`),
 * so a numeric field would hand a `number` to a model this component declares
 * as `string` — and every caller that trims or measures it breaks at runtime
 * rather than at the type level. Reading `event.target.value` keeps one model
 * type across every `type` the input is given.
 *
 * The cost is `vModelText`'s IME guard: a composition session (pinyin, kana)
 * updates the model on each intermediate keystroke instead of on commit. That
 * is acceptable for the numeric and short-text fields this app uses; a
 * long-form text control would want `compositionstart`/`compositionend` here.
 */
function update(event: Event): void {
  model.value = (event.target as HTMLInputElement).value
}
</script>

<template>
  <input
    :value="model"
    data-slot="input"
    :class="
      cn(
        'flex h-touch-target w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        props.class,
      )
    "
    @input="update"
  />
</template>
