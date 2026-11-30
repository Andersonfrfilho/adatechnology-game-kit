import type { NewLogEntry } from './types'

export interface PerfObserverTexts {
  longTask(values: { ms: string; where: string }): string
  error(values: { message: string }): string
  rejection(values: { message: string }): string
  contextLost(): string
}

/** The browser surfaces the observers listen on; each is optional so a page (or a test) lends only what it has. */
export interface PerfObserverTargets {
  readonly window?: Pick<Window, 'addEventListener' | 'removeEventListener'>
  readonly canvas?: Pick<HTMLCanvasElement, 'addEventListener' | 'removeEventListener'>
  readonly PerformanceObserver?: typeof PerformanceObserver
}

export interface PerfObserverOptions extends PerfObserverTargets {
  readonly log: { add(entry: NewLogEntry): unknown }
  readonly texts: PerfObserverTexts
}

/** A script a long animation frame names (`PerformanceScriptTiming`, Chrome 123+), read loosely: older browsers have no such entries. */
interface ScriptTiming {
  readonly invoker?: string
  readonly sourceURL?: string
  readonly sourceFunctionName?: string
  readonly sourceCharPosition?: number
  readonly duration?: number
}

const MAX_SCRIPTS = 5
const MESSAGE_LENGTH = 300
const round1 = (value: number): number => Math.round(value * 10) / 10

const messageOf = (reason: unknown): string => {
  if (reason instanceof Error) return `${reason.name}: ${reason.message}`.slice(0, MESSAGE_LENGTH)
  return String(reason).slice(0, MESSAGE_LENGTH)
}

const stackOf = (reason: unknown): string | undefined => (reason instanceof Error && reason.stack ? reason.stack.split('\n').slice(0, 6).join('\n') : undefined)

const scriptsOf = (entry: PerformanceEntry): Array<Record<string, unknown>> => {
  const scripts = (entry as PerformanceEntry & { scripts?: readonly ScriptTiming[] }).scripts ?? []
  return [...scripts]
    .sort((a, b) => (b.duration ?? 0) - (a.duration ?? 0))
    .slice(0, MAX_SCRIPTS)
    .map((s) => ({ invoker: s.invoker, function: s.sourceFunctionName, url: s.sourceURL, at: s.sourceCharPosition, ms: round1(s.duration ?? 0) }))
}

/**
 * The `perf` channel's browser side: long tasks (`longtask`), long animation frames with the scripts they ran (`long-animation-frame`), page errors,
 * unhandled rejections and a lost WebGL context, each one line. Returns what stops listening.
 */
export function observePerf(options: PerfObserverOptions): () => void {
  const stops: Array<() => void> = []
  const Observer = options.PerformanceObserver
  const supported = Observer?.supportedEntryTypes ?? []
  if (Observer) {
    for (const type of ['longtask', 'long-animation-frame'] as const) {
      if (!supported.includes(type)) continue
      const observer = new Observer((list) => {
        for (const entry of list.getEntries()) {
          const scripts = type === 'long-animation-frame' ? scriptsOf(entry) : []
          const first = scripts[0]
          const where = first ? `${String(first.invoker ?? '')} ${String(first.function ?? '')}`.trim() : ''
          options.log.add({
            channel: 'perf', type: type === 'longtask' ? 'long_task' : 'long_frame',
            text: options.texts.longTask({ ms: entry.duration.toFixed(0), where }),
            data: { ms: round1(entry.duration), startMs: round1(entry.startTime), ...(scripts.length ? { scripts } : {}) },
          })
        }
      })
      observer.observe({ type, buffered: false })
      stops.push(() => observer.disconnect())
    }
  }
  const win = options.window
  if (win) {
    const onError = (event: Event): void => {
      const error = (event as ErrorEvent).error ?? (event as ErrorEvent).message
      options.log.add({ channel: 'perf', type: 'page_error', text: options.texts.error({ message: messageOf(error) }), data: { message: messageOf(error), stack: stackOf(error) } })
    }
    const onRejection = (event: Event): void => {
      const reason = (event as PromiseRejectionEvent).reason
      options.log.add({ channel: 'perf', type: 'unhandled_rejection', text: options.texts.rejection({ message: messageOf(reason) }), data: { message: messageOf(reason), stack: stackOf(reason) } })
    }
    win.addEventListener('error', onError)
    win.addEventListener('unhandledrejection', onRejection)
    stops.push(() => {
      win.removeEventListener('error', onError)
      win.removeEventListener('unhandledrejection', onRejection)
    })
  }
  const canvas = options.canvas
  if (canvas) {
    const onLost = (): void => void options.log.add({ channel: 'perf', type: 'webgl_context_lost', text: options.texts.contextLost() })
    canvas.addEventListener('webglcontextlost', onLost)
    stops.push(() => canvas.removeEventListener('webglcontextlost', onLost))
  }
  return () => {
    for (const stop of stops) stop()
  }
}
