import { NVIDIA_CHROME_COMMAND, unusedCardOf } from './gpu-info'
import type { GpuInfo, MachineGpu } from './gpu-info'

/** The two choices of the bench's switch: the GPU the page asks the browser for (`powerPreference`). */
export type GpuChoice = 'low-power' | 'high-performance'

/** Where the choice is kept between loads: the renderer's context is made once, so a new choice reloads the room. */
export const GPU_CHOICE_KEY = 'test-room-gpu'
const GPU_CHOICE_PARAM = 'gpu'
const DEFAULT_CHOICE: GpuChoice = 'high-performance'

const isChoice = (value: unknown): value is GpuChoice => value === 'low-power' || value === 'high-performance'

export interface ChoiceSources {
  /** The page's query string (`?gpu=low-power`): it wins, so a link opens the room on the GPU it names. */
  readonly search?: string
  readonly storage?: Pick<Storage, 'getItem'>
}

/** The GPU the room asks for this load: the query string, else the last choice kept, else the card. */
export function gpuChoiceOf(sources: ChoiceSources): GpuChoice {
  const asked = new URLSearchParams(sources.search ?? '').get(GPU_CHOICE_PARAM)
  if (isChoice(asked)) return asked
  let kept: string | null = null
  try {
    kept = sources.storage?.getItem(GPU_CHOICE_KEY) ?? null
  } catch {
    kept = null
  }
  return isChoice(kept) ? kept : DEFAULT_CHOICE
}

/** What the switch shows under its buttons once the context exists. */
export type GpuSwitchState =
  | { readonly kind: 'unknown' }
  | { readonly kind: 'honoured'; readonly gpu: GpuInfo }
  /** The page asked for the card and got the integrated GPU (or software) while the machine has one: the browser ignored the request. */
  | { readonly kind: 'ignored'; readonly gpu: GpuInfo; readonly card: MachineGpu }

export function gpuSwitchStateOf(choice: GpuChoice, gpu: GpuInfo | undefined, machine: readonly MachineGpu[]): GpuSwitchState {
  if (!gpu) return { kind: 'unknown' }
  const card = choice === 'high-performance' ? unusedCardOf(gpu, machine) : undefined
  return card ? { kind: 'ignored', gpu, card } : { kind: 'honoured', gpu }
}

export interface GpuSwitchOptions {
  readonly t: (key: string, vars?: Record<string, string | number>) => string
  readonly choice: GpuChoice
  /** Keeps the new choice and reloads the room on it. */
  readonly choose: (choice: GpuChoice) => void
}

export interface GpuSwitch {
  readonly element: HTMLElement
  /** Shows what the context got (and, when the browser ignored the request, how to open Chrome on the card). */
  show(state: GpuSwitchState): void
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** A command line with a button that copies it. */
const commandRow = (t: GpuSwitchOptions['t'], command: string): HTMLElement => {
  const row = element('div', 'tr-gpu-command')
  const copy = element('button', 'tr-btn', t('gpu.copy'))
  copy.type = 'button'
  copy.onclick = () => {
    void navigator.clipboard?.writeText(command).then(() => void (copy.textContent = t('gpu.copied')), () => undefined)
  }
  row.append(element('code', undefined, command), copy)
  return row
}

/** The bench's "Placa de vídeo" switch: economy or high performance, the GPU that drew the page, and what to do when the browser ignored the choice. */
export function createGpuSwitch(options: GpuSwitchOptions): GpuSwitch {
  const { t } = options
  const root = element('div', 'tr-gpu-switch')
  const bar = element('div', 'tr-logbar')
  bar.append(element('span', 'sub', t('gpu.title')))
  for (const choice of ['low-power', 'high-performance'] as const) {
    const button = element('button', choice === options.choice ? 'tr-btn on' : 'tr-btn', t(`gpu.choice.${choice}`))
    button.type = 'button'
    button.setAttribute('aria-pressed', String(choice === options.choice))
    button.onclick = () => {
      if (choice !== options.choice) options.choose(choice)
    }
    bar.append(button)
  }
  const status = element('div', 'sub')
  const help = element('div')
  root.append(bar, status, help)
  return {
    element: root,
    show(state) {
      help.replaceChildren()
      if (state.kind === 'unknown') {
        status.textContent = t('gpu.unknown')
        return
      }
      status.textContent = t('gpu.in_use', { name: state.gpu.name, tier: t(`perf.gpu_tier.${state.gpu.tier}`) })
      if (state.kind !== 'ignored') return
      help.append(
        element('div', 'sub', t('gpu.ignored', { name: state.gpu.name, card: state.card.name })),
        commandRow(t, NVIDIA_CHROME_COMMAND),
      )
    },
  }
}

/** Keeps the choice and reloads the room on it, the choice in the address too (a page without storage still gets it). */
function reloadOn(choice: GpuChoice): void {
  try {
    localStorage.setItem(GPU_CHOICE_KEY, choice)
  } catch {
    // no storage here: the address carries the choice
  }
  const url = new URL(location.href)
  url.searchParams.set(GPU_CHOICE_PARAM, choice)
  location.href = url.toString()
}

export interface RoomGpuSwitchOptions {
  readonly t: GpuSwitchOptions['t']
  readonly choice: GpuChoice
  /** The GPU the room's context got (`gpuInfoOf`); none for a renderer without a WebGL context (a test's). */
  readonly gpu: GpuInfo | undefined
  /** The machine's GPUs from the dev server: until they come, the switch shows only the GPU in use. */
  readonly machine: Promise<readonly MachineGpu[]>
}

/** The room's switch: a new choice reloads the room (the WebGL context is made once), and the switch shows what the browser gave. */
export function createRoomGpuSwitch(options: RoomGpuSwitchOptions): GpuSwitch {
  const gpuSwitch = createGpuSwitch({ t: options.t, choice: options.choice, choose: reloadOn })
  gpuSwitch.show(gpuSwitchStateOf(options.choice, options.gpu, []))
  void options.machine.then((machine) => gpuSwitch.show(gpuSwitchStateOf(options.choice, options.gpu, machine)))
  return gpuSwitch
}
