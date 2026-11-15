/** Selection order is kept, since it becomes the plan's order. */
export function toggle(selected: string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]
}

/** A plain click opens the post until something is selected, then it toggles, as in Photos. */
export function cardClick(
  selected: string[],
  id: string,
  metaKey: boolean
): { selected: string[] } | { open: true } {
  return selected.length === 0 && !metaKey ? { open: true } : { selected: toggle(selected, id) }
}
