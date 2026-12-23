import type { ControlValue } from '@adatechnology/game-contracts'
import { createVitalsPanel } from '@adatechnology/game-player/hud'
import type { PlayerHudView } from '@adatechnology/game-player/hud'
import { createBenchPanel } from './bench-panel'
import type { BenchView, MetricRow } from './bench-panel'
import type { WritableLog } from './log'
import { createKeyLegend, KEY_LEGEND_CSS } from './key-legend'
import { createTestTablePanel, TEST_TABLE_CSS } from './test-table-panel'
import { createToolMenu, TOOL_MENU_CSS } from './tool-menu'
import type { ToolMenuGroup, ToolMenuPick } from './tool-menu'
import type { TestTable } from './test-table'
import type { RoomStrings } from './locale'
import type { AnimationInfo, LogEntry, ScenarioReport, TestRoomItem, TestRoomScenario } from './types'

export interface InspectInfo {
  object: string
  objectId: string
  part: string
  material: string
  status: string
  hp: number
  maxHp: number
  temperature: number
  burning: boolean
  char: number
  melt: number
  liters?: number
  dents: number
  holes: number
  cracks: number
  mass: number
  /** Structural load in kg and stress (load / capacity) when the core reports them. */
  load?: number
  stress?: number
  joints: Array<{ id: string; kind: string; tools: string[]; open: boolean; progress: number }>
  note?: string
  /** Thumbnail of the aimed item (`TestRoomItem.thumbnail`). */
  thumbnail?: string
  /** Author and licence of the thumbnail (`TestRoomItem.thumbnailCredit`). */
  thumbnailCredit?: string
  distance: number
  /** Set when the aim rests on the floor: what the ground is there (the room's terrain) instead of an object's part. */
  ground?: GroundInspect
}

/** The floor under the aim: its profile, the layer a blow reaches now and what has been done to it. */
export interface GroundInspect {
  /** Name of the ground profile (Dirt, Concrete slab). */
  surface: string
  /** Name of the material exposed at that point (the turf, or the soil under it once dug). */
  material: string
  /** Metres dug out under the untouched surface. */
  dug: number
  /** Metres left before the digging limit (bedrock, or the bottom of a slab). */
  remaining: number
  /** 0..1, how burnt the surface is. */
  scorch: number
}

export interface HudState {
  toolName: string
  toolId: string
  ammo: string
  slots: Array<{ name: string; thumbnail?: string | undefined }>
  slot: number
  page: number
  pages: number
  status: string
  progress: { label: string; value: number } | null
  held: { name: string; uses: Array<{ key: string; label: string }>; weapon?: string; using: string } | null
  inspect: InspectInfo | null
  /** Animations of the aimed or held item. */
  animations: AnimationInfo | null
  locked: boolean
  timeScale: number
  fast: boolean
  tap: boolean
  /** The strike combo (`strikeCombo`) is on; null when the room has none. */
  combo?: boolean | null
  /** The room's blast options that are on. */
  blast: { shelter: boolean; fragmentHits: boolean; confinement: boolean }
  quality: string
  objects: number
  /** The view when the room has a body (`null`: no body, no shortcut). */
  camera: 'first' | 'third' | 'front' | null
  /** The body's health, hunger and thirst (game-player `PlayerHudView`), drawn at the bottom left; absent, no box. */
  vitals?: PlayerHudView
}

export interface UiOptions {
  container: HTMLElement
  /** The language of the body's box (`pt-BR` or `en`). Default `en`. */
  locale?: string
  strings: RoomStrings
  t: (key: string, vars?: Record<string, string | number>) => string
  log: WritableLog
  /** The NDJSON of the earlier session that froze, when there is one: the log panel offers it for download. */
  previousLog?: () => string | undefined
  /** Shown in the bench panel under the room's counters (the GPU switch). */
  benchExtra?: HTMLElement
  groups: () => Map<string, TestRoomItem[]>
  loadout: () => Array<{ id: string; name: string }>
  onSpawn: (itemId: string) => void
  onEquip: (itemId: string) => void
  onClear: () => void
  onResetAll: () => void
  onSlow: (on: boolean) => void
  onFast: (on: boolean) => void
  onQuality: (q: 'low' | 'medium' | 'high') => void
  quality: 'low' | 'medium' | 'high'
  /** Opens the graphics screen: the button takes the place of the quality select. Absent: the select. */
  onGraphics?: () => void
  scenarios: () => TestRoomScenario[]
  onRun: (s: TestRoomScenario) => Promise<ScenarioReport | void>
  onRunAll: () => Promise<ScenarioReport | void>
  onTool: (index: number) => void
  onTap: () => void
  /** The combo button: its label (the combo's name) and what it toggles; absent when the room has no combo. */
  combo?: { label: string; onToggle: () => void }
  kick?: { label: string; onKick: () => void }
  onBlast: (key: 'shelter' | 'fragmentHits' | 'confinement') => void
  onPlay: (objectId: string, clipId: string) => void
  onResize: () => void
  onControl: (id: string, value: ControlValue) => void
  onLayer: (id: string, on: boolean) => void
  onAction: (id: string) => void
  /** The room's test table: its panel goes between the inspector and the log. Absent: no panel. */
  testTable?: TestTable
  /** The tool picker (every tool of the arsenal by tab and section) and the key that opens it, shown on its button. Absent: no picker. */
  toolMenu?: { groups: () => readonly ToolMenuGroup[]; onPick: (toolId: string, pick: ToolMenuPick) => void; onOpen?: (open: boolean) => void; keyLabel: string; currentLeft?: () => string | null }
}

