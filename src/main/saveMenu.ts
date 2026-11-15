import type { MenuItemConstructorOptions } from 'electron'

interface SaveMenuActions {
  openOriginal(): void
  edit(): void
  remove(): void
}

/** The save card's right-click menu. Kept free of Electron so it can be tested. */
export function saveMenuTemplate(
  save: { hasLink: boolean },
  act: SaveMenuActions
): MenuItemConstructorOptions[] {
  const open: MenuItemConstructorOptions[] = save.hasLink
    ? [{ label: 'Open original', click: () => act.openOriginal() }, { type: 'separator' }]
    : []
  return [
    ...open,
    { label: 'Edit…', click: () => act.edit() },
    { type: 'separator' },
    { label: 'Delete…', click: () => act.remove() }
  ]
}
