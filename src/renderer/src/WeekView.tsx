import { useEffect, useRef, useState } from 'react'
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier
} from '@dnd-kit/core'
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { dayLabel, weekdayShort } from '@shared/days'
import { isTime } from '@shared/times'
import type { PlanDay, PlanDays, Save, TodayItem } from '@shared/types'
import { ArrangePill } from './ArrangePill'
import { Icon } from './Icon'
import { arrangingLabel } from './lib/arrange'
import { dayTotalLabel, finishedLine, saveName, weekLabel } from './lib/planCopy'
import {
  applyAdd,
  applyMove,
  applyRemove,
  dayFill,
  initialWeek,
  shelfItem,
  weekCount,
  weekDays
} from './lib/week'
import { WeekCard } from './WeekCard'

interface Props {
  planId: string
  saves: Save[]
  today: string
  /** The plan is gone, deleted or emptied elsewhere. */
  onMissing(): void
}

const SHELF = 'shelf'
const DAY_PREFIX = 'day:'
const SAVE_PREFIX = 'save:'
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const CARD_MOVE = reduceMotion ? undefined : { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' }

/** Where the dragged card would land: a day and an index, or the shelf. */
type Target = { day: string; index: number } | typeof SHELF

interface Pending {
  id: string
  target: Target
}

/** The loaded plan with the pending drop applied, rebuilt whenever fresh data arrives. */
function withPending(days: PlanDay[], pending: Pending | null, saves: Save[]): PlanDay[] {
  if (!pending) return days
  if (pending.target === SHELF) return applyRemove(days, pending.id)
  const { day, index } = pending.target
  if (!pending.id.startsWith(SAVE_PREFIX)) return applyMove(days, pending.id, day, index)
  const save = saves.find((candidate) => SAVE_PREFIX + candidate.id === pending.id)
  return save ? applyAdd(days, shelfItem(save), day, index) : days
}

function SortableCard({
  item,
  disabled,
  onMenu
}: {
  item: TodayItem
  disabled: boolean
  onMenu?(): void
}): React.JSX.Element {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    // Still a drop target, so a drop here is refused and returns instead of landing next door.
    disabled: { draggable: disabled, droppable: false },
    transition: CARD_MOVE ?? null
  })
  return (
    <div
      ref={setNodeRef}
      className={isDragging ? 'week-sortable week-sortable-ghost' : 'week-sortable'}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={saveName(item.save)}
      {...attributes}
      {...listeners}
    >
      <WeekCard item={item} onMenu={onMenu} />
    </div>
  )
}

function DayHeader({
  day,
  budget,
  isToday
}: {
  day: PlanDay
  budget: number | null
  isToday: boolean
}): React.JSX.Element {
  return (
    <div className={isToday ? 'week-head week-head-today' : 'week-head'}>
      <span className="week-head-number tabular">{Number(day.day.slice(8))}</span>
      <span className="week-head-weekday">{weekdayShort(day.day)}</span>
      <span className="week-head-total tabular">{dayTotalLabel(day, budget)}</span>
      <span className="week-head-track">
        <span style={{ transform: `scaleX(${dayFill(day, budget)})` }} />
      </span>
    </div>
  )
}

function DayColumn({
  day,
  budget,
  today,
  glowing
}: {
  day: PlanDay
  budget: number | null
  today: string
  glowing: boolean
}): React.JSX.Element {
  const past = day.day < today
  const { setNodeRef } = useDroppable({ id: DAY_PREFIX + day.day })
  const className = ['week-column', past && 'week-column-past', glowing && 'week-column-glow']
  return (
    <section className={className.filter(Boolean).join(' ')} aria-label={dayLabel(day.day)}>
      <DayHeader day={day} budget={budget} isToday={day.day === today} />
      <SortableContext
        id={DAY_PREFIX + day.day}
        items={day.items.map((item) => item.id)}
        strategy={verticalListSortingStrategy}
      >
        <div ref={setNodeRef} className="week-cards">
          {day.items.map((item) => (
            <SortableCard
              key={item.id}
              item={item}
              disabled={item.done || past}
              onMenu={() => void window.api.plans.itemMenu(item.id)}
            />
          ))}
        </div>
      </SortableContext>
    </section>
  )
}

