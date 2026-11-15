import type { TodayItem, TodayPlan, TodayView as TodayData } from '@shared/types'
import { mediaUrl, photoOf } from './lib/format'
import { formatMinutes, progressLabel, rolledTag, saveName } from './lib/planCopy'

function longDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  })
}

export function Checkbox({
  checked,
  label,
  onChange
}: {
  checked: boolean
  label: string
  onChange(checked: boolean): void
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      className="checkbox"
      onClick={() => onChange(!checked)}
    >
      <svg viewBox="0 0 22 22" aria-hidden>
        <path d="M6.5 11.5 9.5 14.5 15.5 8" />
      </svg>
    </button>
  )
}

function Row({ item }: { item: TodayItem }): React.JSX.Element {
  const photo = photoOf(item.save)
  const name = saveName(item.save)
  const tag = rolledTag(item.rolledFrom)
  return (
    <li className={item.done ? 'today-row today-row-done' : 'today-row'}>
      <Checkbox
        checked={item.done}
        label={name}
        onChange={(done) => void window.api.plans.setDone(item.id, done)}
      />
      {photo ? (
        <img className="today-thumb" src={mediaUrl(photo)} alt="" />
      ) : (
        <span className="today-thumb" />
      )}
      <span className="today-text">
        <span className="today-title">{name}</span>
        {item.save.note && <span className="today-note">{item.save.note}</span>}
      </span>
      {tag && !item.done && <span className="today-tag">{tag}</span>}
      <span className="today-minutes tabular">{formatMinutes(item.minutes, item.guessed)}</span>
    </li>
  )
}

export function BudgetBar({ today }: { today: TodayPlan }): React.JSX.Element {
  const label = progressLabel(today)
  return (
    <div className="budget">
      <div className="budget-label">
        <span className="budget-headline tabular">{label.headline}</span>
        <span className="budget-detail tabular">{label.detail}</span>
        <span className="budget-plan">{today.plan.name}</span>
      </div>
      <div className="budget-track">
        <span className="budget-fill" style={{ transform: `scaleX(${label.fill})` }} />
      </div>
    </div>
  )
}

export function TodayView({
  today,
  onPlanThese
}: {
  today: TodayData
  onPlanThese(): void
}): React.JSX.Element {
  return (
    <div className="today">
      <p className="today-date">{longDate(today.day)}</p>
      <h1 className="page-title">Today</h1>
      {today.plans.length === 0 ? (
        <div className="today-empty">
          <p>Nothing planned</p>
          <button type="button" className="btn btn-primary" onClick={onPlanThese}>
            Plan these
          </button>
        </div>
      ) : (
        today.plans.map((entry) => (
          <section className="today-plan" key={entry.plan.id}>
            <BudgetBar today={entry} />
            <ul className="today-rows">
              {entry.items.map((item) => (
                <Row key={item.id} item={item} />
              ))}
            </ul>
          </section>
        ))
      )}
      {today.tomorrow.length > 0 && (
        <section className="today-plan">
          <h2 className="section-title">Tomorrow</h2>
          <ul className="today-rows">
            {today.tomorrow.map((item) => (
              <Row key={item.id} item={item} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** Home's one-line summary along the bottom. */
export function TodayBar({
  today,
  onOpen,
  onPlanThese
}: {
  today: TodayData
  onOpen(): void
  onPlanThese(): void
}): React.JSX.Element {
  if (today.running.length === 0) {
    return (
      <div className="today-bar">
        <span>Nothing planned</span>
        <button type="button" className="btn today-bar-button" onClick={onPlanThese}>
          Plan these
        </button>
      </div>
    )
  }
  const items = today.plans.flatMap((entry) => entry.items)
  const done = items.filter((item) => item.done).length
  const budgets = today.plans.filter((entry) => entry.plan.dailyMinutes !== null)
  const left = budgets.reduce((sum, entry) => {
    const used = entry.items.filter((i) => i.done).reduce((s, i) => s + i.minutes, 0)
    return sum + Math.max((entry.plan.dailyMinutes ?? 0) - used, 0)
  }, 0)
  const parts = ['Today', items.length ? `${done} of ${items.length} done` : 'nothing today']
  if (budgets.length && items.length && done < items.length) parts.push(`${left} min left`)
  return (
    <button type="button" className="today-bar today-bar-open" onClick={onOpen}>
      <span className="tabular">{parts.join(' · ')}</span>
    </button>
  )
}