export interface RoomUi {
  /** Writes the log lines queued since the last frame (the room calls it every frame; a burst costs one DOM write). */
  flushLog(): void
  hud(state: HudState): void
  /** The hold timer around the crosshair, 0 to 1; null hides it. Called every frame while it runs. */
  holdRing(value: number | null): void
  /** How much of the crosshair is seen, 0..1. */
  crosshair(share: number): void
  /** Where the shot would stop before the crosshair (shares of the view from its top left), or null. Called every frame. */
  shotBlocked(at: { readonly x: number; readonly y: number } | null): void
  toast(text: string): void
  /** Flashes the edge of the screen red (a blow taken), `strength` 0 to 1 of the full flash: it fades in about a third of a second. */
  hurtFlash(strength: number): void
  /** Darkens the whole screen (`level` 0 clear to 1 black): a player knocked out. */
  blackout(level: number): void
  /** Adds a line to the key help (F1): what a page adds to the room's keys. Answers the function that takes it off. */
  addHelp(text: string): () => void
  /** A warning that stays on screen under the tool (the memory watch: memory keeps growing after each clear); null takes it away. */
  alert(text: string | null): void
  /** Re-read the catalogue and the scenarios (after `loadModule`). */
  refresh(): void
  /** Open the catalogue on a group tab (its translated name), clearing the search. */
  showGroup(group: string): void
  togglePanels(): void
  /** Opens or closes the tool picker (no argument: toggles); answers whether it is open. False without a picker. */
  toolMenu(open?: boolean): boolean
  /** The active module's bench (null: none). */
  bench(view: BenchView | null): void
  /** Room counters and the active module's metrics, text only. */
  metrics(rows: { room: readonly MetricRow[]; module: readonly MetricRow[] }): void
  /** The bench panel has something to show and is on screen (the room samples its counters only then). */
  readonly benchVisible: boolean
  dispose(): void
}

