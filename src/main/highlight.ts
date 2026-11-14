/**
 * Holds the id of a save the library should point out ("Already saved").
 * The library asks for it after every load, so it still arrives when the main window
 * had to be rebuilt and was not listening when the duplicate was found.
 */
export interface HighlightSlot {
  set(id: string): void
  take(): string | null
}

export function createHighlightSlot(): HighlightSlot {
  let pending: string | null = null
  return {
    set: (id) => {
      pending = id
    },
    take: () => {
      const id = pending
      pending = null
      return id
    }
  }
}
