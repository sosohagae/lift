import { Card } from '@astryxdesign/core/Card'
import { IconButton } from '@astryxdesign/core/IconButton'
import { NumberInput } from '@astryxdesign/core/NumberInput'
import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'

const tidy = (n: number) => Math.round(n * 1000) / 1000

export function NumberDial({ label, value, step, min, hint, onChange }: {
  label: string; value: number; step: number; min: number; hint?: string; onChange: (value: number) => void
}) {
  const [typing, setTyping] = useState(false)
  const lower = tidy(value - step)
  return (
    <Card padding={3}>
      <div className="dial">
        <IconButton label={`${label} 줄이기`} icon={<Minus size={20} />} variant="secondary" isDisabled={lower < min} onClick={() => onChange(lower)} />
        {typing
          ? <NumberInput label={label} isLabelHidden hasAutoFocus size="lg" width={130} value={value} min={min} max={999}
              isIntegerOnly={label === '횟수'} onChange={onChange} onBlur={() => setTyping(false)} onEnter={() => setTyping(false)} />
          : (
            <button type="button" className="num" aria-label={`${label} ${value} 직접 입력`} onClick={() => setTyping(true)}>
              <small>{lower >= min ? lower : ' '}</small><b>{value}</b><small>{tidy(value + step)}</small>
            </button>
          )}
        <IconButton label={`${label} 늘리기`} icon={<Plus size={20} />} variant="secondary" onClick={() => onChange(tidy(value + step))} />
      </div>
      {hint && <div className="small dim" style={{ textAlign: 'center' }}>{hint}</div>}
    </Card>
  )
}
