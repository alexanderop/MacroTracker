import { Atom, useAtom } from '@effect/atom-vue'
import { computed, reactive } from 'vue'
import type { Meal } from '@/db'

/**
 * Global state for the food-logging sheet opened from the nav's centre "+"
 * button, and from every "add to this meal" button in the food log.
 *
 * Lives here rather than in view-local state because the triggers and the sheet
 * are in different trees: the "+" sits in the AppShell's center-action slot, the
 * per-meal buttons in a route view, and the sheet itself is mounted once in
 * App.vue outside any of them.
 *
 * The state is held in atoms, so it lives in the atom registry: App.vue is
 * always mounted and keeps them alive, and browser tests reset by providing a
 * fresh registry rather than calling `$reset()`.
 */
const isOpenAtom = Atom.make(false)
// Stays true after the first open so App.vue can defer mounting the sheet (and
// its dialog machinery) until it is actually needed, keeping startup lean.
const hasOpenedAtom = Atom.make(false)
/**
 * Which meal the sheet should start on. Set by the caller rather than guessed
 * from the clock: the food log's per-meal "+" buttons know the answer exactly,
 * and a wrong guess is a breakfast logged as a snack.
 */
const initialMealAtom = Atom.make<Meal>('breakfast')

/**
 * The four ways into the sheet. Declared here rather than in the sheet because
 * the callers name one — the food log has a Scan button and a Search button —
 * and a shared layer may not import a feature to learn its own vocabulary.
 */
export type FoodLogTab = 'search' | 'scan' | 'quick' | 'custom'

/** Which panel the sheet opens on. Not a mode: every tab is one tap away. */
const initialTabAtom = Atom.make<FoodLogTab>('search')

export function useQuickAddStore() {
  const [isOpenValue, setIsOpen] = useAtom(() => isOpenAtom)
  const [hasOpened, setHasOpened] = useAtom(() => hasOpenedAtom)
  const [initialMeal, setInitialMeal] = useAtom(() => initialMealAtom)
  const [initialTab, setInitialTab] = useAtom(() => initialTabAtom)

  // Writable computed rather than the read-only atom ref, because App.vue
  // two-way binds it (`v-model:open`) — writes must go through the registry,
  // not into the subscription's local ref.
  const isOpen = computed({
    get: () => isOpenValue.value,
    set: (value: boolean) => setIsOpen(value),
  })

  function open(meal: Meal = 'breakfast', tab: FoodLogTab = 'search'): void {
    setInitialMeal(meal)
    setInitialTab(tab)
    setIsOpen(true)
    setHasOpened(true)
  }

  function close(): void {
    setIsOpen(false)
  }

  return reactive({
    isOpen,
    hasOpened,
    initialMeal,
    initialTab,
    open,
    close,
  })
}
