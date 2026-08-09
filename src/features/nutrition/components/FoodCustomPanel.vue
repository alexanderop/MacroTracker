<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { MacroRates } from '@/db'
import FoodMacroFields from './FoodMacroFields.vue'

/** A food the user typed out, ready to stage and to enter the library on commit. */
export interface CustomFood {
  readonly name: string
  readonly brand: string | null
  /** Per 100 g, converted from the serving figures that were actually typed. */
  readonly per100g: MacroRates
  readonly grams: number
}

const emit = defineEmits<{ stage: [food: CustomFood] }>()
const { t } = useI18n()

const name = ref('')
const brand = ref('')
const grams = ref('100')
const calories = ref('')
const protein = ref('')
const carbs = ref('')
const fat = ref('')

const isValid = computed(
  () => name.value.trim().length > 0 && Number(grams.value) > 0 && Number(calories.value) >= 0,
)

/**
 * The form asks for the serving because that is what a label prints and what a
 * scale reads; the library stores per 100 g because that is the only figure a
 * different portion can be scaled from. Converting here rather than at commit
 * keeps the basket's arithmetic identical for every source.
 */
function stage(): void {
  if (!isValid.value) return
  const servingGrams = Number(grams.value)
  const factor = 100 / servingGrams
  const trimmedBrand = brand.value.trim()
  emit('stage', {
    name: name.value.trim(),
    brand: trimmedBrand.length > 0 ? trimmedBrand : null,
    per100g: {
      calories: (Number(calories.value) || 0) * factor,
      protein: (Number(protein.value) || 0) * factor,
      carbs: (Number(carbs.value) || 0) * factor,
      fat: (Number(fat.value) || 0) * factor,
    },
    grams: servingGrams,
  })
  name.value = ''
  brand.value = ''
  grams.value = '100'
  calories.value = ''
  protein.value = ''
  carbs.value = ''
  fat.value = ''
}
</script>

<template>
  <form class="flex flex-col gap-3.5 p-4" @submit.prevent="stage">
    <p class="text-xs text-muted-foreground">{{ t('nutrition.sheet.customHint') }}</p>
    <div class="flex flex-col gap-2">
      <Label for="food-custom-name">{{ t('nutrition.food.name') }}</Label>
      <Input
        id="food-custom-name"
        v-model="name"
        class="rounded-lg bg-muted/70"
        autocomplete="off"
        :placeholder="t('nutrition.food.namePlaceholder')"
      />
    </div>
    <div class="flex flex-col gap-2">
      <Label for="food-custom-brand">{{ t('nutrition.food.brand') }}</Label>
      <Input
        id="food-custom-brand"
        v-model="brand"
        class="rounded-lg bg-muted/70"
        autocomplete="off"
        :placeholder="t('nutrition.food.brandPlaceholder')"
      />
    </div>
    <div class="flex flex-col gap-2">
      <Label for="food-custom-grams">{{ t('nutrition.food.servingGrams') }}</Label>
      <Input
        id="food-custom-grams"
        v-model="grams"
        class="rounded-lg bg-muted/70"
        type="number"
        min="1"
        inputmode="decimal"
      />
    </div>
    <p class="text-xs font-semibold">{{ t('nutrition.food.macrosForServing') }}</p>
    <FoodMacroFields
      v-model:calories="calories"
      v-model:protein="protein"
      v-model:carbs="carbs"
      v-model:fat="fat"
      id-prefix="food-custom"
    />
    <Button
      type="submit"
      class="h-12 rounded-full bg-foreground font-black text-background hover:bg-foreground/90"
      :disabled="!isValid"
    >
      {{ t('nutrition.sheet.customAdd') }}
    </Button>
  </form>
</template>
