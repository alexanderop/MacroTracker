<script setup lang="ts">
import { useAtomSet } from '@effect/atom-vue'
import { Effect } from 'effect'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useReportFailure } from '@/composables/useReportFailure'
import { createWeightEntry, dbMutation, isWeightEntryDraft, type WeightEntryDraft } from '@/db'
import { useToastStore } from '@/stores/toast'

/**
 * Logging a weigh-in — one number, and nothing about food.
 *
 * Split out of the old combined quick-add rather than kept as a tab on the food
 * sheet: a mode flag that changes *what* renders is a missing component, and the
 * food sheet's whole frame (basket, budget bars, meal picker) is meaningless for
 * a scale reading. It lives on the insights screen, which is where a weight
 * trend is being read in the first place.
 */
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const toast = useToastStore()
const runMutation = useAtomSet(() => dbMutation, { mode: 'promise' })
const reportFailure = useReportFailure('nutrition')

const kilograms = ref('')
const isSaving = ref(false)

const draft = computed<WeightEntryDraft>(() => ({
  kilograms: kilograms.value.trim() === '' ? 0 : Number(kilograms.value),
  loggedAt: Date.now(),
}))

const canSave = computed(() => !isSaving.value && isWeightEntryDraft(draft.value))

function save(): Promise<unknown> {
  if (!canSave.value) return Promise.resolve()
  isSaving.value = true

  return runMutation(
    createWeightEntry(draft.value).pipe(
      Effect.tap(() =>
        Effect.sync(() => {
          toast.showToast(t('nutrition.toast.weightSaved'))
          kilograms.value = ''
          open.value = false
        }),
      ),
      Effect.catchTags({
        'Db.DatabaseError': reportFailure('save weight', t('nutrition.toast.saveFailed')),
        'Db.NutritionInvalidError': reportFailure('save weight', t('nutrition.toast.invalidEntry')),
      }),
      Effect.ensuring(
        Effect.sync(() => {
          isSaving.value = false
        }),
      ),
    ),
  )
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="border-border bg-card px-3 pb-4 pt-2 sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="mf-display text-xl">{{ t('nutrition.weight.title') }}</DialogTitle>
        <DialogDescription class="text-xs">
          {{ t('nutrition.weight.description') }}
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-3.5" @submit.prevent="save">
        <div class="flex flex-col gap-2">
          <Label for="weight">{{ t('nutrition.quickAdd.weight') }}</Label>
          <div class="relative">
            <Input
              id="weight"
              v-model="kilograms"
              class="rounded-lg bg-muted/70 pr-12"
              inputmode="decimal"
              type="number"
              min="30"
              max="350"
              step="0.1"
            />
            <span
              class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
            >
              {{ t('nutrition.units.kilograms') }}
            </span>
          </div>
          <p class="text-sm text-muted-foreground">{{ t('nutrition.quickAdd.weightHint') }}</p>
        </div>
        <Button
          type="submit"
          class="mt-1 h-12 rounded-full bg-foreground font-black text-background hover:bg-foreground/90"
          :disabled="!canSave"
        >
          {{ t('common.buttons.save') }}
        </Button>
      </form>
    </DialogContent>
  </Dialog>
</template>
