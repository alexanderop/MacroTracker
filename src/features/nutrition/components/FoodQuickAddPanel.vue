<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'
import type { MacroRates } from '@/db'
import FoodMacroFields from './FoodMacroFields.vue'

const emit = defineEmits<{ stage: [macros: MacroRates] }>()
const { t } = useI18n()

const calories = ref('')
const protein = ref('')
const carbs = ref('')
const fat = ref('')

const isValid = computed(() => Number(calories.value) > 0)

function stage(): void {
  if (!isValid.value) return
  emit('stage', {
    calories: Number(calories.value),
    protein: Number(protein.value) || 0,
    carbs: Number(carbs.value) || 0,
    fat: Number(fat.value) || 0,
  })
  calories.value = ''
  protein.value = ''
  carbs.value = ''
  fat.value = ''
}
</script>

<template>
  <form class="flex flex-col gap-3.5 p-4" @submit.prevent="stage">
    <p class="text-xs text-muted-foreground">{{ t('nutrition.sheet.quickHint') }}</p>
    <FoodMacroFields
      v-model:calories="calories"
      v-model:protein="protein"
      v-model:carbs="carbs"
      v-model:fat="fat"
      id-prefix="food-quick"
    />
    <Button
      type="submit"
      class="h-12 rounded-full bg-foreground font-black text-background hover:bg-foreground/90"
      :disabled="!isValid"
    >
      {{ t('nutrition.sheet.quickAdd') }}
    </Button>
  </form>
</template>
