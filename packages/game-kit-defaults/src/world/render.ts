import type * as THREE_NS from 'three'

import { createFramePacer } from '@adatechnology/game-render-three'
import { startLoop } from '@adatechnology/game-runtime'
import type { FrameContext, Scheduler } from '@adatechnology/game-runtime'

import { frameTargetOf } from './frame-queues'
import type { KitWorldFrame } from './frame'
import type { KitWorldGraphics } from './graphics'
import type { KitWorldRenderBudget } from './render-budget'
import type { KitWorldView } from './view'

/** Look at the lights this often (ms): a module that adds one after the load changes the program key of every lit material. */
const LIGHTS_CHECK_MS = 250

/** What a game adds around the host's draw call. `scripted` is true for a frame a scenario steps. */
export type KitWorldRenderHooks = {
  /** First thing of the draw (batches, the camera turned for the view); what it returns runs after the draw to put things back. */
  readonly beforeRender?: (context: { readonly scripted: boolean }) => (() => void) | void
  /** After the draw and the camera restored: counters of the frame. */
  readonly afterRender?: (context: { readonly scripted: boolean }) => void
  /** The camera the main pass is drawn from (a debug view, a takeover); default the world's camera. */
  readonly view?: () => THREE_NS.Camera
  /** Passes over the main one: the first-person layer, mirrors and reversing cameras. */
  readonly extraPasses?: (scene: THREE_NS.Scene, view: THREE_NS.Camera) => void
}

export type KitWorldStartOptions = {
  /** The loop only presents and renders while this answers true (a scenario is stepping the world). */
  readonly skipSimulation?: () => boolean
  /** The least milliseconds between two frames (a frame cap); default the player's cap from the graphics settings. */
  readonly minFrameMs?: () => number
  /** Called first in every frame with the unclamped real seconds. */
  readonly onFrame?: (realSeconds: number) => void
  /** The host draws each frame (default: when it made the renderer). `false`: the game draws itself, from `render()` or its own pass. */
  readonly render?: boolean
  readonly renderHooks?: KitWorldRenderHooks
  /** The shader warm-up the host runs when the scene's lights change (every lit material gets a new program): when it starts, why, and how long it took. */
  readonly onWarmUp?: (event: KitWarmUpEvent) => void
}

export type KitWarmUpReason = 'first' | 'lights_changed' | 'content_added'

/** A warm-up of the host's draw: `start` with the light state that set it off (`lights`, as `LightBudget.check` words it), `end` with its length. */
export type KitWarmUpEvent =
  | { readonly phase: 'start'; readonly reason: KitWarmUpReason; readonly lights: string; readonly expected: string; readonly strays: readonly string[] }
  | { readonly phase: 'end'; readonly ms: number; readonly failed: boolean }

export type KitWorldRender = {
  render(hooks?: KitWorldRenderHooks): void
  start(options?: KitWorldStartOptions): () => void
  readonly isLooping: boolean
  dispose(): void
}

export type RenderDeps = {
  readonly view: KitWorldView
  readonly frame: KitWorldFrame
  readonly budget: KitWorldRenderBudget
  readonly graphics: KitWorldGraphics | null
  readonly targetMs: number | undefined
  readonly framesInFlight: number | undefined
}

