// Every way the dead have of standing, of walking and of having a foot broken, each with its button: what a body goes through by itself, one at a time (`horde.showAs`).
import { skeleton } from '@adatechnology/game-characters'

const RIGHT_ANGLE = Math.PI / 2
const ARMS = {
  hang: 'soltos', hooked_left: 'gancho esq.', hooked_right: 'gancho dir.', reach: 'à frente', reach_left: 'esq. à frente', reach_right: 'dir. à frente',
}
const { crooked, twisted } = skeleton.UNDEAD_STANCE_COUNTS
/** @typedef {[id: string, label: string, shown: import('@adatechnology/game-characters-three').HordeLookAt & { isWalking?: boolean }]} Way */
/** @type {Way[]} */
const stances = [
  ...Array.from({ length: crooked }, (_, n) => /** @type {Way} */ ([`stance_${n}`, `Torto ${n + 1}`, { stance: n }])),
  ...Array.from({ length: twisted }, (_, n) => /** @type {Way} */ ([`stance_${crooked + n}`, `Retorcido ${n + 1}`, { stance: crooked + n }])),
]
/** @type {Way[]} */
const walks = skeleton.UNDEAD_WALKS.map(({ dead }, n) => {
  const arms = Object.values(ARMS)[n % Object.keys(ARMS).length]
  return /** @type {Way} */ ([`walk_${n}`, `Arrasta ${dead === 'L' ? 'esq.' : 'dir.'}, braços ${arms}`, { walk: n }])
})
/** @type {Way[]} */
const feet = [
  ['foot_left_out', 'Esq. para fora', { feet: [RIGHT_ANGLE, 0], isWalking: true }],
  ['foot_left_in', 'Esq. para dentro', { feet: [-RIGHT_ANGLE, 0], isWalking: true }],
  ['foot_right_out', 'Dir. para fora', { feet: [0, -RIGHT_ANGLE], isWalking: true }],
  ['foot_right_in', 'Dir. para dentro', { feet: [0, RIGHT_ANGLE], isWalking: true }],
  ['foot_still', 'Parado, esq. fora', { stance: crooked, feet: [RIGHT_ANGLE, 0], isWalking: true }],
]
/** @type {[title: string, ways: Way[]][]} */
const WAYS = [['Jeito de ficar', stances], ['Jeito de andar', walks], ['Pé quebrado', feet]]

/** Groups of buttons: `[title, [id, label][]][]`. */
export const WAY_GROUPS = WAYS.map(([title, ways]) => [title, ways.map(([id, label]) => [id, label])])
/** By the id of its button, what the horde is told. */
export const WAY_OF = new Map(WAYS.flatMap(([, ways]) => ways.map(([id, , shown]) => [id, shown])))
