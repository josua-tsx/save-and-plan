import type { MenuItemConstructorOptions } from 'electron'

interface SaveMenuActions {
  openOriginal(): void
  edit(): void
  remove(): void
  toggleFolder(folderId: string): void
  newFolder(): void
}

interface FolderChoice {
  id: string
  name: string
}

/** The save card's right-click menu. Kept free of Electron so it can be tested. */
export function saveMenuTemplate(
  save: { hasLink: boolean; folders: (FolderChoice & { checked: boolean })[] },
  act: SaveMenuActions
): MenuItemConstructorOptions[] {
  const open: MenuItemConstructorOptions[] = save.hasLink
    ? [{ label: 'Open original', click: () => act.openOriginal() }, { type: 'separator' }]
    : []
  const folders: MenuItemConstructorOptions[] = save.folders.map((folder) => ({
    label: folder.name,
    type: 'checkbox',
    checked: folder.checked,
    click: () => act.toggleFolder(folder.id)
  }))
  return [
    ...open,
    { label: 'Edit…', click: () => act.edit() },
    {
      label: 'Add to folder',
      submenu: [
        ...folders,
        ...(folders.length ? [{ type: 'separator' as const }] : []),
        { label: 'New folder…', click: () => act.newFolder() }
      ]
    },
    { type: 'separator' },
    { label: 'Delete…', click: () => act.remove() }
  ]
}

/** Files saves in one folder, as the selection bar and the detail page do. */
export function folderPickTemplate(
  folders: FolderChoice[],
  act: { pick(folderId: string): void; newFolder(): void }
): MenuItemConstructorOptions[] {
  return [
    ...folders.map((folder) => ({ label: folder.name, click: () => act.pick(folder.id) })),
    ...(folders.length ? [{ type: 'separator' as const }] : []),
    { label: 'New folder…', click: () => act.newFolder() }
  ]
}

/** The menu for right-clicking one of several selected cards. */
export function bulkMenuTemplate(
  count: number,
  folders: FolderChoice[],
  act: { pick(folderId: string): void; newFolder(): void; remove(): void }
): MenuItemConstructorOptions[] {
  return [
    { label: 'Add to folder', submenu: folderPickTemplate(folders, act) },
    { type: 'separator' },
    { label: `Delete ${count} saves…`, click: () => act.remove() }
  ]
}

export function folderRowTemplate(act: {
  rename(): void
  remove(): void
}): MenuItemConstructorOptions[] {
  return [
    { label: 'Rename…', click: () => act.rename() },
    { label: 'Delete…', click: () => act.remove() }
  ]
}
