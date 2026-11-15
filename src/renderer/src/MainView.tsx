import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { localDay } from '@shared/days'
import type {
  Folder,
  FolderNameResult,
  Platform,
  Save,
  ShortcutState,
  TodayView as TodayData
} from '@shared/types'
import { FolderName } from './FolderName'
import { HomeView } from './HomeView'
import { Icon, type IconName } from './Icon'
import { formatAccelerator } from './lib/accelerator'
import { PLATFORM_LABELS, groupBySource, mediaUrl, photoOf } from './lib/format'
import { singleImage } from './lib/images'
import { emptyMessage, filterSaves, type LibraryFilter, type StatusFilter } from './lib/library'
import { leftLabel } from './lib/planCopy'
import { cardClick, toggle } from './lib/selection'
import { itemMinutes } from '@shared/spread'
import { LibraryToolbar, SearchField } from './LibraryToolbar'
import { SaveCard } from './SaveCard'
import { SaveDetail } from './SaveDetail'
import { NewPlanSheet } from './NewPlanSheet'
import { SelectionBar } from './SelectionBar'
import { ShortcutBanner } from './ShortcutBanner'
import { TodayBar, TodayView } from './TodayView'
import { WeekView } from './WeekView'
import './library.css'

/** `platform: null` is All saves. */
type ListView =
  | { kind: 'home' }
  | { kind: 'today' }
  | { kind: 'week'; planId: string }
  | { kind: 'library'; platform: Platform | null }
  | { kind: 'folder'; folderId: string }
/** `saveIds` are filed in a new folder once it exists. */
type Naming = { mode: 'new'; saveIds: string[] } | { mode: 'rename'; folderId: string }
const ALL_SAVES: ListView = { kind: 'library', platform: null }
/** `scroll` is where the content area was, put back on Back. `edit` starts in the title. */
type View =
  ListView | { kind: 'save'; saveId: string; back: ListView; scroll: number; edit: boolean }

const DEFAULT_ACCELERATOR = 'Control+Alt+S'
const MESSAGE_MS = 3000
const SEARCH_DELAY_MS = 150
const DAY_CHECK_MS = 60_000

