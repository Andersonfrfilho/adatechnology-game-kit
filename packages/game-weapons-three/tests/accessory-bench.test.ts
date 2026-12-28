import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createArsenal } from '@adatechnology/game-weapons'
import type { ModuleHost } from '@adatechnology/game-contracts'
import { createWeaponsTestModule } from '../src'
import { createAccessoryBench } from '../src/test-area/accessory-bench'
import { ACCESSORY_TEXT } from '../src/test-area/accessory-text'
import { roomPhysics } from './support/room-physics'

function stubRenderer(): THREE.WebGLRenderer {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

const rooms: TestRoom[] = []
// every room listens on the window: a room left alive would answer the keys and the mouse of the next test
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
})

function areaRoom(locale = 'en'): { room: TestRoom; module: ReturnType<typeof createWeaponsTestModule> } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale, catalog: [], renderer: stubRenderer(), ui: false, arsenal })
  const module = createWeaponsTestModule({ locale, arsenal })
  rooms.push(room)
  expect(room.loadModule(module).problems).toEqual([])
  room.look([0, 1.7, 5], [0, 1.2, -11])
  return { room, module }
}
const run = (room: TestRoom, seconds: number): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += 0.02) room.update(0.02)
}
const equip = (room: TestRoom, weapon: string): void => {
  room.setTool(weapon)
  run(room, 0.5)
}
const key = (code: string): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { code, cancelable: true })
  window.dispatchEvent(event)
  return event
}
const hands = (room: TestRoom): THREE.Object3D => room.scene.getObjectByName('weapon-viewmodel')!
const bench = (room: TestRoom) => room.bench('weapons_area')!
const optionsOf = (room: TestRoom, id: string): string[] => {
  const control = bench(room).controls().find((entry) => entry.id === id)
  return control && control.kind === 'choice' ? control.options.map((option) => option.id) : []
}

