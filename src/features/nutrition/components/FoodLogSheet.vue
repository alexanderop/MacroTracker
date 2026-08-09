<script setup lang="ts">
import { AsyncResult, useAtomSet, useAtomValue } from '@effect/atom-vue'
import { Barcode, PenLine, Search, X, Zap } from '@lucide/vue'
import { Effect } from 'effect'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { useReportFailure } from '@/composables/useReportFailure'
import { commitFoodLog, dbMutation, type Food, type MacroRates, type Meal } from '@/db'
import type { FoodLogTab } from '@/stores/quickAdd'
import { useToastStore } from '@/stores/toast'
import { foodEntriesAtom, foodsAtom } from '../atoms'
import { useFoodBasket } from '../basket'
import { entriesForDay, startOfLocalDay, totalMacros } from '../domain'
import type { ExternalFoodHit } from '../foodData'
import { isBarcodeScanSupported } from '../barcodeDetector'
import { buildCommit } from '../staging'
import { useFoodLookup } from '../useFoodLookup'
import FoodBasketTray from './FoodBasketTray.vue'
import FoodBudgetBars from './FoodBudgetBars.vue'
import FoodCustomPanel, { type CustomFood } from './FoodCustomPanel.vue'
import FoodQuickAddPanel from './FoodQuickAddPanel.vue'
import FoodSearchPanel from './FoodSearchPanel.vue'

// Loaded on first scan, so the camera and torch machinery stays off the startup
// path entirely — on most devices it is never loaded at all.
const FoodBarcodeScanner = defineAsyncComponent(() => import('./FoodBarcodeScanner.vue'))

type ScanState = 'idle' | 'looking-up' | 'not-found' | 'unusable'

const { initialMeal, initialTab } = defineProps<{ initialMeal: Meal; initialTab: FoodLogTab }>()
const open = defineModel<boolean>('open', { required: true })

const { t, locale } = useI18n()
const toast = useToastStore()
const basket = useFoodBasket()
const { lookup } = useFoodLookup()
const runMutation = useAtomSet(() => dbMutation, { mode: 'promise' })
const reportFailure = useReportFailure('nutrition')

const foodsResult = useAtomValue(() => foodsAtom)
const entriesResult = useAtomValue(() => foodEntriesAtom)
const foods = computed(() => AsyncResult.getOrElse(foodsResult.value, () => []))
const logged = computed(() =>
  totalMacros(
    entriesForDay(
      AsyncResult.getOrElse(entriesResult.value, () => []),
      Date.now(),
    ),
  ),
)

const tab = ref<FoodLogTab>('search')
const query = ref('')
const scanState = ref<ScanState>('idle')
const committing = ref(false)

const scanSupported = isBarcodeScanSupported()
const tabs = computed(() =>
  (
    [
      { id: 'search', label: t('nutrition.sheet.tabs.search'), icon: Search },
      { id: 'scan', label: t('nutrition.sheet.tabs.scan'), icon: Barcode },
      { id: 'quick', label: t('nutrition.sheet.tabs.quick'), icon: Zap },
      { id: 'custom', label: t('nutrition.sheet.tabs.custom'), icon: PenLine },
      // Filtered rather than disabled: `BarcodeDetector` is Chromium-only, and a
      // tab that opens onto "your browser cannot do this" is worse than no tab.
    ] as const satisfies ReadonlyArray<{ id: FoodLogTab; label: string; icon: unknown }>
  ).filter((entry) => entry.id !== 'scan' || scanSupported),
)

const dayLabel = computed(() =>
  new Intl.DateTimeFormat(locale.value, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date()),
)

/**
 * `immediate` matters: the sheet is mounted lazily with `open` already true, so
 * a plain watcher would miss the first opening entirely — and `openFor` would
 * then see an unset day on the *second* opening and discard the basket, which is
 * precisely what an app-scoped basket exists to prevent.
 */
watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    // The basket deliberately survives a close, so only the transient
    // per-opening state resets here.
    basket.openFor(startOfLocalDay(Date.now()), initialMeal)
    // A Scan request from a browser that cannot scan falls back to search
    // rather than opening onto a tab that is not in the tab bar.
    tab.value = initialTab === 'scan' && !scanSupported ? 'search' : initialTab
    query.value = ''
    scanState.value = 'idle'
  },
  { immediate: true },
)

async function handleBarcodeDetected(barcode: string): Promise<void> {
  scanState.value = 'looking-up'
  const result = await lookup(barcode)
  // The sheet was reopened, or the user left the scan tab, mid-lookup.
  if (scanState.value !== 'looking-up') return
  if (result.status !== 'found') {
    scanState.value = result.status
    return
  }
  const { name, brand, servingGrams, per100g } = result.food
  basket.stage({ source: 'new', name, brand, per100g, grams: servingGrams ?? 100 })
  scanState.value = 'idle'
  // Straight into the basket rather than into a form to confirm: the barcode
  // already answered every question the form would ask, and the tray's grams
  // stepper covers the one thing it might have got wrong.
  tab.value = 'search'
  toast.showToast(t('nutrition.sheet.scanAdded', { name }))
}

/**
 * An online hit stages exactly like a scanned one — `source: 'new'`, so
 * committing adds it to the library and the next search finds it locally,
 * without a round trip.
 */
function stageExternalFood(hit: ExternalFoodHit): void {
  const { name, brand, servingGrams, per100g } = hit
  basket.stage({ source: 'new', name, brand, per100g, grams: servingGrams ?? 100 })
}