export function MainView(): React.JSX.Element {
  const [saves, setSaves] = useState<Save[] | null>(null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [naming, setNaming] = useState<Naming | null>(null)
  const [today, setToday] = useState<TodayData | null>(null)
  const [shortcut, setShortcut] = useState<ShortcutState | null>(null)
  const [view, setView] = useState<View>({ kind: 'home' })
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('any')
  const [selected, setSelected] = useState<string[]>([])
  const [planning, setPlanning] = useState<string[] | null>(null)
  const [ranked, setRanked] = useState<{ query: string; ids: string[] } | null>(null)
  const cards = useRef(new Map<string, HTMLButtonElement>())
  const loads = useRef({ saves: 0, today: 0 })
  const content = useRef<HTMLElement>(null)
  const restoreScroll = useRef<number | null>(null)

  useEffect(() => {
    // The highlight is asked for after each load, not carried on the event, so it still
    // arrives when this window was closed at the moment a duplicate was found.
    async function load(): Promise<void> {
      const savesLoad = ++loads.current.saves
      const todayLoad = ++loads.current.today
      const [list, folderList, plans] = await Promise.all([
        window.api.saves.list(),
        window.api.folders.list(),
        window.api.plans.today()
      ])
      if (savesLoad === loads.current.saves) {
        setSaves(list)
        setFolders(folderList)
        const gone = (target: ListView): boolean =>
          target.kind === 'folder' && !folderList.some((folder) => folder.id === target.folderId)
        // Deleted here or elsewhere: there is nothing left to show.
        setView((current) => {
          if (current.kind !== 'save') return gone(current) ? ALL_SAVES : current
          const back = gone(current.back) ? ALL_SAVES : current.back
          if (list.some((save) => save.id === current.saveId)) {
            return back === current.back ? current : { ...current, back }
          }
          restoreScroll.current = current.scroll
          return back
        })
      }
      if (todayLoad === loads.current.today) setToday(plans)
      const highlight = await window.api.saves.takeHighlight()
      if (highlight) {
        setView({ kind: 'library', platform: null })
        setHighlightId(highlight)
      }
      if (await window.api.app.takeNavigation()) setView({ kind: 'today' })
    }
    void load()
    const loadShortcut = (): void => void window.api.shortcut.get().then(setShortcut)
    loadShortcut()
    // Settings can change the shortcut while this window waits behind it.
    window.addEventListener('focus', loadShortcut)
    const offChanged = window.api.saves.onChanged(() => void load())
    // A click while this window is open arrives here; taking it keeps a later load from repeating it.
    const offNavigate = window.api.app.onNavigate(() => {
      void window.api.app.takeNavigation()
      setView({ kind: 'today' })
    })
    return () => {
      window.removeEventListener('focus', loadShortcut)
      offChanged()
      offNavigate()
    }
  }, [])

  // Today changes at midnight even when nothing is saved, and the window may sit open for days.
  useEffect(() => {
    let day = localDay(new Date())
    const reload = (): void => {
      const todayLoad = ++loads.current.today
      void window.api.plans.today().then((plans) => {
        if (todayLoad === loads.current.today) setToday(plans)
      })
    }
    const timer = setInterval(() => {
      if (localDay(new Date()) === day) return
      day = localDay(new Date())
      reload()
    }, DAY_CHECK_MS)
    window.addEventListener('focus', reload)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', reload)
    }
  }, [])

  useEffect(() => {
    if (!highlightId) return
    cards.current.get(highlightId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    const timer = setTimeout(() => setHighlightId(null), MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [highlightId])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  // FR-3 and FR-4: pasting a link or an image anywhere opens the save window with it.
  useEffect(() => {
    async function onPaste(event: ClipboardEvent): Promise<void> {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
      const image = singleImage(event.clipboardData?.files ?? [])
      if (image) {
        window.api.saveWindow.openWithImage(new Uint8Array(await image.arrayBuffer()))
        return
      }
      const text = event.clipboardData?.getData('text/plain') ?? ''
      const opened = await window.api.saveWindow.openWith(text)
      if (!opened) setNotice("That isn't a link")
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  // Dropping one image file anywhere opens the save window with it attached.
  useEffect(() => {
    // During dragover only the items are readable, not the files.
    function onDragOver(event: DragEvent): void {
      const items = [...(event.dataTransfer?.items ?? [])]
      if (singleImage(items.filter((item) => item.kind === 'file'))) event.preventDefault()
    }
    function onDrop(event: DragEvent): void {
      event.preventDefault()
      void singleImage(event.dataTransfer?.files ?? [])
        ?.arrayBuffer()
        .then((bytes) => window.api.saveWindow.openWithImage(new Uint8Array(bytes)))
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

  // Reruns when the list changes, so a save whose text just arrived can match.
  useEffect(() => {
    if (!query.trim()) return
    let current = true
    const timer = setTimeout(() => {
      void window.api.saves
        .search(query)
        .catch(() => [])
        .then((ids) => {
          if (current) setRanked({ query, ids })
        })
    }, SEARCH_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [query, saves])

  const sources = useMemo(() => groupBySource(saves ?? []), [saves])
  const filed = useMemo(
    () =>
      folders.map((folder) => ({
        folder,
        saves: (saves ?? []).filter((save) => save.folderIds.includes(folder.id))
      })),
    [folders, saves]
  )
  const accelerator = shortcut?.accelerator ?? DEFAULT_ACCELERATOR
  const listing = view.kind === 'library' || view.kind === 'folder'
  const openFolder = view.kind === 'folder' ? folders.find((f) => f.id === view.folderId) : null
  const filter: LibraryFilter = {
    query,
    status,
    platform: view.kind === 'library' ? view.platform : null,
    folderId: view.kind === 'folder' ? view.folderId : null
  }
  // Until this query's answer arrives, the previous answer stays up, never the full list.
  const searching = query.trim() !== ''
  const pending = searching && ranked?.query !== query
  const shown = filterSaves(saves ?? [], filter, searching ? (ranked?.ids ?? []) : null)

  // Only saves on screen count, so a filter or a deleted save never plans something unseen.
  const picked = listing ? selected.flatMap((id) => shown.find((save) => save.id === id) ?? []) : []
  const pickedIds = picked.map((save) => save.id)
  const pickedLength = picked.map((save) => itemMinutes(save.durationSeconds))
  const sheetSaves = (planning ?? []).flatMap((id) => saves?.find((save) => save.id === id) ?? [])
  const sheetOpen = sheetSaves.length > 0

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
      if (event.key === 'Escape' && !sheetOpen) setSelected([])
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [sheetOpen])

  function openSave(saveId: string, edit = false): void {
    const scroll = content.current?.scrollTop ?? 0
    setView((current) =>
      current.kind === 'save'
        ? { ...current, saveId, edit }
        : { kind: 'save', saveId, back: current, scroll, edit }
    )
  }

  // Edit from a card's right-click menu, which main shows.
  useEffect(() => window.api.saves.onEdit((id) => openSave(id, true)), [])
  useEffect(() => {
    const offNew = window.api.folders.onNewRequested((saveIds) =>
      setNaming({ mode: 'new', saveIds })
    )
    const offRename = window.api.folders.onRenameRequested((folderId) =>
      setNaming({ mode: 'rename', folderId })
    )
    return () => {
      offNew()
      offRename()
    }
  }, [])

  async function nameFolder(name: string): Promise<FolderNameResult> {
    if (!naming) return { ok: false, error: 'invalid' }
    const result =
      naming.mode === 'new'
        ? await window.api.folders.create(name)
        : await window.api.folders.rename(naming.folderId, name)
    if (!result.ok) return result
    if (naming.mode === 'new' && naming.saveIds.length) {
      await window.api.folders.add(result.folder.id, naming.saveIds)
    }
    setNaming(null)
    return result
  }

  function goBack(): void {
    if (view.kind !== 'save') return
    restoreScroll.current = view.scroll
    setView(view.back)
  }

  useLayoutEffect(() => {
    if (!content.current) return
    if (restoreScroll.current !== null) content.current.scrollTop = restoreScroll.current
    else if (view.kind === 'save') content.current.scrollTop = 0
    restoreScroll.current = null
  }, [view])

  const openSaveId = view.kind === 'save' ? view.saveId : null
  const openSaveData = openSaveId ? (saves?.find((save) => save.id === openSaveId) ?? null) : null

  useEffect(() => {
    if (!openSaveId) return
    function onKeyDown(event: KeyboardEvent): void {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
      if (event.key === 'Escape' || (event.metaKey && event.key === '[')) {
        event.preventDefault()
        goBack()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  function changeQuery(next: string): void {
    setQuery(next)
    if (!next.trim()) setRanked(null)
  }

  function isSelected(candidate: ListView): boolean {
    const current = view.kind === 'save' ? view.back : view
    if (candidate.kind === 'week') {
      return current.kind === 'week' && current.planId === candidate.planId
    }
    if (candidate.kind === 'folder') {
      return current.kind === 'folder' && current.folderId === candidate.folderId
    }
    if (candidate.kind !== 'library') return current.kind === candidate.kind
    return current.kind === 'library' && current.platform === candidate.platform
  }

  function planThese(): void {
    changeQuery('')
    setSelected([])
    setStatus('not_planned')
    setView({ kind: 'library', platform: null })
  }

  // A plan finished today keeps its row until tomorrow. Older ones are listed on Today.
  const sidebarPlans = [
    ...(today?.running.map((entry) => entry.plan) ?? []),
    ...(today?.finished.filter((entry) => entry.finishDay === today.day).map((e) => e.plan) ?? [])
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  const leftToday = (today?.plans ?? [])
    .flatMap((entry) => entry.items)
    .filter((item) => !item.done).length

  function row(
    target: ListView,
    label: string,
    lead: IconName | { photo: string | null },
    count?: number | string,
    onMenu?: () => void
  ): React.JSX.Element {
    return (
      <button
        type="button"
        className={isSelected(target) ? 'sidebar-row sidebar-row-selected' : 'sidebar-row'}
        aria-current={isSelected(target) ? 'page' : undefined}
        onClick={() => setView(target)}
        onContextMenu={
          onMenu &&
          ((event) => {
            event.preventDefault()
            onMenu()
          })
        }
      >
        {typeof lead === 'string' ? (
          <Icon name={lead} />
        ) : lead.photo ? (
          <img className="sidebar-thumb" src={mediaUrl(lead.photo)} alt="" />
        ) : (
          <span className="sidebar-thumb" />
        )}
        <span className="sidebar-row-label">{label}</span>
        {count !== undefined && <span className="sidebar-count tabular">{count}</span>}
      </button>
    )
  }

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Sidebar">
        <div className="drag-band" />
        <button
          type="button"
          className="btn btn-primary sidebar-save"
          onClick={() => window.api.saveWindow.openBlank()}
        >
          <Icon name="plus" size={14} />
          <span className="sidebar-row-label">Save a link</span>
          {shortcut?.registered && <span className="kbd">{formatAccelerator(accelerator)}</span>}
        </button>
        {row({ kind: 'home' }, 'Home', 'house')}
        {row({ kind: 'library', platform: null }, 'All saves', 'bookmark', saves?.length ?? 0)}
        <div className="sidebar-label sidebar-label-action">
          Folders
          <button
            type="button"
            className="sidebar-add"
            aria-label="New folder"
            onClick={() => setNaming({ mode: 'new', saveIds: [] })}
          >
            <Icon name="plus" size={12} />
          </button>
        </div>
        {filed.map(({ folder, saves: held }) =>
          naming?.mode === 'rename' && naming.folderId === folder.id ? (
            <FolderName
              key={folder.id}
              initial={folder.name}
              onSubmit={nameFolder}
              onCancel={() => setNaming(null)}
            />
          ) : (
            <Fragment key={folder.id}>
              {row(
                { kind: 'folder', folderId: folder.id },
                folder.name,
                { photo: held.map(photoOf).find(Boolean) ?? null },
                held.length,
                () => void window.api.folders.rowMenu(folder.id)
              )}
            </Fragment>
          )
        )}
        {naming?.mode === 'new' && (
          <FolderName initial="" onSubmit={nameFolder} onCancel={() => setNaming(null)} />
        )}
        {sources.length > 0 && <p className="sidebar-label">Sources</p>}
        {sources.map((source) => (
          <Fragment key={source.platform}>
            {row(
              { kind: 'library', platform: source.platform },
              PLATFORM_LABELS[source.platform],
              { photo: source.saves.map(photoOf).find(Boolean) ?? null },
              source.count
            )}
          </Fragment>
        ))}
        <div className="sidebar-footer">
          {row(
            { kind: 'today' },
            'Today',
            'checkmarkCircle',
            today?.plans.length ? leftLabel(leftToday) : undefined
          )}
          {sidebarPlans.map((plan) => (
            <Fragment key={plan.id}>
              {row({ kind: 'week', planId: plan.id }, plan.name, 'calendar')}
            </Fragment>
          ))}
          <button
            type="button"
            className="sidebar-row"
            onClick={() => window.api.settings.openWindow()}
          >
            <Icon name="gear" />
            <span className="sidebar-row-label">Settings</span>
          </button>
        </div>
      </nav>

      <main className="content" ref={content}>
        <div className={view.kind === 'week' ? 'toolbar toolbar-hidden' : 'toolbar'}>
          {view.kind === 'save' && (
            <button type="button" className="btn detail-back" onClick={goBack}>
              <Icon name="chevronLeft" size={14} />
              Back
            </button>
          )}
          {listing && (
            <>
              <h1 className="screen-title">
                {view.kind === 'folder'
                  ? (openFolder?.name ?? '')
                  : view.platform
                    ? PLATFORM_LABELS[view.platform]
                    : 'All saves'}
              </h1>
              <span className="toolbar-meta tabular">{shown.length}</span>
            </>
          )}
          {view.kind === 'home' && (
            <div className="toolbar-end">
              <SearchField
                compact
                query={query}
                onQuery={changeQuery}
                onEnter={() => setView({ kind: 'library', platform: null })}
              />
            </div>
          )}
        </div>

        <div className="banners">
          <ShortcutBanner shortcut={shortcut} onChange={setShortcut} />
          {notice && (
            <div className="banner" role="status">
              {notice}
            </div>
          )}
        </div>

        {listing && (
          <LibraryToolbar
            filter={filter}
            platforms={sources.map((source) => source.platform)}
            onQuery={changeQuery}
            onStatus={setStatus}
            onPlatform={
              view.kind === 'library'
                ? (platform) => setView({ kind: 'library', platform })
                : undefined
            }
          />
        )}

        {saves &&
          (view.kind === 'home' ? (
            <HomeView
              saves={saves}
              sources={sources}
              folders={filed}
              accelerator={accelerator}
              onOpenSource={(platform) => setView({ kind: 'library', platform })}
              onOpenFolder={(folderId) => setView({ kind: 'folder', folderId })}
              onOpenSave={openSave}
            />
          ) : view.kind === 'save' ? (
            openSaveData && (
              <SaveDetail
                key={`${openSaveData.id}:${view.edit}`}
                save={openSaveData}
                folders={folders}
                editTitle={view.edit}
                onOpenPlan={(planId) => setView({ kind: 'week', planId })}
              />
            )
          ) : view.kind === 'today' ? (
            today && (
              <TodayView
                today={today}
                onPlanThese={planThese}
                onOpenPlan={(planId) => setView({ kind: 'week', planId })}
              />
            )
          ) : view.kind === 'week' ? (
            <WeekView
              key={view.planId}
              planId={view.planId}
              saves={saves}
              today={today?.day ?? localDay(new Date())}
              onMissing={() => setView({ kind: 'today' })}
            />
          ) : shown.length === 0 && pending ? null : shown.length === 0 ? (
            <p className="empty">
              {emptyMessage(filter, saves.length, formatAccelerator(accelerator))}
            </p>
          ) : (
            <div className={picked.length ? 'grid library-grid selecting' : 'grid library-grid'}>
              {shown.map((save) => (
                <SaveCard
                  key={save.id}
                  save={save}
                  highlighted={save.id === highlightId}
                  selected={pickedIds.includes(save.id)}
                  menuIds={pickedIds}
                  onToggleSelect={() => setSelected((current) => toggle(current, save.id))}
                  onCardClick={(metaKey) => {
                    const result = cardClick(pickedIds, save.id, metaKey)
                    if ('open' in result) openSave(save.id)
                    else setSelected(result.selected)
                  }}
                  cardRef={(element) => {
                    if (element) cards.current.set(save.id, element)
                    else cards.current.delete(save.id)
                  }}
                />
              ))}
            </div>
          ))}

        {view.kind === 'home' && today && (
          <TodayBar
            today={today}
            onOpen={() => setView({ kind: 'today' })}
            onPlanThese={planThese}
          />
        )}

        {listing && (
          <SelectionBar
            count={picked.length}
            minutes={pickedLength.reduce((sum, item) => sum + item.minutes, 0)}
            guessed={pickedLength.some((item) => item.guessed)}
            onDeselect={() => setSelected([])}
            onAddToFolder={() => void window.api.folders.pickMenu(pickedIds)}
            onDelete={() =>
              void window.api.saves.removeMany(pickedIds).then((n) => n > 0 && setSelected([]))
            }
            onPlan={() => setPlanning(pickedIds)}
          />
        )}
        {sheetOpen && (
          <NewPlanSheet
            saves={sheetSaves}
            onClose={() => setPlanning(null)}
            onCreated={() => {
              setPlanning(null)
              setSelected([])
              // "Plan these" set Not planned, which would now hide the saves just planned.
              setStatus('any')
              setView({ kind: 'today' })
            }}
          />
        )}
      </main>
    </div>
  )
}
