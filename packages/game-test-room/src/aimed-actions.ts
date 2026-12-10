/**
 * What the player can do with the piece aimed at, by U (the whole menu) and by E (what the hand does): E on a piece that allows one thing does it, E on a piece that
 * allows several (a wardrobe opens and is pushed) opens the choice, the first by priority already picked: opening or using before taking, taking before pushing.
 */
import { createActionMenu, listActions } from './action-menu'
import type { ActionEntry, ActionKeys, ActionMenu, ActionRunners, ActionTarget } from './action-menu'
import type { RoomText } from './inventory-types'

/** The E actions, first the one E does first. */
const E_ORDER: readonly string[] = ['take', 'read', 'open', 'control', 'grab', 'push']
/** What the aim lands on inside a piece: when it is there, E is about it and not about the piece. */
const INSIDE: readonly string[] = ['take', 'read']
const orderOf = (entry: ActionEntry): number => E_ORDER.indexOf(entry.id.startsWith('control:') ? 'control' : entry.id)

/** What E may do among the actions of a piece, by priority; the unavailable left out. */
export function eActions(entries: readonly ActionEntry[]): ActionEntry[] {
  const inside = entries.filter((entry) => INSIDE.includes(entry.id))
  const wanted = inside.length > 0 ? inside : entries
  return wanted.filter((entry) => entry.available !== false && orderOf(entry) >= 0).sort((a, b) => orderOf(a) - orderOf(b))
}

export interface AimedActionsOptions {
  readonly container: HTMLElement
  readonly t: RoomText
  /** Keys that open and close the menu (U). */
  readonly keys: readonly string[]
  readonly actionKeys: ActionKeys
  readonly onOpen?: (open: boolean) => void
  readonly say: (text: string) => void
  /** The object the aim lands on within reach, or null. */
  readonly aimed: () => string | null
  /** The object the body stands in (a shower stall), whose own uses E and U reach without aiming at it (the eye under a shower looks at the wall), or null. */
  readonly around?: () => string | null
  readonly title: (objectId: string) => string
  readonly target: (objectId: string) => ActionTarget
  readonly run: (objectId: string) => ActionRunners
}

export interface AimedActions {
  readonly menu: ActionMenu
  /**
   * E pressed: does the one thing the piece aimed at allows or offers the choice; when the aim allows nothing, or the hand is `holding` a piece, the uses of what the
   * body stands in (shampoo under the shower, with the bottle in the hand). False when nothing is there for E to do.
   */
  pressE(holding?: boolean): boolean
}

export function createAimedActions(o: AimedActionsOptions): AimedActions {
  const entriesOf = (objectId: string): ActionEntry[] => listActions(o.target(objectId), o.run(objectId), o.actionKeys, o.t)
  const menu = createActionMenu({
    container: o.container,
    t: o.t,
    keys: o.keys,
    ...(o.onOpen ? { onOpen: o.onOpen } : {}),
    onNothing: () => o.say(o.t('act.menu.nothing')),
    entries: () => {
      const objectId = o.aimed() ?? o.around?.() ?? null
      return objectId ? { title: o.title(objectId), entries: entriesOf(objectId) } : null
    },
  })
  return {
    menu,
    pressE(holding = false) {
      const aimed = holding ? null : o.aimed()
      const aimedChoice = aimed ? eActions(entriesOf(aimed)) : []
      const objectId = aimedChoice.length > 0 ? aimed : (o.around?.() ?? null)
      const choice = aimedChoice.length > 0 ? aimedChoice : objectId ? eActions(entriesOf(objectId)).filter((entry) => entry.id.startsWith('control:')) : []
      const [first] = choice
      if (!objectId || !first) return false
      if (choice.length === 1) first.run()
      else menu.choose(o.title(objectId), choice)
      return true
    },
  }
}