function stageQuickAdd(macros: MacroRates): void {
  basket.stageQuickAdd(t('nutrition.sheet.quickName'), macros)
  tab.value = 'search'
}

function stageCustomFood(food: CustomFood): void {
  basket.stage({ source: 'new', ...food })
  tab.value = 'search'
}

function stageLibraryFood(food: Food): void {
  basket.stageLibraryFood(food)
}

function commit(): Promise<unknown> {
  const items = buildCommit(basket.items, { meal: basket.meal, now: Date.now() })
  const count = items.length
  committing.value = true

  return runMutation(
    commitFoodLog(items).pipe(
      Effect.tap(() =>
        Effect.sync(() => {
          // Cleared only after the write landed: a failed commit has to leave
          // the basket intact, or the user is retyping five items mid-meal.
          basket.clear()
          open.value = false
          toast.showToast(t('nutrition.toast.foodLogged', { count }))
        }),
      ),
      Effect.catchTags({
        'Db.DatabaseError': reportFailure('commit food log', t('nutrition.toast.saveFailed')),
        'Db.NutritionInvalidError': reportFailure(
          'commit food log',
          t('nutrition.toast.invalidEntry'),
        ),
      }),
      Effect.ensuring(
        Effect.sync(() => {
          committing.value = false
        }),
      ),
    ),
  )
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="h-[92dvh] gap-0 px-0 pb-0 sm:h-[80vh] sm:max-w-lg sm:px-0 sm:pb-0"
      :show-close-button="false"
    >
      <DialogHeader class="sr-only">
        <DialogTitle>{{ t('nutrition.sheet.title') }}</DialogTitle>
        <DialogDescription>{{ t('nutrition.sheet.description') }}</DialogDescription>
      </DialogHeader>

      <div class="flex shrink-0 flex-col gap-2.5 border-b mf-hairline px-3 pb-2.5">
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
            :aria-label="t('common.buttons.close')"
            @click="open = false"
          >
            <X :size="16" aria-hidden="true" />
          </button>
          <p class="shrink-0 text-[0.68rem] font-semibold text-muted-foreground">{{ dayLabel }}</p>
          <Label for="food-sheet-meal" class="sr-only">{{ t('nutrition.quickAdd.meal') }}</Label>
          <select
            id="food-sheet-meal"
            v-model="basket.meal"
            class="h-9 rounded-lg border border-input bg-muted/70 px-2 text-xs"
          >
            <option value="breakfast">{{ t('nutrition.meals.breakfast') }}</option>
            <option value="lunch">{{ t('nutrition.meals.lunch') }}</option>
            <option value="dinner">{{ t('nutrition.meals.dinner') }}</option>
            <option value="snack">{{ t('nutrition.meals.snack') }}</option>
          </select>
          <Button
            class="ml-auto h-9 shrink-0 rounded-full bg-foreground px-4 text-xs font-black text-background hover:bg-foreground/90"
            :disabled="basket.isEmpty || committing"
            @click="commit"
          >
            <template v-if="committing">{{ t('nutrition.sheet.committing') }}</template>
            <template v-else-if="basket.isEmpty">{{ t('nutrition.sheet.commit') }}</template>
            <template v-else>
              {{ t('nutrition.sheet.commitCount', { count: basket.items.length }) }}
            </template>
          </Button>
        </div>

        <FoodBasketTray
          :items="basket.items"
          @adjust="basket.adjustGrams"
          @remove="basket.unstage"
        />

        <FoodBudgetBars :logged="logged" :staged="basket.totals" />
      </div>

      <div class="flex shrink-0 border-b mf-hairline">
        <button
          v-for="entry in tabs"
          :key="entry.id"
          type="button"
          class="flex flex-1 items-center justify-center gap-1.5 border-b-2 py-3 text-[0.68rem] font-semibold transition-colors"
          :class="
            tab === entry.id
              ? 'border-foreground text-foreground'
              : 'border-transparent text-muted-foreground'
          "
          :aria-pressed="tab === entry.id"
          @click="tab = entry.id"
        >
          <component :is="entry.icon" :size="15" aria-hidden="true" />
          {{ entry.label }}
        </button>
      </div>

      <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <FoodSearchPanel
          v-if="tab === 'search'"
          v-model:query="query"
          :foods="foods"
          @stage="stageLibraryFood"
          @stage-external="stageExternalFood"
        />

        <div
          v-else-if="tab === 'scan'"
          class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4"
        >
          <FoodBarcodeScanner
            v-if="scanState !== 'looking-up'"
            @detected="handleBarcodeDetected"
            @cancel="tab = 'search'"
          />
          <p v-else class="text-xs text-muted-foreground">{{ t('nutrition.scan.lookingUp') }}</p>
          <!-- A tinted panel rather than `text-destructive` copy: on a light
               background that token is 4.3:1, which fails at this size — and a
               message that carries its meaning in the text colour alone is the
               one a colour-blind user reads as ordinary prose. -->
          <p
            v-if="scanState === 'not-found'"
            role="alert"
            class="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-semibold"
          >
            {{ t('nutrition.scan.notFound') }}
          </p>
          <p
            v-if="scanState === 'unusable'"
            role="alert"
            class="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-semibold"
          >
            {{ t('nutrition.scan.failed') }}
          </p>
        </div>

        <div v-else class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <FoodQuickAddPanel v-if="tab === 'quick'" @stage="stageQuickAdd" />
          <FoodCustomPanel v-else @stage="stageCustomFood" />
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