const CSS = `
.tr-root{position:absolute;inset:0;pointer-events:none;font:12px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#e8eaee;overflow:hidden}
.tr-root *{box-sizing:border-box}
.tr-root button,.tr-root select,.tr-root label,.tr-root input{pointer-events:auto}
.tr-search{width:100%;margin:0 0 6px;padding:5px 8px;border-radius:5px;border:1px solid #3a404c;background:#0f1116;color:#e8eaee;font:inherit}
.tr-search::placeholder{color:#7d8594}
.tr-item small{color:#7d8594;margin-left:4px}
.tr-thumb{display:block;width:100%;height:26px;background:currentColor;-webkit-mask:var(--tr-thumb) center/contain no-repeat;mask:var(--tr-thumb) center/contain no-repeat}
.tr-item{min-width:0}
.tr-item .tr-btn.has-thumb{display:flex;flex-direction:column;gap:3px;min-width:0}.tr-item .tr-btn.has-thumb .tr-name{overflow:clip;text-overflow:ellipsis}
.tr-insp .tr-thumb{width:140px;height:28px;margin-bottom:3px}
.tr-empty{color:#9aa3b2;padding:4px 2px;grid-column:1/-1}
.tr-hurt{position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 140px 30px rgba(190,0,0,.9)}.tr-black{position:absolute;inset:0;pointer-events:none;opacity:0;background:#000}
.tr-blocked{display:none;position:absolute;left:0;top:0;width:0;height:0}
.tr-blocked:before,.tr-blocked:after{content:"";position:absolute;left:-10px;top:-1.5px;width:20px;height:3px;background:#ff4438;box-shadow:0 0 3px #000;transform:rotate(45deg)}
.tr-blocked:after{transform:rotate(-45deg)}
.tr-cross{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px}
.tr-cross:before,.tr-cross:after{content:"";position:absolute;background:#fff;opacity:.85;box-shadow:0 0 2px #000}
.tr-cross:before{left:8px;top:0;width:2px;height:18px}.tr-cross:after{top:8px;left:0;height:2px;width:18px}
.tr-ring{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;transform:rotate(-90deg);display:none;pointer-events:none;filter:drop-shadow(0 0 2px #000)}
.tr-ring circle{fill:none;stroke-width:5}.tr-ring .tr-ring-bg{stroke:rgba(255,255,255,.25)}.tr-ring .tr-ring-fill{stroke:#ffd166;stroke-linecap:round}
.tr-cross i{position:absolute;left:6px;top:6px;width:6px;height:6px;background:#0b0c0e;border-radius:50%;z-index:1}
.tr-top{position:absolute;top:8px;left:50%;transform:translateX(-50%);text-align:center;max-width:46vw}
.tr-tool{display:inline-block;background:rgba(10,12,16,.72);padding:4px 12px;border-radius:6px;font-size:14px;font-weight:600}
.tr-tool small{font-weight:400;opacity:.8;margin-left:8px}
.tr-alert{display:none;position:relative;z-index:20;margin-top:6px;background:rgba(183,28,28,.92);color:#fff;padding:6px 12px;border-radius:6px;font-size:13px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.4)}
.tr-status{margin-top:4px;min-height:16px;color:#ffd23f;text-shadow:0 1px 2px #000}
.tr-prog{margin:4px auto 0;width:260px;background:rgba(10,12,16,.72);border-radius:6px;padding:4px 8px;display:none}
.tr-prog b{display:block;font-weight:500;margin-bottom:3px}
.tr-sheet{margin-top:8px;padding:8px;border:1px solid #2a2e36;border-radius:6px;font-size:12px;line-height:1.4}
.tr-sheet h4{margin:2px 0 4px;font-size:13px}.tr-sheet p{margin:4px 0}
/* the picture of a sheet floats over the scene, top centre, next to what it shows: the bench panel is too short to hold it */
.tr-sheet-image{position:fixed;top:52px;left:50%;transform:translateX(-50%);width:min(400px,42vw);z-index:5;margin:0;padding:6px;background:rgba(18,20,24,.92);border:1px solid #2a2e36;border-radius:6px;pointer-events:auto}.tr-sheet-image img{display:block;width:100%;max-height:200px;object-fit:contain;background:#f4f4f2;border-radius:4px}.tr-sheet-image figcaption{margin-top:3px;font-size:11px}.tr-sheet-image a{color:#8ab4f8}
.tr-facts{display:grid;grid-template-columns:auto 1fr;gap:2px 8px;margin:4px 0}.tr-facts dt{opacity:.7}.tr-facts dd{margin:0}
.tr-steps{margin:4px 0;padding-left:16px}.tr-swatches{display:flex;flex-wrap:wrap;gap:6px}.tr-swatch i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px}
.tr-timeline{position:relative;height:22px;margin:8px 0;background:#1b1e24;border-radius:4px;overflow:hidden}
.tr-segment{position:absolute;top:0;height:100%;font-size:10px;overflow:hidden;white-space:nowrap;opacity:.85;padding:0 3px;box-sizing:border-box;color:#000}
.tr-tick{position:absolute;top:0;bottom:0;width:1px;background:#fff6;text-decoration:none}.tr-playhead{position:absolute;top:0;bottom:0;width:2px;background:#fff;text-decoration:none}
.tr-bar{height:7px;background:#2a2e36;border-radius:4px;overflow:hidden}
.tr-bar i{display:block;height:100%;background:#4fc3f7;width:0}
.tr-bar.hp i{background:#66bb6a}.tr-bar.warn i{background:#ffb300}.tr-bar.bad i{background:#ef5350}
.tr-bottom{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);text-align:center;max-width:56vw}
.tr-held{margin-bottom:6px;background:rgba(10,12,16,.72);padding:4px 10px;border-radius:6px;display:none}
.tr-held kbd{background:#2a2e36;border:1px solid #4a505c;border-radius:3px;padding:0 4px;font:inherit;font-weight:700}
.tr-hotbar{display:inline-flex;gap:3px;flex-wrap:wrap;justify-content:center}
.tr-slot{pointer-events:auto;min-width:64px;max-width:92px;padding:3px 5px;background:rgba(10,12,16,.68);border:1px solid #3a404c;border-radius:5px;color:#cfd3da;cursor:pointer;font-size:11px;overflow:clip;text-overflow:ellipsis;white-space:nowrap}
.tr-slot b{color:#ffd23f;margin-right:3px}
.tr-slot .tr-thumb{height:20px;margin:1px 0 2px}
.tr-slot.on{border-color:#ffd23f;color:#fff;background:rgba(60,50,10,.8)}
.tr-left{position:absolute;top:8px;left:8px;bottom:136px;width:min(400px,36vw);display:flex;flex-direction:column;gap:8px}
.tr-root>.gp-hud .gp-hud-vitals{bottom:36px}
.tr-right{position:absolute;top:8px;right:8px;bottom:8px;width:min(310px,34vw);display:flex;flex-direction:column;gap:8px}
.tr-panel{background:rgba(12,14,19,.82);border:1px solid #2c313b;border-radius:8px;padding:8px;pointer-events:auto;overflow:auto}
.tr-panel h3{margin:0 0 6px;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#9aa3b2;font-weight:600}
.tr-insp{flex:0 0 auto;max-height:46%;min-height:60px}
.tr-insp .r{display:flex;justify-content:space-between;gap:8px}.tr-insp .r span:first-child{color:#9aa3b2}
.tr-insp .t{font-weight:600;font-size:13px;margin-bottom:3px}
.tr-log{flex:1 1 auto;display:flex;flex-direction:column;min-height:120px;overflow:hidden}
.tr-logbar{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:5px;align-items:center}
.tr-logbody{flex:1;overflow:auto;font:11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;background:#090a0d;border-radius:5px;padding:4px 6px}
.tr-logbody div{white-space:pre-wrap;word-break:break-word;border-bottom:1px solid #15171c}
.tr-logbody .action{color:#8fd3ff}.tr-logbody .event{color:#dfe3ea}.tr-logbody .check{color:#c8e6c9}.tr-logbody .check.fail{color:#ff8a80;font-weight:700}.tr-logbody .check.pass{color:#9be59f}
.tr-logbody time{color:#6b7280;margin-right:6px}
.tr-btn,.tr-root button.tr-btn{background:#232831;overflow:clip;border:1px solid #3a404c;color:#e8eaee;border-radius:5px;padding:3px 8px;cursor:pointer;font:inherit}
.tr-btn:hover{background:#2d3440}.tr-btn.on{background:#3b3a14;border-color:#ffd23f;color:#fff}
.tr-btn.pass{border-color:#4caf50}.tr-btn.fail{border-color:#ef5350;background:#3a1d1d}
.tr-tabs{display:flex;flex-wrap:wrap;gap:3px;margin-bottom:6px}
.tr-items{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.tr-item{display:flex;gap:2px}.tr-item .tr-btn:first-child{flex:1;text-align:left;overflow:clip;text-overflow:ellipsis;white-space:nowrap}
.tr-cat{flex:0 1 auto;max-height:40%}
.tr-anim{flex:0 0 auto;max-height:18%}
.tr-anim .list{display:flex;flex-wrap:wrap;gap:4px}.tr-anim .sub{color:#9aa3b2;margin-bottom:4px}
.tr-bench{flex:0 1 auto;max-height:34%}
.tr-bench .sub{color:#9aa3b2;margin-bottom:4px}
.tr-ctls{display:flex;flex-direction:column;gap:5px}
.tr-ctl{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.tr-ctl input[type=range]{flex:1;min-width:90px}.tr-ctl output{min-width:48px;text-align:right;color:#cfd3da}
.tr-seg{display:inline-flex;flex-wrap:wrap;gap:2px}
.tr-layers{margin-top:6px;display:flex;flex-direction:column;gap:2px}
.tr-metrics{display:grid;grid-template-columns:auto 1fr;gap:2px 8px;margin:6px 0 0}.tr-metrics dt{color:#9aa3b2}.tr-metrics dd{margin:0}
.tr-tests{flex:1 1 auto;min-height:100px}
.tr-tests .list{display:flex;flex-direction:column;gap:3px;margin-top:6px}.tr-tests .list .tr-btn{text-align:left}
.tr-row{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;align-items:center}
.tr-toggle{position:absolute;top:8px;right:8px;display:none}
.tr-summary{margin-top:6px;color:#9aa3b2}
@media (max-width:980px){.tr-left,.tr-right{display:none}.tr-root.open .tr-left,.tr-root.open .tr-right{display:flex}.tr-toggle{display:block;pointer-events:auto}.tr-root.open .tr-toggle{right:min(310px,34vw)}.tr-left{width:min(400px,46vw)}}
`

