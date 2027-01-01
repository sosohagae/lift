import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { NumberInput } from '@astryxdesign/core/NumberInput'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { updateSettings } from '@/data/actions'
import { EXERCISES, ROUTINES } from '@/rules/catalog'
import { settingFor } from '@/rules/session'
import type { ExerciseSetting, Slot, Weight } from '@/rules/types'
import { Sheet } from './parts/Sheet'
import { useCommit, useSave } from './useAppData'

const SLOTS = Object.values(ROUTINES).flat()
const SUB_REST = 60

export function ExerciseSettings({ settings }: { settings: Record<string, ExerciseSetting> }) {
  const [open, setOpen] = useState<string | null>(null)
  const ids = [...new Set([...SLOTS.map((s) => s.exerciseId), ...Object.keys(settings)])]
  return (
    <Card padding={4}>
      <section aria-label="종목 설정">
        <Text type="label" as="div" display="block">종목 설정</Text>
        {ids.map((id) => {
          const { step } = settingFor(settings, id)
          return (
            <button key={id} type="button" className="line" onClick={() => setOpen(id)}>
              <span className="grow">{EXERCISES[id].name}</span>
              <span className="small dim">{EXERCISES[id].load === 'bodyweight' ? '맨몸' : step ? `한 칸 ${step.value}${step.unit}` : '한 칸 안 정함'}</span>
              <ChevronRight size={16} className="dim" aria-hidden />
            </button>
          )
        })}
      </section>
      {open && <SettingSheet id={open} setting={settingFor(settings, open)} slot={SLOTS.find((s) => s.exerciseId === open)} onClose={() => setOpen(null)} />}
    </Card>
  )
}

function SettingSheet({ id, setting, slot, onClose }: { id: string; setting: ExerciseSetting; slot?: Slot; onClose: () => void }) {
  const exercise = EXERCISES[id]
  const assist = exercise.load === 'assist'
  const was = { unit: setting.step?.unit ?? setting.start?.unit ?? exercise.start?.unit ?? 'kg', equipment: setting.equipment }
  const [step, setStep] = useState<number | null>(setting.step?.value ?? null)
  const [unit, setUnit] = useState<Weight['unit']>(assist ? 'lb' : was.unit)
  const [equipment, setEquipment] = useState(setting.equipment)
  const [rest, setRest] = useState<number | null>(setting.restSec ?? slot?.restSec ?? SUB_REST)
  const [wrong, setWrong] = useState(false)
  const { error, save } = useSave()
  const renewed = unit !== was.unit || equipment.trim() !== was.equipment
  const valid = (step === null || step > 0) && rest !== null && rest >= 0 && rest <= 600

  const submit = useCommit(async () => {
    setWrong(!valid)
    if (!valid) return
    const next: ExerciseSetting = {
      step: step === null ? null : { value: step, unit },
      equipment: equipment.trim(),
      restSec: rest,
      // 단위가 바뀌면 예전 시작 무게는 뜻이 달라진다.
      start: unit === was.unit ? setting.start : null,
    }
    if (await save(() => updateSettings((s) => { s.exercises[id] = next }))) onClose()
  })
  return (
    <Sheet title={exercise.name} onClose={onClose}>
      {exercise.load !== 'bodyweight' && (
        <>
          {!assist && (
              <SegmentedControl label="단위" layout="fill" value={unit} onChange={(v) => setUnit(v as Weight['unit'])}>
                <SegmentedControlItem value="kg" label="kg" />
                <SegmentedControlItem value="lb" label="lb" />
              </SegmentedControl>
            )}
          <NumberInput label="한 칸" units={unit} size="lg" value={step} hasClear onChange={setStep} />
        </>
      )}
      <TextInput label="기구 이름" size="lg" placeholder="다른 기구를 쓸 때만 적어요" value={equipment} onChange={setEquipment} />
      <NumberInput label="휴식 시간" units="초" size="lg" value={rest} step={15} isIntegerOnly hasClear onChange={setRest} />
      {renewed && <Text color="secondary" as="p" display="block">새 기구로 보고 기준을 다시 잡아요.</Text>}
      {wrong && <p className="error" role="alert">한 칸은 0보다 크게, 휴식은 0~600초로 넣어 주세요</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <Button variant="primary" label="저장" onClick={submit} />
    </Sheet>
  )
}
