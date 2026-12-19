// Bundle entry (IIFE global `CharactersArea`): the characters module of @adatechnology/game-characters-three with the content packs of the kit (people, undead), ready for any room page:
// `CharactersArea.loadInto(room)` loads it and opens its area (`?area=characters`).
// Aim at a body and click to shoot it with the tool in hand; the bench "Hit" button fires the chosen load at the body you shot last. The 13 undead types stand in the back row,
// the professions in the front row and the five in the lane are the first five professions; the crowd stands in the east field and is filled by the bench.
import { createCharacters } from '@adatechnology/game-characters'
import { THIRD_PERSON_DEFAULTS } from '@adatechnology/game-test-room'
import { AGE_PRESETS, createPeoplePack, PROFESSIONS } from '@adatechnology/game-characters-people'
import { bloodLookOfAge } from '@adatechnology/game-characters-three'
import { BODY_MATERIAL_DEF, CHARACTERS_AREA_ID, MANNEQUIN_AREA_ID, createCharactersTestModule, createMannequinTestModule, registerBodyMaterial } from '@adatechnology/game-characters-three/testing'
import { wallPiece } from '@adatechnology/game-floorplan-three'
import { createArsenal } from '@adatechnology/game-weapons'
import { createMannequinTools } from '@adatechnology/game-weapons-three'
import { itemModels } from '@adatechnology/game-items-three'
import { UNDEAD_TYPES, createUndead, createUndeadPack, getUndeadAge } from '@adatechnology/game-characters-undead'

export { BODY_MATERIAL_DEF, createCharactersTestModule, createMannequinTestModule, registerBodyMaterial }

/** The module with the kit's own packs; options replace or extend any of them (the game's numbers, its own professions). */
/** @param {Partial<Parameters<typeof createCharactersTestModule>[0]>} [options] */
export function createModule(options = {}) {
  return createCharactersTestModule({
    packs: [createPeoplePack(), createUndeadPack()],
    undeadTypes: UNDEAD_TYPES,
    professions: PROFESSIONS,
    createUndead: (kit) => createUndead(kit),
    // wounds throw drops of blood into the running film in the colours of the infection age (ages.json)
    bloodOf: (age) => {
      const found = getUndeadAge(age)
      return found ? bloodLookOfAge(found) : undefined
    },
    createKit: ({ penetration, deathRule }) => createCharacters({ packs: [createPeoplePack(), createUndeadPack()], penetration, damage: { deathRule } }),
    ...options,
  })
}

/** Creates the module for the room's locale (`?lang=en` or pt-BR), puts the body material in the room's world, loads it and opens the characters area. Returns the room's module report. */
/**
 * @param {import('@adatechnology/game-test-room').TestRoom} room
 * @param {Partial<Parameters<typeof createCharactersTestModule>[0]>} [options]
 */
export function loadInto(room, options = {}) {
  const lang = options.locale ?? (new URLSearchParams(globalThis.location?.search ?? '').get('lang') === 'en' ? 'en' : 'pt-BR')
  // the world's materials are a read-only map to the rest of the kit; the room's own world takes the body material before the module loads
  // crouching in third person moves the body, not the camera: the shoulder view keeps its standing height (the room's default lowers it, as the team game did)
  room.setThirdPerson?.({ crouchUp: THIRD_PERSON_DEFAULTS.up })
  registerBodyMaterial(/** @type {{ readonly materials: Map<string, unknown> }} */ (/** @type {unknown} */ (room.world)))
  const report = room.loadModule(createModule({ fluids: room.fluids, film: room.film, ...options, locale: lang }))
  // the anatomical mannequin (spec 027): its own area beside the characters, opened with `?area=mannequin_area`; the checks reach it as `window.__mannequin`
  // the melee weapons and tools of the arsenal in the hands of the bodies, assembled by the weapons SDK as the game does (selectors: weapon, blow, hands, handedness)
  const tools = createMannequinTools({ arsenal: createArsenal({ locale: lang }), items: itemModels })
  // the area's play mode walks the player as one of its mannequins: it hands its body to the room and, leaving, gives the room back the body it had
  /** @type {import('@adatechnology/game-test-room').RoomAvatar | null} */
  let roomBody = null
  let playing = false
  const playerAvatar = {
    set: (/** @type {unknown} */ avatar) => {
      if (!playing) roomBody = room.avatar
      playing = true
      room.setAvatar(/** @type {import('@adatechnology/game-test-room').RoomAvatar} */ (avatar))
    },
    clear: () => {
      room.setAvatar(roomBody)
      roomBody = null
      playing = false
    },
  }
  const mannequin = createMannequinTestModule({ locale: lang, child: AGE_PRESETS.find((preset) => preset.id === 'child'), tools, playerAvatar, obstacles: { box: (THREE, { w, h, d }) => wallPiece(THREE, { w, h, thickness: d }).build(THREE) } })
  room.loadModule(mannequin)
  globalThis.__mannequin = mannequin
  const area = new URLSearchParams(globalThis.location?.search ?? '').get('area') === MANNEQUIN_AREA_ID ? MANNEQUIN_AREA_ID : CHARACTERS_AREA_ID
  // the area is heavy (the mannequins' reach is read over every sequence, the bodies are drawn): the room's loading indicator shows while it is laid, one frame after this returns.
  // `__areaOpening` is the readiness signal the scripted checks wait on (tools/check-area/contact-sheet.mjs openRoomPage): true until the area is fully open
  if (room.openAreaAsync) {
    /** @type {any} */ (globalThis).__areaOpening = true
    void room.openAreaAsync(area).finally(() => {
      /** @type {any} */ (globalThis).__areaOpening = false
    })
  } else room.openArea(area)
  return report
}