// accents are dropped on both sides of a search, so "gas" finds "gás"
const fold = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}

// An SVG given as markup becomes a data URI; either way the picture is a mask over the text colour, so a one-colour silhouette follows the theme.
const thumbSource = (thumbnail: string): string => {
  const source = thumbnail.trim().startsWith('<') ? `data:image/svg+xml,${encodeURIComponent(thumbnail.trim())}` : thumbnail.trim()
  return source.replace(/["\\\n\r]/g, (char) => encodeURIComponent(char))
}
const thumb = (thumbnail: string, credit?: string): HTMLElement => {
  const e = mk('span', 'tr-thumb')
  if (credit) e.title = credit
  else e.setAttribute('aria-hidden', 'true')
  e.style.setProperty('--tr-thumb', `url("${thumbSource(thumbnail)}")`)
  return e
}

type KeyboardLock = { lock?: () => Promise<void>; unlock?: () => void }

async function toggleFullscreen(): Promise<void> {
  const keyboard = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard
  try {
    if (document.fullscreenElement) {
      keyboard?.unlock?.()
      await document.exitFullscreen()
      return
    }
    await document.documentElement.requestFullscreen()
    await keyboard?.lock?.()
  } catch {
    // refused by the browser (no gesture, unsupported): the page just stays as it was
  }
}

/** Saves `text` as a file through a blob link (the frozen session's log). */
function downloadText(filename: string, text: string): void {
  if (typeof URL === 'undefined' || !URL.createObjectURL) return
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function createUi(o: UiOptions): RoomUi {
  const { t } = o
  const style = mk('style')
  style.textContent = CSS + KEY_LEGEND_CSS + (o.testTable ? TEST_TABLE_CSS : '') + (o.toolMenu ? TOOL_MENU_CSS : '')
  const root = mk('div', 'tr-root')
  const pos = getComputedStyle?.(o.container)?.position
  if (!pos || pos === 'static') o.container.style.position = 'relative'
  root.appendChild(style)
  o.container.appendChild(root)

  // crosshair, top bar
  const blocked = mk('div', 'tr-blocked')
  root.appendChild(blocked)
  let blockedShown = false
  const cross = mk('div', 'tr-cross')
  cross.appendChild(mk('i'))
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  ring.setAttribute('class', 'tr-ring')
  ring.setAttribute('viewBox', '0 0 64 64')
  const ringCircle = (className: string): SVGCircleElement => {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    circle.setAttribute('class', className)
    circle.setAttribute('cx', '32')
    circle.setAttribute('cy', '32')
    circle.setAttribute('r', '27')
    ring.appendChild(circle)
    return circle
  }
  ringCircle('tr-ring-bg')
  const ringFill = ringCircle('tr-ring-fill')
  const RING_LENGTH = 2 * Math.PI * 27
  ringFill.style.strokeDasharray = String(RING_LENGTH)
  const top = mk('div', 'tr-top')
  const toolBox = mk('div', 'tr-tool')
  const status = mk('div', 'tr-status')
  const alertBox = mk('div', 'tr-alert')
  const prog = mk('div', 'tr-prog')
  const progLabel = mk('b')
  const progBar = mk('div', 'tr-bar')
  const progFill = mk('i')
  progBar.appendChild(progFill)
  prog.append(progLabel, progBar)
  top.append(toolBox, alertBox, status, prog)

  // bottom: held hint and hotbar
  const bottom = mk('div', 'tr-bottom')
  const held = mk('div', 'tr-held')
  const hotbar = mk('div', 'tr-hotbar')
  bottom.append(held, hotbar)
  // the body's box of game-player's HUD (health, hunger, thirst), inside a box of its own class for its font
  const vitalsBox = mk('div', 'gp-hud')
  const vitalsPanel = createVitalsPanel(o.locale ?? 'en')
  vitalsBox.dataset.hud = 'vitals'
  vitalsBox.style.display = 'none'
  vitalsBox.appendChild(vitalsPanel.element)
  let currentTool = ''
  const menuOptions = o.toolMenu
  const toolMenu = menuOptions
    ? createToolMenu({ t, groups: menuOptions.groups, current: () => currentTool, onPick: menuOptions.onPick, ...(menuOptions.onOpen ? { onOpen: menuOptions.onOpen } : {}), ...(menuOptions.currentLeft ? { currentLeft: menuOptions.currentLeft } : {}), thumb })
    : null
  if (toolMenu && menuOptions) {
    const menuButton = mk('button', 'tr-slot tr-menu-btn')
    menuButton.type = 'button'
    menuButton.append(mk('b', undefined, menuOptions.keyLabel), document.createTextNode(t('ui.tool_menu')))
    menuButton.onclick = () => toolMenu.toggle()
    bottom.appendChild(menuButton)
  }
  // every key and what it does, open at the start and on F1 or ?, a badge in the corner says so
  const help = createKeyLegend({ t })
  /** The lines pages added to the help (`addHelp`), and whether the camera key is on it. */
  const helpLines: string[] = []
  let helpCamera = false
  const writeHelp = (): void => help.setText([t('ui.help'), ...(helpCamera ? [t('ui.help.camera')] : []), ...helpLines].join(' · '))
  writeHelp()
  // the edge of the screen when a blow lands
  const hurt = mk('div', 'tr-hurt')
  // the screen of a player knocked out: dark while the view lies on the floor (`blackout`)
  const black = mk('div', 'tr-black')

  // left: inspector + log
  const left = mk('div', 'tr-left')
  const insp = mk('div', 'tr-panel tr-insp')
  const logPanel = mk('div', 'tr-panel tr-log')
  // the test table sits between the inspector and the log (the log gives way), so the catalogue keeps its room on the right
  const tablePanel = o.testTable ? createTestTablePanel(o.testTable, t) : null
  left.append(insp, ...(tablePanel ? [tablePanel.element] : []), logPanel)

  // log panel
  const logTitle = mk('h3', undefined, t('ui.log'))
  const logBar = mk('div', 'tr-logbar')
  const logBody = mk('div', 'tr-logbody')
  // the performance lines are many (one a second): kept in the log and its exports, off on screen until asked for
  const filters: Record<LogEntry['channel'], boolean> = { action: true, event: true, check: true, perf: false }
  const filterBtns: HTMLButtonElement[] = []
  for (const ch of ['action', 'event', 'check', 'perf'] as const) {
    const b = mk('button', filters[ch] ? 'tr-btn on' : 'tr-btn', t(`ui.filter.${ch}`))
    b.type = 'button'
    b.onclick = () => {
      filters[ch] = !filters[ch]
      b.classList.toggle('on', filters[ch])
      rebuildLog()
    }
    filterBtns.push(b)
    logBar.appendChild(b)
  }
  let autoscroll = true
  const asLabel = mk('label')
  const asBox = mk('input')
  asBox.type = 'checkbox'
  asBox.checked = true
  asBox.onchange = () => {
    autoscroll = asBox.checked
  }
  asLabel.append(asBox, document.createTextNode(' ' + t('ui.autoscroll')))
  logBar.appendChild(asLabel)
  const logBtn = (label: string, fn: () => void): void => {
    const b = mk('button', 'tr-btn', label)
    b.type = 'button'
    b.onclick = fn
    logBar.appendChild(b)
  }
  logBtn(t('ui.copy_json'), () => {
    const text = o.log.toJSON()
    // no clipboard API (an Artifact iframe, file://): select the text in a textarea and ask the browser to copy it, leaving it selected
    const select = (): void => {
      const ta = mk('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.cssText = 'position:fixed;left:8px;bottom:8px;width:min(480px,80vw);height:120px;z-index:99999'
      document.body.appendChild(ta)
      ta.focus()
      ta.select()
      let copied = false
      try {
        copied = !!document.execCommand?.('copy')
      } catch {
        copied = false
      }
      if (copied) ta.remove()
      else ta.onblur = () => ta.remove()
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(select)
    else select()
  })
  logBtn(t('ui.download_ndjson'), () => o.log.download('ndjson'))
  logBtn(t('ui.download_txt'), () => o.log.download('txt'))
  const previous = o.previousLog?.()
  if (previous) logBtn(t('ui.download_previous'), () => downloadText('test-room-log-travado.ndjson', previous))
  logBtn(t('ui.clear_log'), () => {
    o.log.clear()
    rebuildLog()
  })
  logPanel.append(logTitle, logBar, logBody)

  const MAX_LINES = 200
  const nodes = new Map<number, HTMLElement>()
  const fmtTime = (s: number): string => `${Math.floor(s / 60)
    .toString()
    .padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`
  const lineClass = (e: LogEntry): string => `${e.channel}${e.type === 'fail' || e.type === 'scenario_fail' ? ' fail' : e.type === 'pass' || e.type === 'scenario_pass' ? ' pass' : ''}`
  const fill = (n: HTMLElement, e: LogEntry): void => {
    n.className = lineClass(e)
    n.textContent = ''
    const tm = mk('time', undefined, fmtTime(e.t))
    n.append(tm, document.createTextNode(e.text))
  }
  // a blast storm logs hundreds of lines in one frame: they queue and the DOM is touched once per frame, for the last MAX_LINES only
  let pendingAdds: LogEntry[] = []
  const pendingUpdates = new Map<number, LogEntry>()
  let isLogStale = false
  const isLogVisible = (): boolean => !window.matchMedia?.('(max-width:980px)').matches || root.classList.contains('open')
  const buildNode = (e: LogEntry): HTMLElement => {
    const n = mk('div')
    fill(n, e)
    nodes.set(e.seq, n)
    return n
  }
  function rebuildLog(): void {
    pendingAdds = []
    pendingUpdates.clear()
    isLogStale = false
    logBody.textContent = ''
    nodes.clear()
    const fragment = document.createDocumentFragment()
    for (const e of o.log.entries().slice(-MAX_LINES * 3)) if (filters[e.channel]) fragment.appendChild(buildNode(e))
    logBody.appendChild(fragment)
    trimLog()
  }
  function trimLog(): void {
    while (logBody.childElementCount > MAX_LINES) {
      const oldest = nodes.keys().next()
      if (oldest.done) break
      nodes.delete(oldest.value)
      logBody.firstElementChild?.remove()
    }
    // scrolled at the next flush, before it touches the DOM: read now, scrollHeight would lay the page out in the middle of the frame
    // (perf.mjs, 2026-11-03: part of the 118 ms long task of the horde chain's first blast)
    if (autoscroll) isScrollDue = true
  }
  let isScrollDue = false
  const scrollToEnd = (): void => {
    if (!isScrollDue) return
    isScrollDue = false
    logBody.scrollTop = logBody.scrollHeight
  }
  const flushLog = (): void => {
    scrollToEnd()
    if (pendingAdds.length === 0 && pendingUpdates.size === 0) return
    if (!isLogVisible()) {
      isLogStale = true
      pendingAdds = []
      pendingUpdates.clear()
      return
    }
    if (isLogStale) return rebuildLog()
    const fragment = document.createDocumentFragment()
    for (const e of pendingAdds.slice(-MAX_LINES)) if (filters[e.channel]) fragment.appendChild(buildNode(e))
    pendingAdds = []
    logBody.appendChild(fragment)
    for (const [seq, e] of pendingUpdates) {
      const n = nodes.get(seq)
      if (n) fill(n, e)
    }
    pendingUpdates.clear()
    trimLog()
  }
  const offLog = o.log.on((e, updated) => {
    if (updated) pendingUpdates.set(e.seq, e)
    else pendingAdds.push(e)
  })

  // right: catalogue and tests
  const right = mk('div', 'tr-right')
  const cat = mk('div', 'tr-panel tr-cat')
  const anim = mk('div', 'tr-panel tr-anim')
  const tests = mk('div', 'tr-panel tr-tests')
  const benchPanel = createBenchPanel({ t, num: (n, d) => num(n, d), onControl: o.onControl, onLayer: o.onLayer, onAction: o.onAction, ...(o.benchExtra ? { extra: o.benchExtra } : {}) })
  right.append(cat, anim, benchPanel.element, tests)

  cat.appendChild(mk('h3', undefined, t('ui.catalog')))
  const itemSearch = mk('input', 'tr-search')
  itemSearch.type = 'search'
  itemSearch.placeholder = t('ui.search_items')
  const tabs = mk('div', 'tr-tabs')
  const items = mk('div', 'tr-items')
  cat.append(itemSearch, tabs, items)
  let activeGroup = ''
  // a search looks in every group, so an item is found without knowing its tab
  const visibleItems = (): Array<{ item: TestRoomItem; group: string }> => {
    const term = fold(itemSearch.value.trim())
    if (!term) return (o.groups().get(activeGroup) ?? []).map((item) => ({ item, group: activeGroup }))
    return [...o.groups()].flatMap(([group, list]) => list.filter((item) => fold(`${item.name} ${item.id} ${group}`).includes(term)).map((item) => ({ item, group })))
  }
  const renderItems = (): void => {
    items.textContent = ''
    const searching = itemSearch.value.trim() !== ''
    const found = visibleItems()
    if (!found.length) items.appendChild(mk('div', 'tr-empty', t('ui.no_results')))
    for (const { item: it, group } of found) {
      const wrap = mk('div', 'tr-item')
      const b = mk('button', it.thumbnail ? 'tr-btn has-thumb' : 'tr-btn', it.thumbnail ? undefined : it.name)
      if (it.thumbnail) b.append(thumb(it.thumbnail), mk('span', 'tr-name', it.name))
      if (searching) b.appendChild(mk('small', undefined, group))
      b.type = 'button'
      b.title = it.note ?? it.name
      b.onclick = () => o.onSpawn(it.id)
      wrap.appendChild(b)
      if (it.weapon) {
        const w = mk('button', 'tr-btn', '⚔')
        w.type = 'button'
        w.title = t('ui.equip')
        w.onclick = () => o.onEquip(it.id)
        wrap.appendChild(w)
      }
      items.appendChild(wrap)
    }
  }
  const renderTabs = (): void => {
    tabs.textContent = ''
    const groupNames = [...o.groups().keys()]
    if (!groupNames.includes(activeGroup)) activeGroup = groupNames[0] ?? ''
    for (const g of groupNames) {
      const b = mk('button', g === activeGroup ? 'tr-btn on' : 'tr-btn', g)
      b.type = 'button'
      b.onclick = () => {
        activeGroup = g
        renderTabs()
      }
      tabs.appendChild(b)
    }
    renderItems()
  }
  renderTabs()
  itemSearch.oninput = renderItems
  // typing in a search box must not move the player or switch tools
  for (const box of [itemSearch]) box.addEventListener('keydown', (e) => e.stopPropagation())

  const controls = mk('div', 'tr-row')
  const ctl = (label: string, fn: (b: HTMLButtonElement) => void): HTMLButtonElement => {
    const b = mk('button', 'tr-btn', label)
    b.type = 'button'
    b.onclick = () => fn(b)
    controls.appendChild(b)
    return b
  }
  ctl(t('ui.clear'), () => o.onClear())
  ctl(t('ui.reset_all'), () => o.onResetAll())
  let slow = false
  ctl(t('ui.slow'), (b) => {
    slow = !slow
    b.classList.toggle('on', slow)
    o.onSlow(slow)
  })
  let fast = false
  ctl(t('ui.fast'), (b) => {
    fast = !fast
    b.classList.toggle('on', fast)
    o.onFast(fast)
  })
  const tapBtn = ctl(t('ui.tap'), () => o.onTap())
  const comboBtn = o.combo ? ctl(`${o.combo.label} (N)`, () => o.combo!.onToggle()) : null
  if (o.kick) ctl(o.kick.label, () => o.kick!.onKick())
  const fullscreenBtn = ctl(t('ui.fullscreen'), () => void toggleFullscreen())
  fullscreenBtn.title = t('ui.fullscreen.hint')
  const blastBtns = (['shelter', 'fragmentHits', 'confinement'] as const).map((key) => ({ key, b: ctl(t(`ui.blast.${key}`), () => o.onBlast(key)) }))
  for (const { key, b } of blastBtns) b.title = t(`ui.blast.${key}.hint`)
  if (o.onGraphics) {
    const g = ctl(t('ui.graphics'), () => o.onGraphics!())
    g.dataset.testid = 'graphics-button'
  } else {
    const qSel = mk('select')
    for (const q of ['low', 'medium', 'high'] as const) {
      const op = mk('option', undefined, t(`ui.quality.${q}`))
      op.value = q
      qSel.appendChild(op)
    }
    qSel.value = o.quality
    qSel.onchange = () => o.onQuality(qSel.value as 'low' | 'medium' | 'high')
    const qLabel = mk('label', undefined, t('ui.quality') + ' ')
    qLabel.appendChild(qSel)
    controls.appendChild(qLabel)
  }
  const count = mk('span')
  controls.appendChild(count)
  cat.appendChild(controls)

  // tests
  tests.appendChild(mk('h3', undefined, t('ui.tests')))
  const runAll = mk('button', 'tr-btn', t('ui.run_all'))
  runAll.type = 'button'
  const summary = mk('div', 'tr-summary')
  const testSearch = mk('input', 'tr-search')
  testSearch.type = 'search'
  testSearch.placeholder = t('ui.search_tests')
  testSearch.addEventListener('keydown', (e) => e.stopPropagation())
  const list = mk('div', 'list')
  tests.append(runAll, summary, testSearch, list)
  testSearch.oninput = () => {
    const term = fold(testSearch.value.trim())
    for (const b of scBtns.values()) b.style.display = !term || fold(b.textContent ?? '').includes(term) ? '' : 'none'
  }
  const scBtns = new Map<string, HTMLButtonElement>()
  let busy = false
  const mark = (rep: ScenarioReport | void): void => {
    if (!rep) return
    for (const r of rep.results) {
      const b = scBtns.get(r.id)
      if (!b) continue
      b.classList.remove('pass', 'fail')
      b.classList.add(r.ok ? 'pass' : 'fail')
      b.textContent = `${r.ok ? '✓' : '✗'} ${r.name}`
    }
    summary.textContent = t('ui.report', { passed: rep.passed, failed: rep.failed })
  }
  const renderScenarios = (): void => {
    list.textContent = ''
    scBtns.clear()
    for (const s of o.scenarios()) {
      const b = mk('button', 'tr-btn', s.name)
      b.type = 'button'
      b.onclick = async () => {
        if (busy) return
        busy = true
        try {
          mark(await o.onRun(s))
        } finally {
          busy = false
        }
      }
      scBtns.set(s.id, b)
      list.appendChild(b)
    }
  }
  renderScenarios()
  runAll.onclick = async () => {
    if (busy) return
    busy = true
    summary.textContent = t('ui.running')
    try {
      mark(await o.onRunAll())
    } finally {
      busy = false
    }
  }

  const toggle = mk('button', 'tr-btn tr-toggle', t('ui.panel'))
  toggle.type = 'button'
  const togglePanels = (): void => {
    root.classList.toggle('open')
    if (isLogStale && isLogVisible()) rebuildLog()
    o.onResize()
  }
  toggle.onclick = togglePanels

  root.append(hurt, black, vitalsBox, cross, ring, top, bottom, help.badge, help.element, left, right, toggle, ...(toolMenu ? [toolMenu.element] : []))

  // inspector
  const bar = (value: number, max: number, cls: string): HTMLElement => {
    const b = mk('div', `tr-bar ${cls}`)
    const i = mk('i')
    i.style.width = `${Math.max(0, Math.min(100, (value / Math.max(1e-9, max)) * 100))}%`
    b.appendChild(i)
    return b
  }
  const row = (k: string, v: string): HTMLElement => {
    const r = mk('div', 'r')
    r.append(mk('span', undefined, k), mk('span', undefined, v))
    return r
  }
  const num = (n: number, d = 1): string => {
    const s = (Math.round(n * 10 ** d) / 10 ** d).toFixed(d)
    return t('locale.decimal') === ',' ? s.replace('.', ',') : s
  }
  const renderInspector = (i: InspectInfo | null): void => {
    insp.textContent = ''
    insp.appendChild(mk('h3', undefined, t('ui.inspector')))
    if (!i) {
      insp.appendChild(mk('div', undefined, t('ui.aim_at_something')))
      return
    }
    if (i.ground) {
      const g = i.ground
      insp.appendChild(mk('div', 't', `${i.object} › ${g.surface}`))
      insp.appendChild(row(t('ins.material'), g.material))
      insp.appendChild(row(t('ins.dug'), `${num(g.dug * 100, 0)} cm`))
      insp.appendChild(row(t('ins.dig_limit'), `${num(g.remaining, 2)} m`))
      if (g.scorch > 0.01) insp.appendChild(row(t('ins.char'), `${num(g.scorch * 100, 0)} %`))
      return
    }
    if (i.thumbnail) insp.appendChild(thumb(i.thumbnail, i.thumbnailCredit))
    insp.appendChild(mk('div', 't', `${i.object} › ${i.part}`))
    insp.appendChild(row(t('ins.material'), i.material))
    insp.appendChild(row(t('ins.status'), i.status + (i.burning ? ` · ${t('ins.burning')}` : '')))
    insp.appendChild(row(t('ins.hp'), `${num(i.hp, 0)} / ${num(i.maxHp, 0)}`))
    const frac = i.hp / Math.max(1e-9, i.maxHp)
    insp.appendChild(bar(i.hp, i.maxHp, frac < 0.25 ? 'bad' : frac < 0.6 ? 'warn' : 'hp'))
    insp.appendChild(row(t('ins.temperature'), `${num(i.temperature, 0)} °C`))
    if (i.char > 0.01) insp.appendChild(row(t('ins.char'), `${num(i.char * 100, 0)} %`))
    if (i.melt > 0.01) insp.appendChild(row(t('ins.melt'), `${num(i.melt * 100, 0)} %`))
    if (i.liters !== undefined) insp.appendChild(row(t('ins.liters'), `${num(i.liters, 2)} l`))
    const cn = (what: string, n: number): string => t(`count.${what}.${n === 1 ? 'one' : 'other'}`, { n })
    insp.appendChild(row(t('ins.damage'), t('ins.damage_counts', { dents: cn('dent', i.dents), holes: cn('hole', i.holes), cracks: cn('crack', i.cracks) })))
    insp.appendChild(row(t('ins.mass'), `${num(i.mass, 1)} kg`))
    if (i.load !== undefined) insp.appendChild(row(t('ins.load'), `${num(i.load, 0)} kg`))
    if (i.stress !== undefined) {
      insp.appendChild(row(t('ins.stress'), `${num(i.stress * 100, 0)} %`))
      insp.appendChild(bar(Math.min(i.stress, 1.2), 1.2, i.stress > 1 ? 'bad' : i.stress > 0.7 ? 'warn' : 'hp'))
    }
    if (i.joints.length) {
      insp.appendChild(mk('div', undefined, t('ins.joints') + ':'))
      for (const j of i.joints) {
        const tools = j.tools.length ? j.tools.join(', ') : t('tool.none')
        insp.appendChild(mk('div', undefined, `• ${j.kind} (${j.id})${j.open ? ` · ${t('ins.open')}` : ` → ${tools}`}`))
      }
    }
    if (i.note) insp.appendChild(mk('div', undefined, i.note))
  }

  let lastAnim = ''
  const renderAnimations = (a: AnimationInfo | null): void => {
    anim.textContent = ''
    anim.appendChild(mk('h3', undefined, t('ui.animations')))
    if (!a) {
      anim.appendChild(mk('div', 'sub', t('ui.animations_aim')))
      return
    }
    anim.appendChild(mk('div', 'sub', a.name))
    if (a.clips.length === 0) {
      anim.appendChild(mk('div', 'sub', t('ui.animations_none')))
      return
    }
    const l = mk('div', 'list')
    for (const c of a.clips) {
      const b = mk('button', a.playing === c.id ? 'tr-btn on' : 'tr-btn', `▶ ${t(`anim.${c.id}`) === `anim.${c.id}` ? c.id : t(`anim.${c.id}`)} (${num(c.duration, 1)} s)`)
      b.type = 'button'
      b.onclick = () => o.onPlay(a.objectId, c.id)
      l.appendChild(b)
    }
    anim.appendChild(l)
  }
  renderAnimations(null)

  let toastTimer: ReturnType<typeof setTimeout> | null = null
  const slotsEl: HTMLButtonElement[] = []
  let lastSlotsKey = ''
  let lastInspect = ''
  let hudPage = 0

  const api: RoomUi = {
    crosshair(share) {
      cross.style.opacity = String(share)
    },
    shotBlocked(at) {
      if (!at && !blockedShown) return
      blockedShown = at !== null
      blocked.style.display = at ? 'block' : 'none'
      if (at) {
        blocked.style.left = `${at.x * 100}%`
        blocked.style.top = `${at.y * 100}%`
      }
    },
    holdRing(value) {
      ring.style.display = value === null ? 'none' : 'block'
      if (value !== null) ringFill.style.strokeDashoffset = String(RING_LENGTH * (1 - value))
    },
    flushLog,
    hud(s) {
      currentTool = s.toolId
      vitalsBox.style.display = s.vitals ? '' : 'none'
      if (s.vitals) vitalsPanel.update(s.vitals)
      toolBox.textContent = ''
      toolBox.append(document.createTextNode(s.toolName))
      if (s.ammo) toolBox.append(mk('small', undefined, s.ammo))
      if (s.camera) toolBox.append(mk('small', undefined, t(`camera.${s.camera}`)))
      if (helpCamera !== Boolean(s.camera)) {
        helpCamera = Boolean(s.camera)
        writeHelp()
      }
      if (s.status) status.textContent = s.status
      else if (!toastTimer) status.textContent = ''
      if (s.progress) {
        prog.style.display = 'block'
        progLabel.textContent = s.progress.label
        progFill.style.width = `${Math.round(s.progress.value * 100)}%`
      } else prog.style.display = 'none'
      if (s.held) {
        held.style.display = 'block'
        held.textContent = ''
        held.append(document.createTextNode(`${s.held.name} · `))
        const keys: Array<[string, string]> = [
          ['E', t('hud.drop')],
          ['R', t('hud.rotate')],
          ['G', t('hud.throw')],
          ['Z', t('hud.tilt')],
          ...s.held.uses.map((u) => [u.key, u.label] as [string, string]),
        ]
        if (s.held.weapon) keys.push(['H', t('hud.equip', { weapon: s.held.weapon })])
        for (const [k, label] of keys) {
          held.append(mk('kbd', undefined, k), document.createTextNode(` ${label}  `))
        }
      } else held.style.display = 'none'
      const key = s.slots.map((slot) => `${slot.name}\u0000${slot.thumbnail ?? ''}`).join('|') + s.page
      if (key !== lastSlotsKey) {
        lastSlotsKey = key
        hotbar.textContent = ''
        slotsEl.length = 0
        hudPage = s.page - 1
        s.slots.forEach(({ name, thumbnail }, i) => {
          const b = mk('button', 'tr-slot')
          b.type = 'button'
          if (thumbnail) b.append(thumb(thumbnail))
          b.append(mk('b', undefined, String((i + 1) % 10)), document.createTextNode(name))
          b.title = name
          b.onclick = () => o.onTool(hudPage * 10 + i)
          hotbar.appendChild(b)
          slotsEl.push(b)
        })
      }
      slotsEl.forEach((b, i) => b.classList.toggle('on', i === s.slot))
      tapBtn.classList.toggle('on', s.tap)
      comboBtn?.classList.toggle('on', !!s.combo)
      for (const { key, b } of blastBtns) b.classList.toggle('on', s.blast[key])
      count.textContent = t('ui.objects', { n: s.objects })
      const ak = JSON.stringify(s.animations)
      if (ak !== lastAnim) {
        lastAnim = ak
        renderAnimations(s.animations)
      }
      const ik = JSON.stringify(s.inspect)
      if (ik !== lastInspect) {
        lastInspect = ik
        renderInspector(s.inspect)
      }
    },
    alert(text) {
      alertBox.textContent = text ?? ''
      alertBox.style.display = text ? 'block' : 'none'
    },
    blackout(level) {
      black.style.opacity = String(Math.min(1, Math.max(0, level)))
    },
    hurtFlash(strength) {
      const peak = Math.min(1, Math.max(0, strength))
      if (typeof hurt.animate === 'function') hurt.animate([{ opacity: peak }, { opacity: 0 }], { duration: 350, easing: 'ease-out' })
    },
    addHelp(text) {
      helpLines.push(text)
      writeHelp()
      return () => {
        const i = helpLines.indexOf(text)
        if (i < 0) return
        helpLines.splice(i, 1)
        writeHelp()
      }
    },
    toast(text) {
      status.textContent = text
      if (toastTimer) clearTimeout(toastTimer)
      toastTimer = setTimeout(() => {
        toastTimer = null
      }, 2000)
    },
    refresh() {
      renderTabs()
      renderScenarios()
      tablePanel?.refresh()
    },
    showGroup(group) {
      activeGroup = group
      itemSearch.value = ''
      renderTabs()
    },
    togglePanels,
    toolMenu: (open) => toolMenu?.toggle(open) ?? false,
    bench: benchPanel.show,
    metrics: benchPanel.metrics,
    get benchVisible() {
      return benchPanel.visible
    },
    dispose() {
      offLog()
      tablePanel?.dispose()
      help.dispose()
      if (toastTimer) clearTimeout(toastTimer)
      root.remove()
    },
  }
  rebuildLog()
  return api
}
