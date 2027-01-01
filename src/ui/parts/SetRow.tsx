import { Check } from 'lucide-react'

export type Field = 'weight' | 'reps'

export function SetRow({ no, name, weight, unit, reps, state, field, onField, onComplete }: {
  no: string; name: string; weight: string; unit: string; reps: number
  state: 'done' | 'now' | 'next'; field: Field | null
  onField?: (f: Field) => void; onComplete?: () => void
}) {
  return (
    <div className={`set ${state}`} aria-current={state === 'now' ? 'step' : undefined}>
      <span className="no">{no}</span>
      <button type="button" className="field" aria-label={`${name} 무게 ${weight}${unit}`} aria-pressed={field === 'weight'}
        disabled={!onField || !unit} onClick={() => onField?.('weight')}>
        <b>{weight}</b><small>{unit}</small>
      </button>
      <button type="button" className="field" aria-label={`${name} 횟수 ${reps}회`} aria-pressed={field === 'reps'}
        disabled={!onField} onClick={() => onField?.('reps')}>
        <b>{reps}</b><small>회</small>
      </button>
      <button type="button" className="check" aria-label={`${name} 완료`} aria-pressed={state === 'done'} disabled={!onComplete} onClick={onComplete}>
        <Check size={20} aria-hidden />
      </button>
    </div>
  )
}