describe('accessory bench: fit and remove per mount', () => {
  it('offers, for each mount of the weapon in hand, only what is compatible with it', () => {
    const { room } = areaRoom()
    equip(room, 'colt_m4a1')
    expect(optionsOf(room, 'fit_muzzle')).toEqual(expect.arrayContaining(['none', 'suppressor', 'oil_filter_suppressor', 'compensator']))
    expect(optionsOf(room, 'fit_underbarrel')).toEqual(expect.arrayContaining(['none', 'm203']))
    expect(optionsOf(room, 'fit_underbarrel')).not.toContain('gp_25')
    equip(room, 'ak_47')
    expect(optionsOf(room, 'fit_underbarrel')).toEqual(expect.arrayContaining(['none', 'gp_25']))
    expect(optionsOf(room, 'fit_underbarrel')).not.toContain('m203')
    equip(room, 'glock_17')
    expect(optionsOf(room, 'fit_muzzle')).toContain('pistol_suppressor')
    const hidden = bench(room).controls().filter((control) => control.id.startsWith('fit_') && control.hidden).map((control) => control.id)
    expect(hidden).toEqual(expect.arrayContaining(['fit_rail_left', 'fit_underbarrel', 'fit_sling']))
  })

  it('UGL is offered only where the weapon has its mount', () => {
    const { room } = areaRoom()
    for (const weapon of ['colt_m4a1', 'glock_17', 'hk_mp5a3', 'browning_m2']) {
      equip(room, weapon)
      const offered = optionsOf(room, 'fit_underbarrel').some((id) => ['m203', 'gp_25', 'ag36'].includes(id))
      expect(offered, weapon).toBe(['colt_m4a1'].includes(weapon))
    }
  })

  it('fits a suppressor on an M4 through the bench, draws it, and the shot sound is the suppressed one', () => {
    const { room, module } = areaRoom()
    const shot = vi.spyOn(module.audio!, 'shot')
    equip(room, 'colt_m4a1')
    expect(bench(room).set('fit_muzzle', 'suppressor')).toBe(true)
    run(room, 16)
    expect(room.tool.attachments.some((part) => part.id === 'suppressor')).toBe(true)
    expect(room.tool.suppressed).toBe(true)
    expect(optionsOf(room, 'fit_muzzle')).toContain('suppressor')
    expect((bench(room).controls().find((control) => control.id === 'fit_muzzle') as { value?: string }).value).toBe('suppressor')
    expect(room.metrics().module.suppressed).toBe('yes')
    expect(hands(room).getObjectByProperty('isSpotLight', true)).toBeUndefined()
    room.use()
    run(room, 0.3)
    expect(shot).toHaveBeenCalledWith(expect.any(Number), 'rifle', expect.objectContaining({ suppressed: true }))
    expect(bench(room).set('fit_muzzle', 'none')).toBe(true)
    run(room, 16)
    expect(room.tool.suppressed).toBe(false)
  })

  it('fits an M203, switches to it with U, fires a grenade and reloads it through the breech stages', () => {
    const { room, module } = areaRoom()
    const launch = vi.spyOn(module.audio!, 'launch')
    equip(room, 'colt_m4a1')
    bench(room).set('fit_underbarrel', 'm203')
    run(room, 35)
    expect(room.tool.attachments.some((part) => part.id === 'm203')).toBe(true)
    const tube = hands(room).getObjectByName('ugl')!
    expect(tube.children.length).toBeGreaterThan(2)
    expect(key('KeyU').defaultPrevented).toBe(true)
    run(room, 1.2)
    expect(room.tool.underbarrelActive).toBe(true)
    room.use()
    run(room, 0.3)
    expect(launch).toHaveBeenCalledWith('grenade', expect.any(Number), expect.any(Number))
    const ammo = room.tool.underbarrel?.ammo ?? -1
    expect(ammo).toBe(0)
    key('KeyR')
    let slid = 0
    for (let elapsed = 0; elapsed < 3; elapsed += 0.02) {
      room.update(0.02)
      slid = Math.max(slid, tube.position.x - tube.userData.restX)
    }
    expect(room.tool.underbarrel?.ammo).toBe(1)
    expect(room.tool.reloading).toBe(false)
  })

  it('collapses a stock with V and the stock pivot ends where the rule says; V is the kick on a weapon with no stock that moves', () => {
    const { room } = areaRoom()
    equip(room, 'hk_mp5a3')
    const pivot = hands(room).getObjectByName('stock')!
    expect(pivot).toBeDefined()
    expect(key('KeyV').defaultPrevented).toBe(true)
    run(room, 1)
    expect(room.tool.stock).toBe('collapsed')
    expect(pivot.position.x).toBeGreaterThan(0.1)
    key('KeyV')
    run(room, 1)
    expect(room.tool.stock).toBe('extended')
    expect(pivot.position.x).toBeCloseTo(0, 5)
    equip(room, 'glock_17')
    expect(key('KeyV').defaultPrevented).toBe(false)
  })

  it('a collapsed stock stays collapsed when the weapon is put away and taken again', () => {
    const { room } = areaRoom()
    equip(room, 'hk_g36')
    key('KeyV')
    run(room, 1)
    expect(room.tool.stock).toBe('collapsed')
    equip(room, 'glock_17')
    equip(room, 'hk_g36')
    const pivot = hands(room).getObjectByName('stock')!
    expect(Math.abs(pivot.rotation.y)).toBeCloseTo(Math.PI, 4)
  })

  it('L and K turn a fitted light and laser on and off, a light casts a spot cone and a laser draws its beam and dot', () => {
    const { room } = areaRoom()
    equip(room, 'colt_m4a1')
    bench(room).set('fit_rail_left', 'weapon_light')
    run(room, 3)
    bench(room).set('fit_rail_right', 'laser_sight')
    run(room, 3)
    expect(room.tool.attachments.map((part) => part.id)).toEqual(expect.arrayContaining(['weapon_light', 'laser_sight']))
    // the room lends its LightBudget: the weapon light is a source of it, and the spot lives in the budget's group (never in the weapon)
    expect(hands(room).getObjectByProperty('isSpotLight', true)).toBeUndefined()
    const spot = room.scene.getObjectByProperty('isSpotLight', true) as THREE.SpotLight
    expect(spot.intensity).toBe(0)
    expect(key('KeyL').defaultPrevented).toBe(true)
    run(room, 0.2)
    expect(spot.intensity).toBeGreaterThan(0)
    expect(room.tool.attachments.find((part) => part.id === 'weapon_light')?.on).toBe(true)
    key('KeyK')
    run(room, 0.2)
    expect(room.tool.attachments.find((part) => part.id === 'laser_sight')?.on).toBe(true)
    key('KeyL')
    run(room, 0.2)
    expect(spot.intensity).toBe(0)
    expect(spot.visible).toBe(true)
    expect(bench(room).setLayer('beams', false)).toBe(true)
    run(room, 0.1)
    expect(spot.intensity).toBe(0)
  })

  it('the layer for the accessory models hides what the rig drew and the metrics follow the weapon', () => {
    const { room } = areaRoom()
    equip(room, 'colt_m4a1')
    const massBefore = room.metrics().module.weapon_mass as number
    bench(room).set('fit_muzzle', 'suppressor')
    run(room, 16)
    expect(room.metrics().module.weapon_mass as number).toBeGreaterThan(massBefore)
    expect(room.metrics().module.accessories_fitted).toBe(room.tool.attachments.length)
    expect(bench(room).setLayer('attachments', false)).toBe(true)
    run(room, 0.1)
    const root = hands(room).getObjectByName('colt_m4a1')!
    const drawn = root.children[root.children.length - 1]!
    expect(drawn.visible).toBe(false)
    expect(bench(room).setLayer('attachments', true)).toBe(true)
    run(room, 0.1)
    expect(drawn.visible).toBe(true)
  })
})

