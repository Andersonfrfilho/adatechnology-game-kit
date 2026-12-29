// Light zombie bench: a flat floor, N zombies of the kit's undead pack on the mannequin, and the released weapons applied by click through the crowd's own damage path.
// No street, houses, vehicles or weapon models: what is on test is the zombie's walk, bite, reaction, lost limbs and fall.
import * as THREE from 'three'
import { createMannequinHorde } from '@adatechnology/game-characters-three'
import { undeadCrowdPack, drawUndeadLooks } from '@adatechnology/game-characters-undead'
import { createCrowd, createNavGrid, shootCrowd, rayHitCrowd, bladeHit, STATE } from '@adatechnology/game-crowd'
import MELEE from '../../../packages/game-weapons/src/data/melee-weapons.json'
import { createScenery } from './zombies-scenery.js'
import { blockWalls, hiddenDoorways, spawnPointOf } from './zombies-entrances.js'

const DEFAULT_COUNT = 10
const MAXIMUM_COUNT = 40
const SECONDS_BETWEEN_ARRIVALS = 1.2
const PELLETS = 9
const PELLET_SPREAD = 0.014
// each look is a body of its own to build when the page opens: a few is what a bench can afford
const DEFAULT_LOOKS = 3

// the file is a bare list today; `{ weapons }` is read too
const melee = /** @type {typeof MELEE & { weapons?: typeof MELEE }} */ (MELEE)
const meleeList = /** @type {typeof MELEE} */ (Array.isArray(MELEE) ? MELEE : Object.values(melee.weapons ?? melee))
const meleeOf = (/** @type {string} */ id) => meleeList.find((weapon) => weapon.id === id)

const WEAPONS = [
  { id: 'pistol', label: 'Pistola 9 mm', kind: 'round', energy: 480, mass: 8, caliberId: '9x19' },
  { id: 'shotgun', label: 'Calibre 12', kind: 'buck', energy: 280, mass: 3.5, caliberId: '12ga' },
  { id: 'tactical_knife', label: 'Faca', kind: 'blade' },
  { id: 'hatchet', label: 'Machadinha', kind: 'blade' },
  { id: 'police_baton', label: 'Cassetete', kind: 'blade' },
  { id: 'iron_pipe', label: 'Cano de ferro', kind: 'blade' },
  { id: 'katana', label: 'Katana', kind: 'blade' },
]

const query = new URLSearchParams(location.search)
const state = {
  count: Math.min(MAXIMUM_COUNT, Math.max(1, Number(query.get('zumbis')) || DEFAULT_COUNT)),
  weapon: WEAPONS[0],
  timeScale: 1,
  isAttacking: true,
}

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0d12)
scene.fog = new THREE.Fog(0x0b0d12, 10, 28)
const scenery = createScenery(THREE, scene)
const marker = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 32), new THREE.MeshBasicMaterial({ color: 0xffd27a }))
marker.rotation.x = -Math.PI / 2
marker.position.y = 0.005
scene.add(marker)
/** @type {{ line: import('three').Line<import('three').BufferGeometry, import('three').LineBasicMaterial>, seconds: number }[]} */
const tracers = []

const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 80)
const orbit = { yaw: 0.6, pitch: 0.35, distance: 7 }
function placeCamera() {
  const flat = Math.cos(orbit.pitch) * orbit.distance
  camera.position.set(Math.sin(orbit.yaw) * flat, 0.9 + Math.sin(orbit.pitch) * orbit.distance, Math.cos(orbit.yaw) * flat)
  camera.lookAt(0, 0.9, 0)
}
function resize() {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

const target = {
  state: { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 },
  grab(/** @type {number} */ by) { this.state.grabbedBy = by },
  hurt() {},
  knock() {},
  release() { this.state.grabbedBy = -1 },
}

/** @typedef {{ group: import('three').Group, crowd: import('@adatechnology/game-crowd').Crowd, horde: import('@adatechnology/game-characters-three').MannequinHorde }} BenchWorld */
/** @type {BenchWorld | null} */
let world = null
const loading = /** @type {HTMLElement} */ (document.getElementById('loading'))
function showLoading(/** @type {string} */ message) {
  /** @type {HTMLParagraphElement} */ (loading.querySelector('p')).textContent = message
  loading.hidden = false
}
// the warm-up holds the main thread, so the message has to reach the screen before it starts
const nextPaint = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)))

