export function Ticks({ on, total, label }: { on: number; total: number; label: string }) {
  return (
    <div className="ticks" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < on ? 'on' : ''} />)}
    </div>
  )
}