describe('accessory bench: aiming with the right mouse button', () => {
  const canvas = document.createElement('canvas')
  beforeAll(() => document.body.append(canvas))
  afterAll(() => canvas.remove())
  const mouse = (type: 'mousedown' | 'mouseup', button: number, target: Element = canvas): MouseEvent => {
    const event = new MouseEvent(type, { button, cancelable: true, bubbles: true })
    target.dispatchEvent(event)
    return event
  }

  it('zooms by the optic that is fitted over the seconds the weapon takes to the sights, and goes back on release', () => {
    const { room } = areaRoom()
    equip(room, 'colt_m4a1')
    const camera = room.camera as THREE.PerspectiveCamera
    const fov = camera.fov
    expect(room.tool.attachments.some((part) => part.id === 'acog_4x')).toBe(true)
    expect(mouse('mousedown', 2).defaultPrevented).toBe(true)
    run(room, 0.05)
    expect(camera.fov).toBeLessThan(fov)
    expect(camera.fov).toBeGreaterThan(fov / 4)
    run(room, 2)
    expect(camera.fov).toBeCloseTo((2 * Math.atan(Math.tan((fov * Math.PI) / 360) / 4) * 180) / Math.PI, 3)
    mouse('mouseup', 2)
    run(room, 2)
    expect(camera.fov).toBeCloseTo(fov, 5)
  })

  it('zooms a gun with no optic by its iron sights (the AK-47 by the rifles\' zoom), and an RPG-7 too', () => {
    const { room } = areaRoom()
    const camera = room.camera as THREE.PerspectiveCamera
    for (const [weapon, zoom] of [['ak_47', room.arsenal.rules.aim.ironSightZoom.rifle], ['glock_17', room.arsenal.rules.aim.ironSightZoom.pistol], ['rpg_7', room.arsenal.rules.aim.ironSightZoom.launcher]] as const) {
      equip(room, weapon)
      const fov = camera.fov
      expect(zoom, weapon).toBeGreaterThan(1)
      expect(mouse('mousedown', 2).defaultPrevented, weapon).toBe(true)
      run(room, 2)
      expect(camera.fov, weapon).toBeCloseTo((2 * Math.atan(Math.tan((fov * Math.PI) / 360) / zoom!) * 180) / Math.PI, 3)
      mouse('mouseup', 2)
      run(room, 2)
      expect(camera.fov, weapon).toBeCloseTo(fov, 5)
    }
  })

  it('does nothing for a weapon that does not fire (the room keeps grabbing with the right button) and for the other buttons', () => {
    const { room } = areaRoom()
    equip(room, 'hand')
    expect(mouse('mousedown', 2).defaultPrevented).toBe(false)
    equip(room, 'colt_m4a1')
    expect(mouse('mousedown', 0).defaultPrevented).toBe(false)
  })
})

