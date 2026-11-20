import type { DestructionEvent } from '@adatechnology/game-destruction'

/**
 * The visual events of a blow that did not fit the blow's own frame, in the order of emission, each with the tick (frame count) it was put off at. Presentation only: nothing
 * here decides an outcome. A taken entry leaves a hole that the head skips, so no entry moves and nothing is allocated per event.
 */
export class VisualBacklog {
  private events: Array<DestructionEvent | undefined> = []
  private ticks: number[] = []
  private head = 0
  private live = 0

  get size(): number {
    return this.live
  }

  push(event: DestructionEvent, tick: number): void {
    this.events.push(event)
    this.ticks.push(tick)
    this.live++
  }

  /** Takes the oldest event, or undefined when none waits. */
  shift(): DestructionEvent | undefined {
    this.skipHoles()
    const event = this.events[this.head]
    if (event === undefined) return undefined
    this.events[this.head] = undefined
    this.head++
    this.live--
    this.compact()
    return event
  }

  /**
   * How many events the next run must apply whatever the deadline says, from the ticks they were put off at: the ones past `window`; else enough of the older ones to empty
   * the backlog by the window, none for those put off in this frame. `tick - queuedAt - 1` is the age: 0 in the frame of the blow.
   */
  owed(tick: number, window: number): number {
    this.skipHoles()
    let overdue = 0
    let older = 0
    let oldest = 0
    for (let i = this.head; i < this.events.length; i++) {
      if (this.events[i] === undefined) continue
      const age = tick - this.ticks[i]! - 1
      if (age < 1) break
      if (oldest === 0) oldest = age
      older++
      if (age >= window - 1) overdue++
    }
    if (overdue > 0) return overdue
    return older === 0 ? 0 : Math.ceil(older / (window - oldest))
  }

  /** Applies, in order, the events whose object `matches` and takes them out: they go before a structural event of the same object, whose part may then belong to another one. */
  take(matches: (objectId: string) => boolean, apply: (event: DestructionEvent) => void): void {
    if (this.live === 0) return
    for (let i = this.head; i < this.events.length; i++) {
      const event = this.events[i]
      if (event === undefined || !matches(event.object)) continue
      this.events[i] = undefined
      this.live--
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
      this.live--
    }
    this.skipHoles()
    this.compact()
  }

  clear(): void {
    this.events.length = 0
    this.ticks.length = 0
    this.head = 0
    this.live = 0
  }

  private skipHoles(): void {
    while (this.head < this.events.length && this.events[this.head] === undefined) this.head++
  }

  private compact(): void {
    if (this.live === 0) return this.clear()
    if (this.head < 1024 || this.head * 2 < this.events.length) return
    this.events = this.events.slice(this.head)
    this.ticks = this.ticks.slice(this.head)
    this.head = 0
  }
}
