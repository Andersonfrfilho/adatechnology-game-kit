// Bundle entry (IIFE global `ShootingRange`) of dist/sala-tiro.html: mannequins standing as targets (game-characters-three) and the pistol in the player's hands
// (the weapons module of game-weapons-three draws it, reloads it, aims it and sounds it; the room fires it). This page only joins the two.
import { MANNEQUIN_RANGE_ID, createMannequinRangeModule, registerBodyMaterial } from '@adatechnology/game-characters-three/testing'
import { itemModels } from '@adatechnology/game-items-three'
import { createBodyGuns } from '@adatechnology/game-weapons-three'
import { createWeaponsTestModule } from '@adatechnology/game-weapons-three/testing'

const FIRST_PISTOL = 'beretta_92fs'

/** @param {import('@adatechnology/game-test-room').TestRoom} room */
export function loadInto(room) {
  const search = new URLSearchParams(globalThis.location?.search ?? '')
  const locale = search.get('lang') === 'en' ? 'en' : 'pt-BR'
  registerBodyMaterial(/** @type {{ readonly materials: Map<string, unknown> }} */ (/** @type {unknown} */ (room.world)))
  const guns = createBodyGuns()
  room.loadModule(createWeaponsTestModule({ items: itemModels, locale, bodyGuns: guns, thumbnailBase: '../weapon-svg/' }))
  const roomBody = room.avatar
  const report = room.loadModule(
    createMannequinRangeModule({
      locale,
      register: (body) => {
        room.world.register(body)
        return () => room.world.remove(body.id)
      },
      player: { guns, wear: (avatar) => room.setAvatar(/** @type {import('@adatechnology/game-test-room').RoomAvatar | null} */ (avatar ?? roomBody)), take: (id) => room.setTool(id), takeOff: (id) => room.setOffTool(id), heading: (heading) => room.viewControl.setBodyHeading(heading) },
      // the room takes the shooting hand when it is made (`?hand=left`): changing it reloads the page
      handedness: {
        current: search.get('hand') === 'left' ? 'L' : 'R',
        set: (hand) => {
          search.set('hand', hand === 'L' ? 'left' : 'right')
          globalThis.location.search = search.toString()
        },
      },
    }),
  )
  for (const problem of report.problems) console.error(`sala-tiro: ${problem}`)
  room.openArea(MANNEQUIN_RANGE_ID)
  room.setTool(FIRST_PISTOL)
  return report
}