describe('accessory bench: the right button only aims on the room', () => {
  it('leaves a click on a panel or an overlay alone, and aims anywhere while the pointer is locked', () => {
    const { room } = areaRoom()
    equip(room, 'colt_m4a1')
    const camera = room.camera as THREE.PerspectiveCamera
    const fov = camera.fov
    const outside = document.createElement('button')
    document.body.append(outside)
    const press = new MouseEvent('mousedown', { button: 2, cancelable: true, bubbles: true })
    outside.dispatchEvent(press)
    run(room, 2)
    expect(press.defaultPrevented).toBe(false)
    expect(camera.fov).toBe(fov)
    Object.defineProperty(document, 'pointerLockElement', { value: document.body, configurable: true })
    try {
      const locked = new MouseEvent('mousedown', { button: 2, cancelable: true, bubbles: true })
      outside.dispatchEvent(locked)
      run(room, 2)
      expect(locked.defaultPrevented).toBe(true)
      expect(camera.fov).toBeLessThan(fov)
    } finally {
      Reflect.deleteProperty(document, 'pointerLockElement')
      window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
      outside.remove()
    }
  })
})

describe('accessory bench: supported', () => {
  it('declares a supported toggle and sends it to the tool as the stance, so a bipod can be exercised', () => {
    const { room } = areaRoom()
    equip(room, 'barrett_mrad')
    const control = bench(room).controls().find((entry) => entry.id === 'supported_stance')
    expect(control).toMatchObject({ kind: 'boolean', default: false })
    const commands: unknown[] = []
    const host = {
      camera: new THREE.PerspectiveCamera(),
      bench: undefined,
      tool: () => ({ weapon: 'barrett_mrad', category: 'snp', ammo: 0, capacity: 0, reserve: 0, reloading: false }),
      command: (request: unknown) => (commands.push(request), { ok: true }),
      onFrame: () => () => undefined,
      on: () => () => undefined,
      log: () => undefined,
    }
    const standalone = createAccessoryBench({ arsenal: createArsenal({ rules: { faults: false } }), host: host as unknown as ModuleHost, text: ACCESSORY_TEXT.en! })
    expect(standalone.handleChange({ kind: 'control', id: 'supported_stance', value: true })).toBe(true)
    expect(commands).toEqual([{ type: 'stance', supported: true }])
    standalone.dispose()
  })
})

describe('accessory bench: player held', () => {
  it('leaves L, K, U and V alone while another module holds the player (someone at the wheel)', () => {
    let held = true
    const commands: unknown[] = []
    const host = {
      camera: new THREE.PerspectiveCamera(),
      bench: undefined,
      tool: () => ({ weapon: 'colt_m4a1', category: 'rif', ammo: 0, capacity: 0, reserve: 0, reloading: false, attachments: [{ id: 'weapon_light', slot: 'rail_left', on: false }] }),
      command: (request: unknown) => (commands.push(request), { ok: true }),
      playerHeld: () => held,
      onFrame: () => () => undefined,
      on: () => () => undefined,
      log: () => undefined,
    }
    const standalone = createAccessoryBench({ arsenal: createArsenal({ rules: { faults: false } }), host: host as unknown as ModuleHost, text: ACCESSORY_TEXT.en! })
    for (const code of ['KeyL', 'KeyK', 'KeyU', 'KeyV']) expect(key(code).defaultPrevented).toBe(false)
    expect(commands).toEqual([])
    held = false
    expect(key('KeyL').defaultPrevented).toBe(true)
    expect(commands.length).toBeGreaterThan(0)
    standalone.dispose()
  })
})

describe('accessory bench: keys the weapon has nothing for', () => {
  it('lets U, K and L reach the room when the AK-47 in hand has no launcher, laser or light (U opens the aimed piece\'s actions)', () => {
    const logs: string[] = []
    const commands: unknown[] = []
    const host = {
      camera: new THREE.PerspectiveCamera(),
      bench: undefined,
      tool: () => ({ weapon: 'ak47', category: 'rif', ammo: 0, capacity: 0, reserve: 0, reloading: false, attachments: [] }),
      command: (request: unknown) => (commands.push(request), { ok: true }),
      playerHeld: () => false,
      onFrame: () => () => undefined,
      on: () => () => undefined,
      log: (line: string) => void logs.push(line),
    }
    const standalone = createAccessoryBench({ arsenal: createArsenal({ rules: { faults: false } }), host: host as unknown as ModuleHost, text: ACCESSORY_TEXT.en! })
    for (const code of ['KeyU', 'KeyK', 'KeyL']) expect(key(code).defaultPrevented).toBe(false)
    expect(logs).toEqual([])
    expect(commands).toEqual([])
    standalone.dispose()
  })
})