export function createRender(deps: RenderDeps): KitWorldRender {
  const { view, frame, budget, graphics } = deps
  const { gl, scene, camera } = view
  const scheduler: Scheduler = frame.scheduler
  let stopLoop: (() => void) | undefined
  let disposePacer: (() => void) | undefined
  let isLooping = false
  let isDrawRegistered = false

  // the parts of the draw a measuring tool times apart (`Scheduler.systemProbe`): the main pass links a new material's program on its first draw
  const timed = <T>(id: string, step: () => T): T => {
    const probe = scheduler.systemProbe
    if (!probe) return step()
    probe.enter(id)
    try {
      return step()
    } finally {
      probe.leave(id)
    }
  }
  const draw = (hooks: KitWorldRenderHooks | undefined, scripted: boolean): void => {
    const context = { scripted }
    const restore = timed('render.before', () => {
      const back = hooks?.beforeRender?.(context)
      graphics?.beforeRender(camera)
      return back
    })
    const main = hooks?.view?.() ?? camera
    timed('render.main', () => gl.render(scene, main))
    timed('render.extra', () => hooks?.extraPasses?.(scene, main))
    graphics?.afterRender()
    restore?.()
    timed('render.after', () => hooks?.afterRender?.(context))
  }

  const registerDrawSystems = (hooks: KitWorldRenderHooks | undefined, onWarmUp: ((event: KitWarmUpEvent) => void) | undefined): void => {
    let nextLightsCheck = 0
    let warnedState = ''
    // the warm-up runs over several tasks, drawing nothing else meanwhile: in one task it froze the page for 20 s (the browser's "wait" dialog)
    let warming = false
    // a failed warm-up is thrown from the next frame of this system, where the scheduler reports it like any other system error
    let failure: { readonly error: unknown } | undefined
    const warmUp = (lights: string, expected: string, strays: readonly string[], reason: KitWarmUpReason): void => {
      warming = true
      const started = performance.now()
      onWarmUp?.({ phase: 'start', reason, lights, expected, strays })
      // content that came after a full warm-up needs only the scene drawn again: the effects and textures of the first pass do not depend on it
      void budget.warmUpAsync(reason === 'content_added' ? { scope: 'scene' } : undefined).then(
        () => {
          warming = false
          onWarmUp?.({ phase: 'end', ms: performance.now() - started, failed: false })
        },
        (error: unknown) => {
          warming = false
          failure = { error }
          onWarmUp?.({ phase: 'end', ms: performance.now() - started, failed: true })
        },
      )
    }
    frame.add(
      (ctx: FrameContext) => {
        if (ctx.scripted) return
        if (failure !== undefined) {
          const { error } = failure
          failure = undefined
          throw error
        }
        const now = performance.now()
        // new content is linked before this frame's draw: waiting for the next check would draw it unlinked
        if (now < nextLightsCheck && !budget.isStale()) return
        nextLightsCheck = now + LIGHTS_CHECK_MS
        if (warming) return
        const state = budget.lights.check(gl, scene)
        const lightsBroken = !state.ok && state.actual !== warnedState
        if (budget.isWarmedUp() && !budget.isStale() && !lightsBroken) return
        warnedState = state.actual
        // the first one links the scene as loaded; a later one means the lights' program key changed while playing, or a module's content entered the scene
        const reason = !budget.isWarmedUp() ? 'first' : lightsBroken ? 'lights_changed' : 'content_added'
        warmUp(state.actual, state.expected, state.strays, reason)
        scheduler.budget.skipRenderSample()
      },
      { phase: 'render', order: -1000, id: 'room.lights-check' },
    )
    // a GPU slower than the CPU fills the driver queue and stalls the compositor for the whole queue: keep it a few frames behind at most
    const pacer = createFramePacer(typeof gl.getContext === 'function' ? (gl.getContext() as unknown as WebGL2RenderingContext) : null, deps.framesInFlight === undefined ? {} : { framesInFlight: deps.framesInFlight })
    disposePacer = () => pacer.dispose()
    frame.add(
      (ctx: FrameContext) => {
        if (!ctx.scripted && (warming || budget.isHeld())) {
          graphics?.frameHeld()
          return scheduler.budget.skipRenderSample()
        }
        if (!ctx.scripted && !pacer.ready()) return scheduler.budget.skipRenderSample()
        draw(hooks, ctx.scripted)
        pacer.submitted()
        if (!ctx.scripted) graphics?.frameEnd()
      },
      { phase: 'render', id: 'room.render' },
    )
  }

  return {
    render: (hooks) => draw(hooks, false),
    start(options = {}) {
      if (stopLoop) return stopLoop
      if ((options.render ?? view.ownsRenderer) && !isDrawRegistered) {
        isDrawRegistered = true
        registerDrawSystems(options.renderHooks, options.onWarmUp)
      }
      let stop: () => void
      try {
        stop = startLoop(scheduler, {
          onFrame: (realSeconds) => {
            graphics?.frameStart()
            scheduler.budget.targetMs = frameTargetOf({ hostTargetMs: deps.targetMs, ...(graphics ? { capGapMs: graphics.controller.minFrameMs() } : {}) })
            options.onFrame?.(realSeconds)
          },
          ...(options.skipSimulation ? { skipSimulation: options.skipSimulation } : {}),
          // the player's frame cap (Gráficos → Limite de FPS)
          ...(options.minFrameMs ? { minFrameMs: options.minFrameMs } : graphics ? { minFrameMs: () => graphics.controller.minFrameMs() } : {}),
        })
        isLooping = true
      } catch {
        // no display frames here (a worker): the host calls the frame itself
        stop = () => undefined
      }
      stopLoop = () => {
        stop()
        isLooping = false
        stopLoop = undefined
      }
      return stopLoop
    },
    get isLooping() {
      return isLooping
    },
    dispose() {
      stopLoop?.()
      disposePacer?.()
    },
  }
}
