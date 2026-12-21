// The old characters module of @adatechnology/game-characters-three (the 13 undead types and the professions as bodies the room shoots, with the kit's content packs): NOT on the mannequin page
// (`src/entry.js`), kept here for the pages that still load it (examples/interactables-test-area).
import { createCharacters } from '@adatechnology/game-characters'
import { createPeoplePack, PROFESSIONS } from '@adatechnology/game-characters-people'
import { bloodLookOfAge } from '@adatechnology/game-characters-three'
import { BODY_MATERIAL_DEF, createCharactersTestModule, registerBodyMaterial } from '@adatechnology/game-characters-three/testing'
import { UNDEAD_TYPES, createUndead, createUndeadPack, getUndeadAge } from '@adatechnology/game-characters-undead'

export { BODY_MATERIAL_DEF, createCharactersTestModule, registerBodyMaterial }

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