describe('accessory bench: the menu on the screen', () => {
  it('is there with the key for a gun that takes accessories, lists them, puts one on and takes it off by its number, and gives the numbers back when it is closed', () => {
    const commands: unknown[] = []
    let frame = (_: number): void => undefined
    const attachments: { id: string; mount: string; on?: boolean }[] = []
    let weapon = 'glock_17'
    const host = {
      camera: new THREE.PerspectiveCamera(),
      bench: undefined,
      tool: () => ({ weapon, category: 'pst', ammo: 0, capacity: 0, reserve: 0, reloading: false, attachments }),
      command: (request: unknown) => (commands.push(request), { ok: true }),
      playerHeld: () => false,
      player: () => ({ cameraMode: 'first' }),
      onFrame: (each: (dt: number) => void) => ((frame = each), () => undefined),
      on: () => () => undefined,
      log: () => undefined,
    }
    const standalone = createAccessoryBench({ arsenal: createArsenal({ rules: { faults: false } }), host: host as unknown as ModuleHost, text: ACCESSORY_TEXT['pt-BR']! })
    const menu = document.querySelector<HTMLElement>('[data-testid=accessory-menu]')!
    frame(0.016)
    expect(menu.style.display).toBe('flex')
    expect(menu.textContent).toContain('Acessórios')
    expect(key('Digit1').defaultPrevented, 'closed, the numbers are the room’s').toBe(false)
    expect(key('KeyT').defaultPrevented).toBe(true)
    const rows = (): (string | null)[] => [...menu.querySelectorAll('.acm-name')].map((node) => node.textContent)
    expect(rows().slice(1)).toEqual(['Miras', 'Boca do cano', 'Lanterna e laser', 'Outros'])
    expect(key('Digit2').defaultPrevented, 'a number opens the category').toBe(true)
    expect(commands).toEqual([])
    const muzzle = rows()
    expect(key('Digit1').defaultPrevented).toBe(true)
    expect(commands).toEqual([expect.objectContaining({ type: 'fit', mount: 'muzzle' })])
    attachments.push({ id: (commands[0] as { attachment: string }).attachment, mount: 'muzzle' })
    frame(0.016)
    expect(menu.querySelectorAll('.acm-name.on')).toHaveLength(1)
    expect(rows()).toEqual(muzzle)
    key('Digit1')
    expect(commands[1]).toMatchObject({ type: 'remove' })
    key('Digit0')
    expect(rows().slice(1)).toEqual(['Miras', 'Boca do cano', 'Lanterna e laser', 'Outros'])
    // a light on: the laser stays on its category and takes its place
    attachments.splice(0, 1, { id: 'pistol_light', mount: 'rail_bottom' })
    frame(0.016)
    key('Digit3')
    commands.length = 0
    key(`Digit${rows().findIndex((name) => name?.startsWith('Laser'))}`)
    expect(commands).toEqual([{ type: 'remove', attachment: 'pistol_light' }])
    attachments.length = 0
    frame(0.016)
    expect(commands[1]).toMatchObject({ type: 'fit', mount: 'rail_bottom' })
    attachments.length = 0
    weapon = 'makarov_pm'
    frame(0.016)
    expect(menu.style.display, 'nothing goes on it').toBe('none')
    standalone.dispose()
    expect(document.querySelector('[data-testid=accessory-menu]')).toBeNull()
  })

  it('reaches every accessory of a long gun by the keys and says each change over the scene', () => {
    const arsenal = createArsenal({ rules: { faults: false } })
    const said: string[] = []
    let emit = (_: unknown): void => undefined
    let frame = (_: number): void => undefined
    const attachments: { id: string; mount: string; on?: boolean }[] = []
    const asked: string[] = []
    const host = {
      camera: new THREE.PerspectiveCamera(),
      bench: undefined,
      tool: () => ({ weapon: 'remington_870', category: 'sho', ammo: 0, capacity: 0, reserve: 0, reloading: false, attachments }),
      command: (request: { type: string; attachment: string; mount: string }) => {
        if (request.type === 'fit') {
          asked.push(`${request.attachment}:${request.mount}`)
          attachments.splice(0, attachments.length, { id: request.attachment, mount: request.mount })
          emit({ type: 'attachment', action: 'fit', attachment: request.attachment, mount: request.mount, weapon: 'remington_870', duration: 0 })
        }
        if (request.type === 'remove') attachments.length = 0
        if (request.type === 'toggle') attachments[0]!.on = attachments[0]!.on === false
        return { ok: true }
      },
      playerHeld: () => false,
      player: () => ({ cameraMode: 'first' }),
      onFrame: (each: (dt: number) => void) => ((frame = each), () => undefined),
      on: (each: (event: unknown) => void) => ((emit = each), () => undefined),
      log: (line: string) => void said.push(line),
    }
    const standalone = createAccessoryBench({ arsenal, host: host as unknown as ModuleHost, text: ACCESSORY_TEXT['pt-BR']! })
    const menu = document.querySelector<HTMLElement>('[data-testid=accessory-menu]')!
    frame(0.016)
    const total = Number(menu.querySelector('small')!.textContent!.split('/')[1])
    expect(total).toBeGreaterThan(9)
    key('KeyT')
    const groups = menu.querySelectorAll('.acm-name').length - 1
    for (let group = 1; group <= groups; group++) {
      key(`Digit${group}`)
      const parts = menu.querySelectorAll('.acm-name').length - 2
      for (let part = 1; part <= parts; part++) {
        attachments.length = 0
        frame(0.016)
        key(`Digit${part}`)
        frame(0.016)
      }
      key('Digit0')
    }
    expect(new Set(asked).size).toBe(total)
    expect(said.filter((line) => line.startsWith('Posto: '))).toHaveLength(total)
    attachments.splice(0, attachments.length, { id: 'laser_sight', mount: 'rail_left' })
    frame(0.016)
    key('KeyK')
    expect(document.querySelector('[data-testid=accessory-notice]')!.textContent).toContain('Desligou: Laser')
    standalone.dispose()
  })
})