function Shelf({
  items,
  status
}: {
  items: TodayItem[]
  status: string | null
}): React.JSX.Element {
  const { setNodeRef } = useDroppable({ id: SHELF })
  return (
    <section className="week-shelf" aria-label="Not planned yet">
      <h2 className="section-title">
        Not planned yet <span className="toolbar-meta tabular">{items.length}</span>
        {status && <span className="week-shelf-status">{status}</span>}
      </h2>
      <SortableContext
        id={SHELF}
        items={items.map((item) => item.id)}
        strategy={horizontalListSortingStrategy}
      >
        <div ref={setNodeRef} className="week-shelf-row">
          {items.length === 0 && <p className="week-shelf-empty">Everything is planned</p>}
          {items.map((item) => (
            <SortableCard key={item.id} item={item} disabled={false} />
          ))}
        </div>
      </SortableContext>
    </section>
  )
}

export function WeekView({ planId, saves, today, onMissing }: Props): React.JSX.Element | null {
  const [data, setData] = useState<PlanDays | null>(null)
  const [week, setWeek] = useState<number | null>(null)
  const [direction, setDirection] = useState<'next' | 'prev' | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [reminderDraft, setReminderDraft] = useState<string | null>(null)
  const [arranging, setArranging] = useState(false)
  const loads = useRef(0)
  const dragging = useRef(false)
  const missing = useRef(onMissing)
  const loadRef = useRef<() => Promise<void>>(async () => {})
  useEffect(() => {
    missing.current = onMissing
  })

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  useEffect(() => {
    async function load(): Promise<void> {
      const load = ++loads.current
      const next = await window.api.plans.get(planId)
      if (load !== loads.current) return
      if (!next) return missing.current()
      setData(next)
      if (!dragging.current) setPending(null)
    }
    loadRef.current = load
    void load()
    return window.api.saves.onChanged(() => void load())
  }, [planId, today])

  if (!data || data.plan.id !== planId) return null
  const count = weekCount(data.days)
  const shown = Math.min(week ?? initialWeek(data.plan.startDay, today, count), count - 1)
  const allDays = withPending(data.days, pending, saves)
  const days = weekDays(allDays, data.plan.startDay, shown)
  const budget = data.plan.dailyMinutes
  const arrangeDays = data.days
    .map((day) => day.day)
    .filter((day) => day >= today && day >= data.plan.startDay && day <= data.plan.endDay)
  const planned = allDays.flatMap((day) => day.items)
  // A save can be in more than one plan, so only this plan's saves leave the shelf.
  const shelf = saves
    .filter((save) => !planned.some((item) => item.save.id === save.id))
    .map(shelfItem)
  const removing = pending?.target === SHELF ? data.days.flatMap((day) => day.items) : []
  const shelfItems = [...removing.filter((item) => item.id === pending?.id), ...shelf]
  const everything = [...planned, ...shelfItems]
  const active = everything.find((item) => item.id === activeId) ?? null
  const nameOf = (id: UniqueIdentifier): string => {
    const item = everything.find((candidate) => candidate.id === id)
    return item ? saveName(item.save) : 'card'
  }

  function containerOf(id: UniqueIdentifier): Target | null {
    const key = String(id)
    if (key === SHELF || shelfItems.some((item) => item.id === key)) return SHELF
    if (key.startsWith(DAY_PREFIX)) {
      const day = key.slice(DAY_PREFIX.length)
      return { day, index: allDays.find((entry) => entry.day === day)?.items.length ?? 0 }
    }
    for (const day of allDays) {
      const index = day.items.findIndex((item) => item.id === key)
      if (index >= 0) return { day: day.day, index }
    }
    return null
  }

  function targetOf(event: DragOverEvent | DragEndEvent): Target | null {
    if (!event.over) return null
    const target = containerOf(event.over.id)
    if (!target || target === SHELF) return target
    if (target.day < today) return null
    const overItem = !String(event.over.id).startsWith(DAY_PREFIX)
    const from = containerOf(event.active.id)
    const sameDay = from !== null && from !== SHELF && from.day === target.day
    if (!overItem || sameDay) return target
    const dragged = event.active.rect.current.translated
    const below = dragged ? dragged.top > event.over.rect.top + event.over.rect.height / 2 : false
    return { day: target.day, index: target.index + (below ? 1 : 0) }
  }

  function onDragStart(event: DragStartEvent): void {
    dragging.current = true
    setActiveId(String(event.active.id))
  }

  function onDragOver(event: DragOverEvent): void {
    const target = targetOf(event)
    const from = containerOf(event.active.id)
    if (!target || !from) return
    const crossing = target === SHELF ? from !== SHELF : from === SHELF || from.day !== target.day
    if (crossing) setPending({ id: String(event.active.id), target })
  }

  function finish(): void {
    dragging.current = false
    setActiveId(null)
  }

  async function onDragEnd(event: DragEndEvent): Promise<void> {
    const id = String(event.active.id)
    const target = targetOf(event)
    const isShelfSave = id.startsWith(SAVE_PREFIX)
    const original = data!.days.find((day) => day.items.some((item) => item.id === id))
    finish()
    if (!target) return setPending(null)
    let write: Promise<boolean> | null = null
    if (target === SHELF) {
      if (!isShelfSave) write = window.api.plans.remove(id)
    } else if (isShelfSave) {
      write = window.api.plans.add(planId, id.slice(SAVE_PREFIX.length), target.day, target.index)
    } else {
      const index = original?.items.findIndex((item) => item.id === id) ?? -1
      if (original?.day !== target.day || index !== target.index) {
        write = window.api.plans.move(id, target.day, target.index)
      }
    }
    if (!write) return setPending(null)
    setPending({ id, target })
    if (!(await write)) void loadRef.current()
  }

  function onDragCancel(): void {
    finish()
    setPending(null)
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) => {
      const target = over ? containerOf(over.id) : null
      if (!target) return `${nameOf(active.id)} is not over a day.`
      return target === SHELF
        ? `${nameOf(active.id)} is over Not planned yet.`
        : `${nameOf(active.id)} is over ${dayLabel(target.day)}.`
    },
    onDragEnd: ({ active }) => `Dropped ${nameOf(active.id)}.`,
    onDragCancel: ({ active }) => `Put ${nameOf(active.id)} back.`
  }

  function go(step: 1 | -1): void {
    setDirection(step === 1 ? 'next' : 'prev')
    setWeek(shown + step)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      accessibility={{ announcements }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={(event) => void onDragEnd(event)}
      onDragCancel={onDragCancel}
    >
      <div className="week">
        <div className="toolbar week-toolbar">
          <h1 className="screen-title">{data.plan.name}</h1>
          <button
            type="button"
            className="icon-button"
            aria-label="Plan options"
            onClick={() => void window.api.plans.planMenu(planId)}
          >
            <Icon name="ellipsis" />
          </button>
          <span className="toolbar-meta tabular">{weekLabel(shown, count)}</span>
          {data.finished && (
            <span className="toolbar-meta week-finished">
              Plan finished · {finishedLine(data.finished)}
            </span>
          )}
          <label className="week-remind">
            <span className="toolbar-meta">Remind at</span>
            <input
              className="text-field tabular"
              type="time"
              required
              value={reminderDraft ?? data.plan.reminderTime}
              onChange={(event) => {
                const time = event.target.value
                setReminderDraft(time)
                if (isTime(time)) void window.api.plans.setReminder(planId, time)
              }}
              onBlur={() => setReminderDraft(null)}
            />
          </label>
          <span className="week-nav">
            <button
              type="button"
              className="icon-button"
              aria-label="Previous week"
              disabled={shown === 0}
              onClick={() => go(-1)}
            >
              <Icon name="chevronLeft" />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Next week"
              disabled={shown === count - 1}
              onClick={() => go(1)}
            >
              <Icon name="chevronRight" />
            </button>
          </span>
        </div>

        <div className="week-board">
          <div
            key={shown}
            className={direction ? `week-columns week-slide-${direction}` : 'week-columns'}
          >
            {days.map((day) => (
              <DayColumn
                key={day.day}
                day={day}
                budget={budget}
                today={today}
                glowing={arranging && arrangeDays.includes(day.day)}
              />
            ))}
          </div>
          {!data.finished && <ArrangePill key={planId} planId={planId} onRunning={setArranging} />}
        </div>

        {!data.finished && (
          <Shelf
            items={shelfItems}
            status={arranging && arrangeDays.length ? arrangingLabel(arrangeDays) : null}
          />
        )}
      </div>
      <DragOverlay dropAnimation={reduceMotion ? null : { duration: 200, easing: 'ease-out' }}>
        {active && (
          <div className="week-lifted">
            <WeekCard item={active} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
