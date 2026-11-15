interface Props {
  count: number
  minutes: number
  guessed: boolean
  onDeselect(): void
  onAddToFolder(): void
  onDelete(): void
  onPlan(): void
}

export function SelectionBar({
  count,
  minutes,
  guessed,
  onDeselect,
  onAddToFolder,
  onDelete,
  onPlan
}: Props): React.JSX.Element | null {
  if (count === 0) return null
  return (
    <div className="selection-bar" role="toolbar" aria-label="Selection">
      <span className="selection-count tabular">{count} selected</span>
      <span className="selection-minutes tabular">
        {guessed ? 'about ' : ''}
        {minutes} min
      </span>
      <button type="button" className="btn selection-button" onClick={onDeselect}>
        Deselect
      </button>
      <button type="button" className="btn selection-button" onClick={onAddToFolder}>
        Add to folder…
      </button>
      <button type="button" className="btn selection-button" onClick={onDelete}>
        Delete…
      </button>
      <button type="button" className="btn btn-primary selection-button" onClick={onPlan}>
        Plan…
      </button>
    </div>
  )
}
