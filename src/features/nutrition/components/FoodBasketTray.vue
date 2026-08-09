<script setup lang="ts">
import { Minus, Plus, Trash2 } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { GRAMS_STEP } from '../basket'
import { isAdjustable, type StagedItem } from '../staging'

const { items } = defineProps<{ items: ReadonlyArray<StagedItem> }>()
const emit = defineEmits<{
  adjust: [stageId: string, delta: number]
  remove: [stageId: string]
}>()

const { t, n } = useI18n()

const expandedId = ref<string | null>(null)
const expanded = computed(() => items.find((item) => item.stageId === expandedId.value))

// An item removed while its editor is open would otherwise leave the editor
// pinned to nothing.
watch(
  () => items.length,
  () => {
    if (expanded.value === undefined) expandedId.value = null
  },
)

function toggle(stageId: string): void {
  expandedId.value = expandedId.value === stageId ? null : stageId
}
</script>

<template>
  <div>
    <div class="flex min-w-0 items-center gap-1 overflow-x-auto">
      <p v-if="items.length === 0" class="truncate text-[0.68rem] text-muted-foreground">
        {{ t('nutrition.sheet.basketEmpty') }}
      </p>
      <button
        v-for="item in items"
        :key="item.stageId"
        type="button"
        class="max-w-28 shrink-0 truncate rounded-full border px-2.5 py-1 text-[0.68rem] font-semibold transition-colors"
        :class="
          expandedId === item.stageId
            ? 'border-foreground bg-foreground text-background'
            : 'border-border bg-muted text-foreground'
        "
        :aria-label="t('nutrition.sheet.adjust', { name: item.name })"
        :aria-expanded="expandedId === item.stageId"
        @click="toggle(item.stageId)"
      >
        {{ item.name }}
      </button>
    </div>

    <div v-if="expanded" class="mt-2 flex items-center gap-2 rounded-xl bg-muted p-2">
      <p class="min-w-0 flex-1 truncate text-[0.68rem] font-semibold">{{ expanded.name }}</p>
      <template v-if="isAdjustable(expanded)">
        <button
          type="button"
          class="flex size-8 items-center justify-center rounded-lg bg-background"
          :aria-label="t('nutrition.sheet.less', { name: expanded.name })"
          @click="emit('adjust', expanded.stageId, -GRAMS_STEP)"
        >
          <Minus :size="14" aria-hidden="true" />
        </button>
        <span class="w-16 text-center text-[0.68rem] font-bold tabular-nums">
          {{ n(Math.round(expanded.grams)) }} {{ t('nutrition.units.grams') }}
        </span>
        <button
          type="button"
          class="flex size-8 items-center justify-center rounded-lg bg-background"
          :aria-label="t('nutrition.sheet.more', { name: expanded.name })"
          @click="emit('adjust', expanded.stageId, GRAMS_STEP)"
        >
          <Plus :size="14" aria-hidden="true" />
        </button>
      </template>
      <!-- An icon in the muted foreground rather than small `text-destructive`
           text: at 0.68rem on `bg-muted` the destructive token is 3.8:1, which
           the a11y tier fails. The destructive colour arrives on hover, where
           contrast is not the thing carrying the meaning. -->
      <button
        type="button"
        class="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        :aria-label="t('nutrition.sheet.remove', { name: expanded.name })"
        @click="emit('remove', expanded.stageId)"
      >
        <Trash2 :size="14" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