async function restart() {
  if (world) {
    world.horde.dispose()
    scene.remove(world.group)
    world = null
  }
  target.state.grabbedBy = -1
  const group = new THREE.Group()
  scene.add(group)
  const grid = createNavGrid({ size: 64 })
  blockWalls(grid)
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 9, capacity: state.count, grid, target })
  const horde = createMannequinHorde({ THREE, scene: group, crowd, looks: drawUndeadLooks(84).slice(0, Number(query.get('visuais')) || DEFAULT_LOOKS) })
  showLoading(`Preparando ${state.count} zumbis… pode levar 1 minuto`)
  await nextPaint()
  await horde.warm()
  world = { group, crowd, horde }
  loading.hidden = true
}

// one at a time through a doorway the camera cannot see into, until the hall holds the chosen number; none appears while every doorway is in view
let secondsToArrival = 0
function bringIn(/** @type {number} */ delta) {
  secondsToArrival -= delta
  const { crowd } = /** @type {BenchWorld} */ (world)
  if (secondsToArrival > 0 || crowd.store.n >= state.count) return
  const doorways = hiddenDoorways(THREE, camera)
  if (!doorways.length) return
  const { x, z } = spawnPointOf(doorways[Math.floor(Math.random() * doorways.length)])
  const agent = crowd.spawn(x, z, 0)
  if (agent >= 0) crowd.store.state[agent] = STATE.CHASE
  secondsToArrival = SECONDS_BETWEEN_ARRIVALS
}

function directionFrom(/** @type {PointerEvent} */ event) {
  const pointer = new THREE.Vector2((event.clientX / innerWidth) * 2 - 1, 1 - (event.clientY / innerHeight) * 2)
  const raycaster = new THREE.Raycaster()
  raycaster.setFromCamera(pointer, camera)
  return { origin: raycaster.ray.origin.toArray(), direction: raycaster.ray.direction.clone() }
}

function addTracer(/** @type {import('@adatechnology/game-contracts').Vec3} */ origin, /** @type {import('@adatechnology/game-contracts').Vec3} */ point) {
  const from = new THREE.Vector3(...origin).lerp(new THREE.Vector3(...point), 0.6)
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, new THREE.Vector3(...point)]), new THREE.LineBasicMaterial({ color: 0xffe6a0 }))
  scene.add(line)
  tracers.push({ line, seconds: 0.08 })
}

function attack(/** @type {PointerEvent} */ event) {
  if (!world) return
  const { crowd, horde } = world
  const { origin, direction } = directionFrom(event)
  const options = { bodyVolumes: (/** @type {number} */ agent) => horde.bodyVolumes(agent) }
  const weapon = state.weapon
  if (weapon.kind === 'blade') {
    const hit = rayHitCrowd(crowd.store, origin, direction.toArray(), options)
    if (!hit) return
    const { damage, energy } = /** @type {{ damage: string, energy: number }} */ (/** @type {NonNullable<ReturnType<typeof meleeOf>>} */ (meleeOf(weapon.id)).action)
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    const swing = direction.clone().multiplyScalar(0.4).addScaledVector(right, -1).normalize()
    bladeHit(crowd, hit.agent, { damage, energy, mass: /** @type {NonNullable<ReturnType<typeof meleeOf>>} */ (meleeOf(weapon.id)).mass, region: hit.region, point: hit.point, direction: swing.toArray() })
    addTracer(origin, hit.point)
    return
  }
  const pellets = weapon.kind === 'buck' ? PELLETS : 1
  for (let i = 0; i < pellets; i++) {
    const spread = direction.clone()
    if (i > 0) spread.x += Math.sin(i * 2.4) * PELLET_SPREAD * Math.sqrt(i / 3)
    if (i > 0) spread.y += Math.cos(i * 2.4) * PELLET_SPREAD * Math.sqrt(i / 3)
    const hit = shootCrowd(crowd, { origin, direction: spread.normalize().toArray(), energy: /** @type {number} */ (weapon.energy), mass: weapon.mass, caliberId: weapon.caliberId }, options)
    if (hit) addTracer(origin, hit.point)
  }
}

