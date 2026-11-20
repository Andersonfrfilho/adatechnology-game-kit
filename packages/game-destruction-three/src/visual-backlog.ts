import type { DestructionEvent } from '@adatechnology/game-destruction'

/**
 * The visual events of a blow that did not fit the blow's own frame, in the order of emission, each with the frame number it was put off in. Presentation only: nothing
 * here decides an outcome. A taken entry leaves a hole that the head skips, so no entry moves; a count per object tells which objects have anything waiting.
 */
export class VisualBacklog {
  private events: Array<DestructionEvent | undefined> = []
  private frames: number[] = []
  private readonly pendingOf = new Map<string, number>()
  private head = 0
  private live = 0

  get size(): number {
    return this.live
  }

  /** How many events wait for the object. */
  countOf(objectId: string): number {
    return this.pendingOf.get(objectId) ?? 0
  }

  /** True when some object that `matches` has events waiting. */
  hasObject(matches: (objectId: string) => boolean): boolean {
    for (const objectId of this.pendingOf.keys()) if (matches(objectId)) return true
    return false
  }

  push(event: DestructionEvent, frame: number): void {
    this.events.push(event)
    this.frames.push(frame)
    this.pendingOf.set(event.object, this.countOf(event.object) + 1)
    this.live++
  }

  /** Takes the oldest event, or undefined when none waits. */
  shift(): DestructionEvent | undefined {
    this.skipHoles()
    const event = this.events[this.head]
    if (event === undefined) return undefined
    this.events[this.head] = undefined
    this.head++
    this.leave(event)
    this.compact()
    return event
  }

  /** Takes the oldest event of the object. */
  shiftOf(objectId: string): DestructionEvent | undefined {
    if (this.countOf(objectId) === 0) return undefined
    for (let i = this.head; i < this.events.length; i++) {
      const event = this.events[i]
      if (event === undefined || event.object !== objectId) continue
      this.events[i] = undefined
      this.leave(event)
      this.skipHoles()
      return event
    }
    return undefined
  }

  /**
   * How many events the next run must apply whatever the deadline says, from the frames they were put off in: the ones past `window`; else enough of the older ones to empty
   * the backlog by the window, none for those put off in this frame. The age is the frame number now minus the one it was put off in: 0 in the frame of the blow.
   */
  owed(frame: number, window: number): number {
    this.skipHoles()
    let overdue = 0
    let older = 0
    let oldest = 0
    for (let i = this.head; i < this.events.length; i++) {
      if (this.events[i] === undefined) continue
      const age = frame - this.frames[i]!
      if (age < 1) break
      if (oldest === 0) oldest = age
      older++
      if (age >= window - 1) overdue++
    }
    if (overdue > 0) return overdue
    return older === 0 ? 0 : Math.ceil(older / (window - oldest))
  }

  /** Applies, in order, the events that `matches` and takes them out: they go before a structural event that moves or ends their part. */
  take(matches: (event: DestructionEvent) => boolean, apply: (event: DestructionEvent) => void): void {
    if (this.live === 0) return
    for (let i = this.head; i < this.events.length; i++) {
      const event = this.events[i]
      if (event === undefined || !matches(event)) continue
      this.events[i] = undefined
      this.leave(event)
      apply(event)
    }
    this.skipHoles()
    this.compact()
  }

  /** Drops the events whose object `isGone`. */
  remove(isGone: (objectId: string) => boolean): void {
    for (let i = this.head; i < this.events.length; i++) {
      const event = this.events[i]
      if (event === undefined || !isGone(event.object)) continue
      this.events[i] = undefined
      this.leave(event)
    }
    this.skipHoles()
    this.compact()
  }

  clear(): void {
    this.events.length = 0
    this.frames.length = 0
    this.pendingOf.clear()
    this.head = 0
    this.live = 0
  }

  private leave(event: DestructionEvent): void {
    const left = this.countOf(event.object) - 1
    if (left > 0) this.pendingOf.set(event.object, left)
    else this.pendingOf.delete(event.object)
    this.live--
  }

  private skipHoles(): void {
    while (this.head < this.events.length && this.events[this.head] === undefined) this.head++
  }

  private compact(): void {
    if (this.live === 0) return this.clear()
    if (this.head < 1024 || this.head * 2 < this.events.length) return
    this.events = this.events.slice(this.head)
    this.frames = this.frames.slice(this.head)
    this.head = 0
  }
}
