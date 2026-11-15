import { useEffect, useState } from 'react'
import { addDays, daysBetween, localDay, weekdayShort } from '@shared/days'
import { isTime } from '@shared/times'
import type { Save } from '@shared/types'
import { mediaUrl, photoOf } from './lib/format'
import { formatMinutes, overflowNote, previewDays, saveName } from './lib/planCopy'

interface Props {
  saves: Save[]
  onClose(): void
  onCreated(): void
}

const MAX_NAME = 100
const MAX_DAYS = 60
const MIN_MINUTES = 5
const MAX_MINUTES = 600
const DEFAULT_MINUTES = 45
const LAST_DAY = '9999-12-31'
const DAY = /^\d{4}-\d{2}-\d{2}$/

export function NewPlanSheet({ saves, onClose, onCreated }: Props): React.JSX.Element {
  const today = localDay(new Date())
  const [name, setName] = useState('Plan')
  const [startDay, setStartDay] = useState(today)
  const [endDay, setEndDay] = useState(addDays(today, 6))
  const [byTime, setByTime] = useState(false)
  const [minutesText, setMinutesText] = useState(String(DEFAULT_MINUTES))
  const [reminderTime, setReminderTime] = useState('09:00')
  const [creating, setCreating] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const minutes = Number(minutesText)
  const datesSet = DAY.test(startDay) && DAY.test(endDay)
  const span = datesSet ? daysBetween(startDay, endDay) : 0
  const errors = {
    name: name.trim() ? null : 'Give the plan a name.',
    end: !datesSet
      ? 'Pick a start and end date.'
      : startDay < today
        ? 'Start today or later.'
        : span < 0
          ? 'End on or after the start.'
          : span >= MAX_DAYS
            ? `Plans can be up to ${MAX_DAYS} days.`
            : null,
    minutes:
      byTime && !(Number.isInteger(minutes) && minutes >= MIN_MINUTES && minutes <= MAX_MINUTES)
        ? `Use ${MIN_MINUTES} to ${MAX_MINUTES} minutes.`
        : null,
    reminder: isTime(reminderTime) ? null : 'Pick a time.'
  }
  const budget = byTime ? minutes : null
  const days =
    !errors.name && !errors.end && !errors.minutes
      ? previewDays(saves, startDay, endDay, budget)
      : []
  const tooLong = days.length > MAX_DAYS
  const valid = days.length > 0 && !tooLong && !errors.reminder
  const overflow = tooLong ? null : overflowNote(days.length - (span + 1))

  async function create(event: React.FormEvent): Promise<void> {
    event.preventDefault()
    if (!valid || creating) return
    setCreating(true)
    setFailed(false)
    try {
      const result = await window.api.plans.create({
        name,
        startDay,
        endDay,
        dailyMinutes: budget,
        reminderTime,
        saveIds: saves.map((save) => save.id)
      })
      if (result.ok) onCreated()
      else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div
      className="scrim"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <form
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-plan-title"
        onSubmit={create}
      >
        <header className="sheet-head">
          <h2 className="screen-title" id="new-plan-title">
            New Plan
          </h2>
          <span className="toolbar-meta tabular">
            {saves.length} {saves.length === 1 ? 'save' : 'saves'} selected
          </span>
        </header>

        <label className="form-row">
          <span className="form-label">Name:</span>
          <span className="form-field">
            <input
              className="text-field"
              autoFocus
              maxLength={MAX_NAME}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            {errors.name && <span className="form-error">{errors.name}</span>}
          </span>
        </label>
        <label className="form-row">
          <span className="form-label">Start:</span>
          <input
            className="text-field"
            type="date"
            min={today}
            max={LAST_DAY}
            value={startDay}
            onChange={(event) => setStartDay(event.target.value)}
          />
        </label>
        <label className="form-row">
          <span className="form-label">End:</span>
          <span className="form-field">
            <input
              className="text-field"
              type="date"
              min={startDay || today}
              max={LAST_DAY}
              value={endDay}
              onChange={(event) => setEndDay(event.target.value)}
            />
            {errors.end && <span className="form-error">{errors.end}</span>}
          </span>
        </label>
        <div className="form-row">
          <span className="form-label">Per day:</span>
          <span className="form-field form-field-row">
            <span className="segmented" role="radiogroup" aria-label="Per day">
              {[
                { on: false, label: 'Spread evenly' },
                { on: true, label: 'Minutes per day' }
              ].map((option) => (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={byTime === option.on}
                  className="segment"
                  onClick={() => setByTime(option.on)}
                >
                  {option.label}
                </button>
              ))}
            </span>
            {byTime && (
              <input
                className="text-field minutes-field tabular"
                aria-label="Minutes per day"
                inputMode="numeric"
                value={minutesText}
                onChange={(event) => setMinutesText(event.target.value)}
              />
            )}
            {errors.minutes && <span className="form-error">{errors.minutes}</span>}
          </span>
        </div>
        <label className="form-row">
          <span className="form-label">Remind at:</span>
          <span className="form-field">
            <input
              className="text-field tabular"
              type="time"
              required
              value={reminderTime}
              onChange={(event) => setReminderTime(event.target.value)}
            />
            {errors.reminder && <span className="form-error">{errors.reminder}</span>}
          </span>
        </label>

        {days.length > 0 && (
          <div className="preview" aria-label="Preview">
            {days.map((day) => {
              const photo = day.saves.map(photoOf).find(Boolean)
              return (
                <div className="preview-row" key={day.day}>
                  <span className="preview-day tabular">
                    {weekdayShort(day.day)} {Number(day.day.slice(8))}
                  </span>
                  {photo ? (
                    <img className="preview-thumb" src={mediaUrl(photo)} alt="" />
                  ) : (
                    <span className="preview-thumb" />
                  )}
                  <span className="preview-name">
                    {day.saves.length ? day.saves.map(saveName).join(', ') : 'Nothing'}
                  </span>
                  {budget !== null && (
                    <span className="preview-bar">
                      <span style={{ transform: `scaleX(${Math.min(day.minutes / budget, 1)})` }} />
                    </span>
                  )}
                  <span className="preview-minutes tabular">
                    {budget !== null
                      ? `${day.guessed ? 'about ' : ''}${day.minutes} / ${budget} min`
                      : formatMinutes(day.minutes, day.guessed)}
                  </span>
                </div>
              )
            })}
          </div>
        )}
        {overflow && <p className="sheet-note">{overflow}</p>}
        {tooLong && (
          <p className="sheet-note" role="alert">
            This needs {days.length} days. Plans can be up to {MAX_DAYS}, so raise the minutes per
            day.
          </p>
        )}
        {failed && (
          <p className="sheet-note" role="alert">
            Couldn&apos;t create the plan. Try again.
          </p>
        )}

        <footer className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!valid || creating}>
            Create Plan
          </button>
        </footer>
      </form>
    </div>
  )
}
