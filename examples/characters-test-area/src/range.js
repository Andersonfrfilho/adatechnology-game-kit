// Bundle entry (IIFE global `ShootingRange`) of dist/sala-tiro.html: mannequins standing as targets (game-characters-three) and the pistol in the player's hands
// (the weapons module of game-weapons-three draws it, reloads it, aims it and sounds it; the room fires it). This page only joins the two.
import { MANNEQUIN_RANGE_ID, createMannequinRangeModule, registerBodyMaterial } from '@adatechnology/game-characters-three/testing'
import { itemModels } from '@adatechnology/game-items-three'
import { createSeizing, knockOutcome } from '@adatechnology/game-weapons'
import { createBodyGuns, createBodyShields } from '@adatechnology/game-weapons-three'
import { createWeaponsTestModule } from '@adatechnology/game-weapons-three/testing'

/** What the page around it lends and waits for: the falls solved by the build (range-falls.mjs) and the end of its loading. */
const page = /** @type {{ __rangeFalls?: string; __rangeGrips?: string; __rangeClips?: string; __areaReady?: Promise<void> }} */ (/** @type {unknown} */ (globalThis))

const FIRST_PISTOL = 'beretta_92fs'
/** What was chosen in the range, while the page loads again for the other hand. */
const KEPT_KEY = 'sala-tiro:kept'
const takeKept = () => {
  const kept = globalThis.sessionStorage?.getItem(KEPT_KEY)
  globalThis.sessionStorage?.removeItem(KEPT_KEY)
  return kept
}

/** @typedef {import('@adatechnology/game-characters-three/testing').MannequinRangeOptions} RangeOptions */
/** @typedef {NonNullable<RangeOptions['player']>} RangePlayer */
/**
 * What another page adds to the range.
 * @typedef {object} RangeExtra
 * @property {(guns: ReturnType<typeof createBodyGuns>) => void} [onGuns]
 * @property {NonNullable<Parameters<typeof createWeaponsTestModule>[0]>['arsenal']} [arsenal]
 * @property {RangeOptions['targets']} [targets]
 * @property {RangePlayer['look']} [look]
 * @property {boolean} [shields]
 * @property {RangePlayer['inReach']} [inReach]
 * @property {NonNullable<RangePlayer['strike']>} [strike]
 * @property {boolean} [reserve]
 * @property {(range: ReturnType<typeof createMannequinRangeModule>) => void} [onRange]
 */

/**
 * @param {import('@adatechnology/game-test-room').TestRoom} room
 * @param {RangeExtra} [extra]
 */
export function loadInto(room, extra = {}) {
  const search = new URLSearchParams(globalThis.location?.search ?? '')
  const locale = search.get('lang') === 'en' ? 'en' : 'pt-BR'
  registerBodyMaterial(/** @type {{ readonly materials: Map<string, unknown> }} */ (/** @type {unknown} */ (room.world)))
  const guns = createBodyGuns({ items: itemModels })
  extra.onGuns?.(guns)
  room.loadModule(createWeaponsTestModule({ ...(extra.arsenal ? { arsenal: extra.arsenal } : {}), items: itemModels, locale, bodyGuns: guns, thumbnailBase: '../weapon-svg/' }))
  const roomBody = room.avatar
  const range = createMannequinRangeModule({
      ...(extra.targets === undefined ? {} : { targets: extra.targets }),
      locale,
      ...(page.__rangeFalls ? { falls: page.__rangeFalls } : {}),
      ...(page.__rangeGrips ? { grips: page.__rangeGrips } : {}),
      ...(page.__rangeClips ? { clips: page.__rangeClips } : {}),
      blood: { sink: room.fluids, film: room.film },
      register: (body) => {
        room.world.register(body)
        return () => room.world.remove(body.id)
      },
      // past its own back, at the chest
      hasRoom: ([x, y, z], way) => !room.world.raycast([x + way[0] * 0.3, y + 1.2, z + way[2] * 0.3], way, 0.1),
      player: {
        guns,
        ...(extra.look ? { look: extra.look } : {}),
        ...(extra.shields === false ? {} : { shields: createBodyShields }),
        step: (step) => room.shovePlayer({ ...step, strength: 0 }),
        turnView: (yaw) => room.viewControl.turnBy(0, yaw),
        disarm: {
          seizing: createSeizing,
          knocked: knockOutcome,
          // a bullet has the momentum of a light tap: a start, not the blow of a fist
          struck: ({ direction }) => room.strikePlayer({ direction, strength: 0.1, place: 'chest' }),
        },
        ...(extra.inReach ? { inReach: extra.inReach } : {}),
        strike: ({ from, direction, energy }) => {
          if (extra.strike?.({ from, direction, energy })) return
          const way = /** @type {[number, number, number]} */ ([direction.x, direction.y, direction.z])
          const hit = room.world.raycast([from.x, from.y, from.z], way, 0.4)
          if (hit) room.world.hit(hit.object, { type: 'blunt', point: hit.point, direction: way, energy, radius: 0.12, source: 'shield' })
        },
        wear: (avatar) => room.setAvatar(/** @type {import('@adatechnology/game-test-room').RoomAvatar | null} */ (avatar ?? roomBody)), take: (id, keepOff = false) => room.setTool(id, { keepOff }), ...(extra.reserve === false ? {} : { reserve: (rounds, off) => {
          const state = off ? room.offTool : room.tool
          if (state) state.reserve = rounds
        } }), takeOff: (id) => room.setOffTool(id), heading: (heading) => room.viewControl.setBodyHeading(heading) },
      // the room takes the shooting hand when it is made (`?hand=left`): changing it reloads the page
      handedness: {
        current: search.get('hand') === 'left' ? 'L' : 'R',
        kept: takeKept(),
        set: (hand, kept) => {
          globalThis.sessionStorage?.setItem(KEPT_KEY, kept)
          search.set('hand', hand === 'L' ? 'left' : 'right')
          globalThis.location.search = search.toString()
        },
      },
    })
  const report = room.loadModule(range)
  extra.onRange?.(range)
  for (const problem of report.problems) console.error(`sala-tiro: ${problem}`)
  room.openArea(MANNEQUIN_RANGE_ID)
  room.setTool(range.keptWeapon ?? FIRST_PISTOL)
  // the page's loading screen stays up until the targets can be shot (examples/test-room/area-page.mjs)
  page.__areaReady = range.ready()
  return report
}
