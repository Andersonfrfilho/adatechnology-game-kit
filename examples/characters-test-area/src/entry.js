// Bundle entry (IIFE global `CharactersArea`): the characters module of @adatechnology/game-characters-three with the content packs of the kit (people, undead), ready for any room page:
// `CharactersArea.loadInto(room)` loads it and opens its area (`?area=characters`).
// Aim at a body and click to shoot it with the tool in hand; the bench "Hit" button fires the chosen load at the body you shot last. The 13 undead types stand in the back row,
// the professions in the front row and the five in the lane are the first five professions; the crowd stands in the east field and is filled by the bench.
import { createCharacters } from '@adatechnology/game-characters'
import { AGE_PRESETS, createPeoplePack, PROFESSIONS } from '@adatechnology/game-characters-people'
import { bloodLookOfAge } from '@adatechnology/game-characters-three'
import { BODY_MATERIAL_DEF, CHARACTERS_AREA_ID, MANNEQUIN_AREA_ID, createCharactersTestModule, createMannequinTestModule, registerBodyMaterial } from '@adatechnology/game-characters-three/testing'
import { wallPiece } from '@adatechnology/game-floorplan-three'
import { attachStreetStretch } from '@adatechnology/game-kit-scene/stretch'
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
  if (room.setThirdPerson && room.thirdPerson) room.setThirdPerson({ crouchUp: room.thirdPerson.up })
  registerBodyMaterial(/** @type {{ readonly materials: Map<string, unknown> }} */ (/** @type {unknown} */ (room.world)))
  const characters = createModule({ fluids: room.fluids, film: room.film, ...options, locale: lang })
  // the anatomical mannequin (spec 027): its own area beside the characters, opened with `?area=mannequin_area`; the checks reach it as `window.__mannequin`
  // the melee weapons and tools of the arsenal in the hands of the bodies, assembled by the weapons SDK as the game does (selectors: weapon, blow, hands, handedness)
  const tools = createMannequinTools({ arsenal: createArsenal({ locale: lang }), items: itemModels })
  // the mannequin walks the player as the room's body: it hands its body to the room and, leaving (the old body on the bench), gives the room back the body it had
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
    // a blow of a body about landed on the player: the room jolts the view, flashes the edge of the screen and the body flinches
    struck: (/** @type {import('@adatechnology/game-test-room').RoomBodyHit} */ hit) => room.strikePlayer?.(hit),
    // knocked out (its health or its stun, `createFightVitals`): the room lays the first-person view on the floor and darkens the screen; the third-person body falls by itself
    knocked: (/** @type {import('@adatechnology/game-test-room').RoomPlayerKnock} */ knock) => room.knockOutPlayer?.(knock),
    // shoved and kept its feet (a stumble): the room carries the player and snaps and sways the view; the third-person body stumbles by itself
    shoved: (/** @type {import('@adatechnology/game-test-room').RoomPlayerShove} */ shove) => room.shovePlayer?.(shove),
    // the third person: the keys, the view and the body's heading (Shift + S runs toward the camera facing it; the middle button or Home brings the camera behind the body)
    view: room.viewControl,
  }
  room.addKeyHelp?.(
    lang === 'en'
      ? '3rd person (V): Shift + S (or a direction far from the front) turns the body that way and runs there, facing the camera; without Shift, or with an opponent within 2.5 m, S steps back facing it · Middle button / Home: camera back behind the body (smooth; the mouse cancels it)'
      : '3ª pessoa (V): Shift + S (ou direção longe da frente) vira o corpo para lá e corre, de frente para a câmera; sem Shift, ou com um oponente a menos de 2,5 m, o S recua de frente para ele · Botão do meio / Home: câmera volta para trás do boneco (suave; o mouse cancela)',
  )
  // the page's own keys in the room's help (F1): the mannequin's strikes and actions on the digits, its guard on the right button
  room.addKeyHelp?.(
    lang === 'en'
      ? '1-5: the mannequin\'s strikes (jab, punch, hook, uppercut, shove) · 6-8: with whoever is in front (wave, handshake, conversation) · 9: who acts (me / them on me) · 0: the old body / the mannequin · RMB with bare hands: guard (blocks their punches; looking down: low guard, covers stomach and ribs, leaves the face open) · looking down, 1-5 go to the stomach or the ribs · S or A/D as their punch winds up: dodge · K: front kick (rear leg) · K K quickly: side kick · Shift+K: roundhouse · J: foot sweep · Alt with any of them: the lead leg · looking down at the body (under its hips), the kicks go to the thigh · Shift + left click: shove with both hands (the body in front stumbles back in steps, stands firm if it is braced against a weak push, or falls sitting or on its back with its hands out; a body pressed against you may shove you the same way) · Shift+L: bout, two bodies about fight until one is knocked out (again: stop) · every blow counts on health, stamina and stun (bars at the top): a blocked one takes little, blows spend stamina, tired the guard drops and the blows slow, blows to the head in a row stun; at zero health or full stun the body is knocked out, falls the way it was hit, lies a few seconds and gets up (you too: the screen darkens and the view goes to the floor)'
      : '1-5: golpes do boneco (jab, soco, gancho, uppercut, empurrão) · 6-8: com quem está à frente (aceno, aperto de mão, conversa) · 9: quem age (eu / ele em mim) · 0: corpo antigo / boneco · botão direito com as mãos livres: guarda (bloqueia os socos deles; olhando para baixo: guarda baixa, cobre estômago e costelas e deixa o rosto aberto) · olhando para baixo, 1-5 vão no estômago ou na costela · S ou A/D no preparo do soco deles: esquiva · K: chute frontal (perna de trás) · K K rápido: chute lateral · Shift+K: chute circular · J: rasteira · Alt com qualquer um: a perna da frente · olhando para o corpo abaixo do quadril, os chutes vão na coxa · Shift + clique esquerdo: empurrar com as duas mãos (o corpo à frente tropeça para trás em passos, se firma se está em guarda e o empurrão é fraco, ou cai sentado ou de costas com as mãos amortecendo; um corpo colado em você pode te empurrar do mesmo jeito) · Shift+L: luta, dois bonecos lutam até um cair nocauteado (de novo: para) · todo golpe conta na saúde, no fôlego e no atordoamento (barras no alto): o bloqueado tira pouco, golpear gasta fôlego, cansado a guarda cai e os golpes ficam lentos, golpes seguidos na cabeça atordoam; com a saúde a zero ou o atordoamento cheio o corpo desmaia, cai para o lado do golpe, fica uns segundos no chão e levanta (você também: a tela escurece e a vista vai ao chão)',
  )
  // the fighting hand (play mode): right-handed (orthodox) or left-handed (southpaw)
  room.addKeyHelp?.(
    lang === 'en'
      ? 'Shift + H: fight left-handed / right-handed (southpaw: the right fist and foot ahead; the guard, the punches and the kicks are the mirror) · the bodies about are cast left-handed one in nine'
      : 'Shift + H: lutar canhoto / destro (canhoto: punho e pé direitos à frente; a guarda, os socos e os chutes são o espelho) · um em cada nove dos corpos em volta é canhoto',
  )
  // the street (bench: Rua: pedestres): walkers crossing in front of the player and the bumps (mannequin-street.ts of game-characters-three, the flow of game-crowd)
  room.addKeyHelp?.(
    lang === 'en'
      ? 'Bench "Street: walkers (bumps)" 10 / 30 / 60: walkers cross a street in front of you, each to its own destination, stepping round each other (and now and then failing to: a bump); walk or run (Shift) through them: a shoulder brushed is a jolt of the trunk, a harder bump a stumble of 1 to 3 steps or a fall, and the one bumped turns its head to look at you (now and then it stops and stares) · off: the street goes away'
      : 'Bancada "Rua: pedestres (esbarrões)" 10 / 30 / 60: pedestres atravessam uma rua à sua frente, cada um para o seu destino, desviando uns dos outros (e às vezes falhando: um esbarrão); ande ou corra (Shift) no meio deles: ombro raspado é um tranco do tronco, esbarrão mais forte é um cambaleio de 1 a 3 passos ou uma queda, e quem levou vira a cabeça para olhar (às vezes para e encara) · desligado: a rua some',
  )
  // the body on the floor (mannequin-prone.ts of game-characters-three, the stance machine of game-characters): C, C C, running + C C, C lying
  room.addKeyHelp?.(
    lang === 'en'
      ? 'On the floor: C once crouches (and again stands) · C twice quickly (within 0.3 s) lies the body face down · Shift (run) + C twice: dive, a fall forward that ends lying · lying: WASD crawls on the belly (about 0.35 m/s, no run, no jump), the mouse looks about · C lying: gets up (through hands and knees, kneeling and the crouch; a crouch if you were crouched) · a shove from behind also ends lying, and C gets up from there · the blows (digits, K, J) wait until you are up'
      : 'No chão: C uma vez agacha (e de novo levanta) · C duas vezes rápido (em 0,3 s) deita o corpo de bruços · Shift (corra) + C duas vezes: mergulho, queda para a frente que termina deitado · deitado: WASD rasteja de barriga (cerca de 0,35 m/s, sem correr nem pular), o mouse olha em volta · C deitado: levanta (passa por quatro apoios, ajoelhado e agachado; fica agachado se estava agachado) · empurrão por trás também termina deitado, e C levanta dali · os golpes (dígitos, K, J) esperam você levantar',
  )
  // on this page the room's body is the mannequin from the start (the old one only on the bench's button or the 0 key, to compare): in the mannequin area with the bodies about and the
  // pair, in the characters area alone. The digit row throws the mannequin's strikes and actions (the numpad too); with the old body the digits are the room's tool bar again.
  const mannequin = createMannequinTestModule({ locale: lang, child: AGE_PRESETS.find((preset) => preset.id === 'child'), defaultBody: true, tools, playerAvatar, obstacles: { box: (THREE, { w, h, d }) => wallPiece(THREE, { w, h, thickness: d }).build(THREE) }, streetGround: attachStreetStretch })
  mannequin.bodyIn(characters)
  const report = room.loadModule(characters)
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
