import { effortLabel } from '@/rules/effort'
import type { Effort } from '@/rules/types'

const LEVELS: Effort[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

export function EffortPicker({ value, onChange }: { value: Effort | null; onChange: (n: Effort) => void }) {
  return (
    <fieldset className="effort">
      <legend>얼마나 힘들었나요?</legend>
      <output>{value ? <><b>{value}</b> {effortLabel(value)}</> : null}</output>
      <div className="bars">
        {LEVELS.map((n) => (
          <label key={n} className={value && n <= value ? 'on' : ''}>
            <input type="radio" name="effort" checked={value === n} aria-label={`${n} ${effortLabel(n)}`} onChange={() => onChange(n)} />
            <i style={{ height: `${24 + n * 4}px` }} />
          </label>
        ))}
      </div>
      <div className="scale" aria-hidden><span>쉬움</span><span>보통</span><span>힘듦</span><span>최대</span></div>
    </fieldset>
  )
}
