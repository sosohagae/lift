'use client'

import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { NumberInput } from '@astryxdesign/core/NumberInput'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import { addMeasures, deleteMeasure, editMeasure, restoreMeasure } from '@/data/actions'
import { bodyRef, muscleTrend } from '@/rules/body'
import type { Measure } from '@/rules/types'
import { BackupCard } from './Backup'
import { ExerciseSettings } from './ExerciseSettings'
import { formatDay } from './format'
import { PageTitle } from './parts/PageTitle'
import { Sheet } from './parts/Sheet'
import { UndoNotice } from './parts/UndoNotice'
import { TrendChart } from './TrendChart'
import { type AppData, useCommit, useSave } from './useAppData'
import type { BackupState } from './useBackup'

type Kind = Measure['kind']
export const WEIGHT_RANGE = [30, 200] as const
const RANGE = { weight: WEIGHT_RANGE, muscle: [10, 80] } as const
const NAME = { weight: '체중', muscle: '근육량' }
const TREND = { insufficient: '8주 넘게 3번 이상 재면 추세가 나와요', uncertain: '아직 뚜렷한 변화가 없어요', up: '늘고 있어요', down: '줄고 있어요' }
const LIST = 10

const inRange = (kind: Kind, kg: number) => kg >= RANGE[kind][0] && kg <= RANGE[kind][1]
const validDate = (date: string, today: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today
const rangeText = (kinds: Kind[]) => `${kinds.map((k) => `${NAME[k]} ${RANGE[k].join('~')}kg`).join(', ')} 사이로, 날짜는 오늘까지로 넣어 주세요`

export function Body({ data, backup }: { data: AppData; backup: BackupState }) {
  const { measures, today } = data
  const [round, setRound] = useState(0)
  return (
    <main className="app">
      <PageTitle>몸상태</PageTitle>
      <div className="scroll with-nav">
        <NewMeasures key={round} today={today} onSaved={() => setRound(round + 1)} />
        <Trends measures={measures} today={today} />
        <ExerciseSettings settings={data.settings} />
        {backup.remote && <BackupCard backup={backup} working={!!data.active} />}
      </div>
    </main>
  )
}

function DateInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <TextInput label="날짜" type={'date' as 'text'} size="lg" value={value} onChange={onChange} />
}

/** 한쪽만 넣어도 저장된다. */
function NewMeasures({ today, onSaved }: { today: string; onSaved: () => void }) {
  const [kg, setKg] = useState<Record<Kind, number | null>>({ weight: null, muscle: null })
  const [date, setDate] = useState(today)
  const [wrong, setWrong] = useState<string | null>(null)
  const { error, save } = useSave()
  const submit = useCommit(async () => {
    const filled = (['weight', 'muscle'] as const).filter((k) => kg[k] !== null)
    const bad = filled.filter((k) => !inRange(k, kg[k]!))
    const problem = !filled.length ? '체중이나 근육량을 넣어 주세요' : bad.length || !validDate(date, today) ? rangeText(bad.length ? bad : filled) : null
    setWrong(problem)
    if (problem) return
    const at = Date.now()
    if (await save(() => addMeasures(filled.map((kind) => ({ kind, kg: kg[kind]!, date, at, standard: true, device: '' }))))) onSaved()
  })
  return (
    <Card padding={4}>
      <section className="stack" aria-label="새로 재기">
        <div className="row">
          {(['weight', 'muscle'] as const).map((k) => (
            <div key={k} className="grow">
              <NumberInput label={NAME[k]} units="kg" size="lg" value={kg[k]} step={0.1} hasClear onChange={(v) => setKg((was) => ({ ...was, [k]: v }))} />
            </div>
          ))}
        </div>
        <DateInput value={date} onChange={setDate} />
        {(wrong ?? error) && <p className="error" role="alert">{wrong ?? error}</p>}
        <Button variant="primary" label="저장" onClick={submit} />
      </section>
    </Card>
  )
}

