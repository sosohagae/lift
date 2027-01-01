import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { NumberInput } from '@astryxdesign/core/NumberInput'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useCommit } from './useAppData'
import type { Exercise, Weight } from '@/rules/types'

/** 첫날 한 번, 시작 무게와 기구 한 칸을 묻는다. */
export function SetupCard({ exercise, needWeight, careful, needStep, unit, onSave, onLater }: {
  exercise: Exercise; needWeight: boolean; careful: boolean; needStep: boolean; unit: Weight['unit'] | null
  onSave: (v: { start?: Weight; step?: Weight }) => void; onLater: () => void
}) {
  const [weight, setWeight] = useState<number | null>(null)
  const [step, setStep] = useState<number | null>(null)
  const [missing, setMissing] = useState(false)
  const [picked, setPicked] = useState<Weight['unit']>(unit ?? 'kg')
  const assist = exercise.load === 'assist'
  const positive = (n: number | null) => n !== null && n > 0
  const submit = (withStep: boolean) => {
    const ok = (!needWeight || positive(weight)) && (!needStep || !withStep || positive(step))
    setMissing(!ok)
    if (!ok) return
    if (!withStep) onLater()
    if (withStep || needWeight) onSave({
      ...(needWeight ? { start: { value: weight!, unit: picked } } : {}),
      ...(withStep && needStep ? { step: { value: step!, unit: picked } } : {}),
    })
  }
  const save = useCommit(() => submit(true))
  const later = useCommit(() => submit(false))
  return (
    <Card padding={4}>
      <div className="stack">
        {needWeight && (
          <>
            <Text type="label" as="div" display="block">{careful ? '오늘 할 무게를 골라요' : '시작 무게를 정해요'}</Text>
            <Text type="supporting" color="secondary" as="div" display="block">{careful ? '아프지 않고 3~4회 더 할 수 있는 가벼운 무게로 골라요' : '가장 가벼운 무게부터 5~8회 해 보고, 2~3회 더 할 수 있는 무게로 골라요'}{exercise.load === 'perHand' ? '. 한 손 무게로 적어요' : ''}</Text>
            <NumberInput label="시작 무게" isLabelHidden size="lg" units={picked} value={weight} min={0} max={999} hasClear onChange={setWeight} />
          </>
        )}
        {needStep && (
          <>
            <Text type="label" as="div" display="block">한 칸이 얼마인가요?</Text>
            <NumberInput label="한 칸" isLabelHidden size="lg" units={picked} value={step} min={0} max={100} hasClear onChange={setStep} />
          </>
        )}
        {!unit && (
          <SegmentedControl label="단위" layout="fill" value={picked} onChange={(v) => setPicked(v as Weight['unit'])}>
            <SegmentedControlItem value="kg" label="kg" />
            <SegmentedControlItem value="lb" label="lb" />
          </SegmentedControl>
        )}
        {missing && <p className="error" role="alert">0보다 큰 값을 넣어 주세요</p>}
        <div className="row">
          <Button variant="primary" label="저장" onClick={save} />
          {needStep && (
            <Button variant="ghost" label={needWeight ? '한 칸은 나중에' : '나중에'} onClick={later} />
          )}
        </div>
      </div>
    </Card>
  )
}
