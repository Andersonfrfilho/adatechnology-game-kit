// The ids the catalogue guards run and the room must not lay (a plan type the house already draws as a household object): left out of every list the room lays from.
export const withoutGuardOnly = (ids: readonly string[], guardOnly: ReadonlySet<string>): string[] => ids.filter((id) => !guardOnly.has(id))
