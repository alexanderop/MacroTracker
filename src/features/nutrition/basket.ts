import { Atom, useAtom, useAtomValue } from '@effect/atom-vue'
import { computed, reactive } from 'vue'
import type { Food, MacroRates, Meal } from '@/db'
import type { MacroTotals } from './domain'
import { isAdjustable, stagedTotals, type StagedItem, type UnstagedItem } from './staging'

/** Smallest sensible portion; the stepper never walks a food down to nothing. */
const MIN_GRAMS = 5
/** One tap of the stepper. Coarse on purpose: this is a thumb, mid-meal. */
export const GRAMS_STEP = 10

/**
 * The staging basket behind the food-logging sheet.
 *
 * App-scoped rather than component-local, so closing the sheet — or wandering
 * off to another route mid-meal — does not throw away what was staged. Held in
 * atoms like every other piece of shared state here, which also means browser
 * tests reset it by providing a fresh registry rather than by calling a
 * teardown method.
 *
 * Deliberately *not* persisted. Surviving a reload would buy a
 * debounced-write-versus-clear race and a day-boundary staleness rule, for an
 * exposure window of seconds; re-adding three items after a crash is cheaper
 * than getting that wrong.
 */
const itemsAtom = Atom.make<ReadonlyArray<StagedItem>>([])
const mealAtom = Atom.make<Meal>('breakfast')
/**
 * The local midnight the basket is staging against. Not shown anywhere — it
 * exists so `openFor` can tell "reopened the sheet" from "it is tomorrow now".
 */
const dayAtom = Atom.make(0)

let nextStageId = 0

export function useFoodBasket() {
  const [items, setItems] = useAtom(() => itemsAtom)
  const [mealValue, setMeal] = useAtom(() => mealAtom)
  const day = useAtomValue(() => dayAtom)
  const [, setDay] = useAtom(() => dayAtom)

  // Writable computed rather than the read-only subscription ref, because the
  // sheet's meal picker two-way binds it — writes have to reach the registry.
  const meal = computed<Meal>({
    get: () => mealValue.value,
    set: (value) => setMeal(value),
  })

  const totals = computed<MacroTotals>(() => stagedTotals(items.value))
  const isEmpty = computed(() => items.value.length === 0)

  function clear(): void {
    setItems([])
  }

  /**
   * Point the basket at the day and meal the sheet was opened for.
   *
   * Switching days discards what was staged, and that is not tidiness: those
   * macros were reasoned about against a different day's budget, and silently
   * carrying them over would log food onto a date the user never looked at. The
   * meal is only a label on the pending write, so changing it keeps the basket.
   */
  function openFor(dayStart: number, initialMeal: Meal): void {
    if (day.value !== dayStart) clear()
    setDay(dayStart)
    setMeal(initialMeal)
  }

  function stage(item: UnstagedItem): void {
    // A counter, not a uuid: this identity never leaves the page, and the ids
    // that do reach disk are the repository's to assign.
    nextStageId += 1
    setItems([...items.value, { ...item, stageId: `staged-${nextStageId}` }])
  }

  function stageLibraryFood(food: Food): void {
    stage({
      source: 'library',
      foodId: food.id,
      name: food.name,
      brand: food.brand,
      per100g: food.per100g,
      grams: food.servingGrams,
    })
  }

  /**
   * Macros with no food behind them. Stored as the per-100 g figure at exactly
   * 100 g, so scaling is the identity and every item in the basket sums the same
   * way — one code path for totals, not one per source.
   */
  function stageQuickAdd(name: string, macros: MacroRates): void {
    stage({ source: 'quick', name, brand: null, per100g: macros, grams: 100 })
  }

  function unstage(stageId: string): void {
    setItems(items.value.filter((item) => item.stageId !== stageId))
  }

  function adjustGrams(stageId: string, delta: number): void {
    setItems(
      items.value.map((item) =>
        item.stageId === stageId && isAdjustable(item)
          ? { ...item, grams: Math.max(MIN_GRAMS, item.grams + delta) }
          : item,
      ),
    )
  }

  return reactive({
    items,
    meal,
    totals,
    isEmpty,
    openFor,
    stage,
    stageLibraryFood,
    stageQuickAdd,
    unstage,
    adjustGrams,
    clear,
  })
}