function Trends({ measures, today }: { measures: Measure[]; today: string }) {
  const [kind, setKind] = useState<Kind>('weight')
  const [editing, setEditing] = useState<Measure | null>(null)
  const [all, setAll] = useState(false)
  const [removed, setRemoved] = useState<Measure | null>(null)
  const { error, save } = useSave()
  const list = measures.filter((m) => m.kind === kind && m.deletedAt === null).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)
  // 그래프는 하루 한 점. 실제로 잰 값이 있으면 첫 실행 때 적은 참고값은 뺀다.
  const measured = list.filter((m) => m.standard)
  const daily = [...new Map((measured.length ? measured : list).map((m) => [m.date, m])).values()]
  const ref = bodyRef(measures, today)
  const trend = muscleTrend(measures, today)
  const diff = trend.diffKg === null ? '' : ` (${trend.diffKg > 0 ? '+' : ''}${Math.round(trend.diffKg * 10) / 10}kg)`
  const summary = kind === 'muscle' ? TREND[trend.status] + diff : {
    stable: `최근 7일 기준 ${ref.kg}kg`, provisional: `임시 기준 ${ref.kg}kg`, none: '최근 30일 안에 잰 값이 없어요',
  }[ref.status]
  return (
    <Card padding={4}>
      <section className="stack" aria-label="추세">
        <SegmentedControl label="추세" layout="fill" value={kind} onChange={(v) => { setKind(v as Kind); setAll(false) }}>
          <SegmentedControlItem value="weight" label={NAME.weight} />
          <SegmentedControlItem value="muscle" label={NAME.muscle} />
        </SegmentedControl>
        <Text color="secondary" as="p" display="block">{summary}</Text>
        <TrendChart points={daily.slice(-30)} label={NAME[kind]} />
        {removed && (
          <UndoNotice text={`${formatDay(removed.date)} ${NAME[removed.kind]} 기록을 지웠어요`} onUndo={async () => {
            if (await save(() => restoreMeasure(removed.id))) setRemoved(null)
          }} />
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div>
          {(all ? list.toReversed() : list.toReversed().slice(0, LIST)).map((m) => (
            <button key={m.id} type="button" className="line" aria-label={`${formatDay(m.date)} ${NAME[kind]} ${m.kg}kg 고치기`} onClick={() => setEditing(m)}>
              <span className="grow">{formatDay(m.date)}</span>
              {!m.standard && <span className="small dim">참고용</span>}
              <b>{m.kg}kg</b>
            </button>
          ))}
        </div>
        {!all && list.length > LIST && <Button variant="ghost" label="모두 보기" onClick={() => setAll(true)} />}
      </section>
      {editing && <EditSheet measure={editing} today={today} onClose={() => setEditing(null)} onDeleted={() => setRemoved(editing)} />}
    </Card>
  )
}

function EditSheet({ measure, today, onClose, onDeleted }: { measure: Measure; today: string; onClose: () => void; onDeleted: () => void }) {
  const [kg, setKg] = useState<number | null>(measure.kg)
  const [date, setDate] = useState(measure.date)
  const [wrong, setWrong] = useState(false)
  const { error, save } = useSave()
  const submit = useCommit(async () => {
    const ok = kg !== null && inRange(measure.kind, kg) && validDate(date, today)
    setWrong(!ok)
    if (ok && await save(() => editMeasure(measure.id, { kg, date }))) onClose()
  })
  return (
    <Sheet title={`${formatDay(measure.date)} 기록 고치기`} onClose={onClose}>
      <NumberInput label={NAME[measure.kind]} units="kg" size="lg" value={kg} step={0.1} hasClear onChange={setKg} />
      <DateInput value={date} onChange={setDate} />
      {(wrong || error) && <p className="error" role="alert">{wrong ? rangeText([measure.kind]) : error}</p>}
      <Button variant="primary" label="저장" onClick={submit} />
      <Button variant="destructive" label="지우기" onClick={async () => { if (await save(() => deleteMeasure(measure.id))) { onDeleted(); onClose() } }} />
    </Sheet>
  )
}
