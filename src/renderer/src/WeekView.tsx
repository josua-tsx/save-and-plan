import { useEffect, useRef, useState } from 'react'
import type { PlanDay, PlanDays, Save } from '@shared/types'
import { Icon } from './Icon'
import { dayTotalLabel, weekLabel } from './lib/planCopy'
import { dayFill, initialWeek, shelfItem, weekCount, weekDays } from './lib/week'
import { weekdayShort } from '@shared/days'
import { WeekCard } from './WeekCard'

interface Props {
  planId: string
  saves: Save[]
  today: string
  /** The plan is gone, deleted or emptied elsewhere. */
  onMissing(): void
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

export function WeekView({ planId, saves, today, onMissing }: Props): React.JSX.Element | null {
  const [data, setData] = useState<PlanDays | null>(null)
  const [week, setWeek] = useState<number | null>(null)
  const [direction, setDirection] = useState<'next' | 'prev' | null>(null)
  const loads = useRef(0)
  const missing = useRef(onMissing)
  useEffect(() => {
    missing.current = onMissing
  })

  useEffect(() => {
    async function load(): Promise<void> {
      const load = ++loads.current
      const next = await window.api.plans.get(planId)
      if (load !== loads.current) return
      if (next) setData(next)
      else missing.current()
    }
    void load()
    return window.api.saves.onChanged(() => void load())
  }, [planId, today])

  if (!data || data.plan.id !== planId) return null
  const count = weekCount(data.days)
  const shown = Math.min(week ?? initialWeek(data.plan.startDay, today, count), count - 1)
  const days = weekDays(data.days, data.plan.startDay, shown)
  const budget = data.plan.dailyMinutes
  const shelf = saves.filter((save) => !save.planned)

  function go(step: 1 | -1): void {
    setDirection(step === 1 ? 'next' : 'prev')
    setWeek(shown + step)
  }

  return (
    <div className="week">
      <div className="toolbar week-toolbar">
        <h1 className="screen-title">{data.plan.name}</h1>
        <span className="toolbar-meta tabular">{weekLabel(shown, count)}</span>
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

      <div
        key={shown}
        className={direction ? `week-columns week-slide-${direction}` : 'week-columns'}
      >
        {days.map((day) => (
          <section
            key={day.day}
            className={day.day < today ? 'week-column week-column-past' : 'week-column'}
            aria-label={day.day}
          >
            <DayHeader day={day} budget={budget} isToday={day.day === today} />
            <div className="week-cards">
              {day.items.map((item) => (
                <WeekCard
                  key={item.id}
                  item={item}
                  onMenu={() => void window.api.plans.itemMenu(item.id)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      <section className="week-shelf" aria-label="Not planned yet">
        <h2 className="section-title">
          Not planned yet <span className="toolbar-meta tabular">{shelf.length}</span>
        </h2>
        {shelf.length === 0 ? (
          <p className="week-shelf-empty">Everything is planned</p>
        ) : (
          <div className="week-shelf-row">
            {shelf.map((save) => (
              <WeekCard key={save.id} item={shelfItem(save)} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