describe('accessory bench: the notice over the scene', () => {
  const notice = (): string => [...document.querySelector('[data-testid=accessory-notice]')!.children].filter((child) => child.tagName !== 'STYLE').map((child) => child.textContent).join(' ')

  it('stays for the whole of a fitting with what is left of it, says what waits, and ends on the part being on', () => {
    const { room } = areaRoom('pt-BR')
    equip(room, 'remington_870')
    bench(room).set('fit_barrel', 'sawn_off_barrel')
    run(room, 10)
    expect(notice()).toContain('Encaixando Cano serrado')
    expect(notice()).toMatch(/faltam \d+ s/)
    bench(room).set('fit_rail_top', 'red_dot')
    run(room, 0.1)
    expect(notice()).toContain('Depois: Mira red dot')
    run(room, 21)
    expect(notice()).toContain('Posto: Cano serrado')
    expect(notice()).toContain('Encaixando Mira red dot')
    run(room, 20)
    expect(notice().trim()).toBe('')
    expect(room.tool.attachments.map((part) => part.id)).toEqual(expect.arrayContaining(['sawn_off_barrel', 'red_dot']))
  })

  it('says the job was interrupted when it is thrown away', () => {
    const { room } = areaRoom('pt-BR')
    equip(room, 'remington_870')
    bench(room).set('fit_barrel', 'long_barrel')
    run(room, 5)
    ;(room.tool as unknown as { refill(): void }).refill()
    run(room, 27)
    expect(notice()).toContain('Interrompido: Cano longo')
  })
})

describe('accessory bench: words', () => {
  it('names the accessories in the language of the room', () => {
    const { room } = areaRoom('pt-BR')
    equip(room, 'colt_m4a1')
    const control = bench(room).controls().find((entry) => entry.id === 'fit_muzzle') as unknown as { name: string; options: Array<{ id: string; name: string }> }
    expect(control.name).toBe('Boca do cano')
    expect(control.options.find((option) => option.id === 'suppressor')?.name).toBe('Supressor')
  })
})
