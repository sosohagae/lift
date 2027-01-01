import { Button } from '@astryxdesign/core/Button'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import type { Muscle } from '@/rules/types'
import { Sheet } from './parts/Sheet'

const REGIONS: [string, Muscle[]][] = [
  ['가슴', ['chest']], ['등', ['back']], ['어깨', ['frontDelt', 'sideDelt']], ['팔', ['biceps', 'triceps']],
  ['앞허벅지', ['quad']], ['뒤허벅지', ['legCurl', 'hinge']], ['허리와 엉덩이', ['hinge']], ['종아리', ['calf']],
]

/** 시작 전에 회복 상태를 묻는다. 답하지 않아도 시작할 수 있다. */
export function RecoveryRow({ value, onChange }: { value: Muscle[] | null; onChange: (sore: Muscle[] | null) => void }) {
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const toggle = (name: string) => setPicked((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]))
  return (
    <div className="notice">
      <span className="grow">{value === null ? '몸은 회복됐나요?' : value.length ? `피곤한 부위: ${picked.join(', ')}` : '회복 괜찮음'}</span>
      {value === null
        ? (
          <>
            <Button size="sm" variant="ghost" label="괜찮아요" onClick={() => onChange([])} />
            <Button size="sm" variant="ghost" label="피곤해요" onClick={() => setPicking(true)} />
          </>
        )
        : <Button size="sm" variant="ghost" label="다시 고르기" onClick={() => { setPicked([]); onChange(null) }} />}
      {picking && (
        <Sheet title="어디가 피곤한가요?" onClose={() => setPicking(false)}>
          <div className="grid regions">
            {REGIONS.map(([name]) => (
              <Button key={name} variant={picked.includes(name) ? 'primary' : 'secondary'} label={name} aria-pressed={picked.includes(name)} onClick={() => toggle(name)} />
            ))}
          </div>
          <Button variant="primary" label="저장" isDisabled={!picked.length} onClick={() => {
            onChange([...new Set(REGIONS.filter(([name]) => picked.includes(name)).flatMap(([, muscles]) => muscles))])
            setPicking(false)
          }} />
        </Sheet>
      )}
    </div>
  )
}