/** @type {{ x: number, y: number, hasMoved: boolean } | null} */
let drag = null
renderer.domElement.addEventListener('pointerdown', (event) => { drag = { x: event.clientX, y: event.clientY, hasMoved: false } })
addEventListener('pointermove', (event) => {
  if (!drag) return
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (!drag.hasMoved && Math.hypot(dx, dy) < 5) return
  drag = { x: event.clientX, y: event.clientY, hasMoved: true }
  orbit.yaw -= dx * 0.006
  orbit.pitch = Math.min(1.2, Math.max(0, orbit.pitch + dy * 0.004))
})
addEventListener('pointerup', (event) => {
  if (drag && !drag.hasMoved) attack(event)
  drag = null
})
renderer.domElement.addEventListener('wheel', (event) => { orbit.distance = Math.min(16, Math.max(2, orbit.distance + event.deltaY * 0.004)) }, { passive: true })

const panel = document.createElement('div')
panel.id = 'panel'
document.body.appendChild(panel)

function button(/** @type {string} */ label, /** @type {(element: HTMLButtonElement) => void} */ handleClick) {
  const element = document.createElement('button')
  element.textContent = label
  element.addEventListener('click', () => handleClick(element))
  panel.appendChild(element)
  return element
}
const weaponButtons = WEAPONS.map((weapon, index) =>
  button(`${index + 1} ${weapon.label}`, () => selectWeapon(index)))
function selectWeapon(/** @type {number} */ index) {
  state.weapon = WEAPONS[index]
  weaponButtons.forEach((element, i) => element.classList.toggle('on', i === index))
}
selectWeapon(0)
addEventListener('keydown', (event) => {
  const index = Number(event.key) - 1
  if (WEAPONS[index]) selectWeapon(index)
})
button('Câmera lenta', (element) => {
  state.timeScale = state.timeScale === 1 ? 0.25 : 1
  element.classList.toggle('on', state.timeScale !== 1)
})
button('Zumbis vêm morder', (element) => {
  state.isAttacking = !state.isAttacking
  target.state.alive = state.isAttacking
  element.classList.toggle('on', state.isAttacking)
}).classList.add('on')
const countInput = document.createElement('input')
countInput.type = 'range'
countInput.min = '1'
countInput.max = String(MAXIMUM_COUNT)
countInput.value = String(state.count)
const countLabel = document.createElement('span')
countLabel.textContent = `${state.count} zumbis`
countInput.addEventListener('input', () => { countLabel.textContent = `${countInput.value} zumbis` })
countInput.addEventListener('change', () => { state.count = Number(countInput.value); void restart() })
panel.append(countInput, countLabel)
button('Recomeçar', () => void restart())
const meter = document.createElement('span')
panel.appendChild(meter)

let last = performance.now()
let frames = 0
let elapsed = 0
renderer.setAnimationLoop((now) => {
  const real = Math.min(0.05, (now - last) / 1000)
  frames += 1
  elapsed += (now - last) / 1000
  last = now
  if (elapsed > 0.5) {
    meter.textContent = `${Math.round(frames / elapsed)} fps`
    frames = 0
    elapsed = 0
  }
  placeCamera()
  scenery.update(real, camera)
  if (world) {
    const delta = real * state.timeScale
    bringIn(delta)
    world.crowd.update(delta)
    world.horde.update(delta, { camera: { x: camera.position.x, z: camera.position.z }, viewYaw: orbit.yaw, target: target.state })
    // every corpse counts as in view: the bench keeps them on the floor
    world.crowd.updateCorpses(delta, () => true)
  }
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].seconds -= real
    if (tracers[i].seconds > 0) continue
    scene.remove(tracers[i].line)
    tracers[i].line.geometry.dispose()
    tracers[i].line.material.dispose()
    tracers.splice(i, 1)
  }
  renderer.render(scene, camera)
})

;/** @type {Window & { zombieBench?: { readonly world: BenchWorld | null, camera: import('three').PerspectiveCamera } }} */ (window).zombieBench = { get world() { return world }, camera }
void restart()
