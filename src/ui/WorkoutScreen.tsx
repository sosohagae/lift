'use client'

import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Text } from '@astryxdesign/core/Text'
import { ChevronLeft, Ellipsis } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { deleteSet, newId, restoreSet, saveSet, setMeta, updateSettings, updateWorkout } from '@/data/actions'
import { EXERCISES, slotById } from '@/rules/catalog'
import { sameWeight, toKg } from '@/rules/load'
import { historyFor, workingSets } from '@/rules/progression'
import { LIMIT_MIN, nextSet, restFor, settingFor, timeCheck, WARMUP_REST_SEC } from '@/rules/session'
import type { ExerciseSetting, Rir, SetRecord, Weight, Workout, WorkoutItem } from '@/rules/types'
import { FinishSheet } from './FinishSheet'
import { unitLabel } from './format'
import { MoreSheet } from './MoreSheet'
import { NumberDial } from './parts/NumberDial'
import { RestBar } from './parts/RestBar'
import { type Field, SetRow } from './parts/SetRow'
import { UndoNotice } from './parts/UndoNotice'
import { SetupCard } from './SetupCard'
import { SubstituteSheet } from './SubstituteSheet'
import { type AppData, useNow, useSave } from './useAppData'
import { useWakeLock } from './useWakeLock'

const WARMUP_REPS = 8
const EMPTY_BAR = 20
/** 두 번 누른 둘째 번이 바로 이어진 다음 세트에 닿지 않게 한다. */
const DOUBLE_TAP_MS = 600

type Draft = { weight: Weight | null; reps: number }
type Rest = { setId: string; addedSec: number; skipped: boolean }

function warmupWeight(weight: Weight | null, exerciseId: string, step: Weight | null): Weight | null {
  if (!weight) return null
  const size = step && step.unit === weight.unit ? step.value : 1
  const half = Math.floor(weight.value / 2 / size) * size
  const barbell = EXERCISES[exerciseId].load === 'total' && EXERCISES[exerciseId].defaultStep?.value === 2.5
  return { unit: weight.unit, value: barbell ? Math.max(EMPTY_BAR, half) : Math.max(size, half) }
}

export function WorkoutScreen({ workout, data, onBack }: { workout: Workout; data: AppData; onBack: () => void }) {
  const current = nextSet(workout)
  const allSets = workout.items.flatMap((item) => item.sets.map((set) => ({ item, set }))).sort((a, b) => a.set.at - b.set.at)
  const latest = allSets.at(-1)
  const item = current ? workout.items.find((i) => i.slotId === current.slotId)! : null
  const paused = workout.pauses.some((p) => p.to === null)
  const [sheet, setSheet] = useState<'more' | 'substitute' | 'finish' | null>(null)
  const noWakeLock = useWakeLock()
  const time = timeCheck(workout, useNow(30_000))
  const { error, save } = useSave()

  const total = workout.items.reduce((n, i) => n + i.plan.sets + i.extraSets, 0)
  const done = workout.items.reduce((n, i) => n + workingSets(i).length, 0)

  const rest = data.meta.rest as Rest | undefined
  const restState = latest && rest?.setId === latest.set.id ? rest : { setId: latest?.set.id ?? '', addedSec: 0, skipped: false }
  const restSec = latest
    ? (latest.set.warmup ? WARMUP_REST_SEC : restFor(slotById(latest.item.slotId), settingFor(data.settings, latest.item.exerciseId))) + restState.addedSec
    : 0

  // 종목의 마지막 본세트를 막 끝냈으면 여유 횟수를 묻는다.
  const asked = latest && !latest.set.warmup && latest.set.rir === null && data.meta.rirSkipped !== latest.set.id &&
    workingSets(latest.item).length >= latest.item.plan.sets + latest.item.extraSets ? latest : null

  // 큰 동작에서 횟수가 갑자기 줄면 더 쉬라고 알린다.
  const [before, after] = latest && !latest.set.warmup ? workingSets(latest.item).slice(-2) : []
  const tiring = latest && EXERCISES[latest.item.exerciseId].kind === 'compound' && after && sameWeight(before.weight, after.weight) && before.reps - after.reps >= 3

  return (
    <main className="app">
      <div className="between">
        <IconButton label="뒤로" icon={<ChevronLeft size={18} />} variant="secondary" onClick={onBack} />
        <div className="row">
          {item && <Button label="종목 바꾸기" variant="secondary" onClick={() => setSheet('substitute')} />}
          <IconButton label="더보기" icon={<Ellipsis size={18} />} variant="secondary" onClick={() => setSheet('more')} />
        </div>
      </div>
      {paused && (
        <Banner status="warning" title="일시정지 중이에요" endContent={
          <Button size="sm" variant="secondary" label="계속하기" onClick={() => save(() => updateWorkout(workout.id, (w) => {
            for (const p of w.pauses) p.to ??= Date.now()
          }))} />
        } />
      )}
      {time && !paused && (time.kind === 'end'
        ? <Banner status="warning" title={`${LIMIT_MIN}분이 됐어요. 남은 세트는 다음에 해요`} endContent={
            <Button size="sm" variant="secondary" label="끝내러 가기" onClick={() => setSheet('finish')} />
          } />
        : <Banner status="info" title={`이대로면 약 ${time.endMin}분에 끝나요`} endContent={
            <Button size="sm" variant="secondary" label={`${EXERCISES[workout.items.find((i) => i.slotId === time.slotId)!.exerciseId].name} 1세트 빼기`}
              onClick={() => save(() => updateWorkout(workout.id, (w) => { w.items.find((i) => i.slotId === time.slotId)!.extraSets -= 1 }))} />
          } />
      )}
      {noWakeLock && !data.meta.wakeLockNoted && (
        <Banner status="info" title="화면이 꺼질 수 있어요" description="아이폰 설정의 디스플레이 및 밝기에서 자동 잠금을 안 함으로 바꾸면 화면이 계속 켜져 있어요. 운동이 끝나면 설정을 되돌려 주세요." isDismissable onDismiss={() => void setMeta('wakeLockNoted', true)} />
      )}
      {item && current
        ? <ItemPanel key={`${item.slotId}:${item.exerciseId}`} workout={workout} item={item} warmup={current.warmup} data={data} paused={paused}
            progress={<ProgressBar label="전체 진행" isLabelHidden value={done} max={total} />} />
        : (
          <div className="scroll">
            <Heading level={1}>다 했어요</Heading>
            <ProgressBar label="전체 진행" isLabelHidden value={done} max={Math.max(total, 1)} />
            <Text color="secondary" as="p" display="block">오늘 본세트 {done}개를 기록했어요.</Text>
          </div>
        )}
      <div className="foot">
        {error && <p className="error" role="alert">{error}</p>}
        {asked && (
          <Card padding={3}>
            <div className="stack" style={{ gap: 8 }}>
              <div className="between">
                <Text type="label" as="div" display="block">{EXERCISES[asked.item.exerciseId].name}, 몇 번 더 할 수 있었나요?</Text>
                <Button variant="ghost" label="건너뛰기" onClick={() => save(() => setMeta('rirSkipped', asked.set.id))} />
              </div>
              <SegmentedControl label="여유 횟수" layout="fill" value="" onChange={(v) =>
                save(() => saveSet(workout.id, asked.item.slotId, { ...asked.set, rir: Number(v) as Rir }))}>
                {['0', '1', '2', '3'].map((v) => <SegmentedControlItem key={v} value={v} label={v} />)}
                <SegmentedControlItem value="4" label="4+" />
              </SegmentedControl>
            </div>
          </Card>
        )}
        {current
          ? latest && !restState.skipped && !paused && (
            <>
              {latest.item.slotId !== item!.slotId && <Text type="supporting" color="secondary" as="div" display="block">다음: {EXERCISES[item!.exerciseId].name}</Text>}
              {tiring && <Text type="supporting" color="secondary" as="div" display="block">횟수가 많이 줄었어요. 30~60초 더 쉬어도 돼요</Text>}
              <RestBar endsAt={latest.set.at + restSec * 1000} totalSec={restSec}
                onAdd={() => void save(() => setMeta('rest', { ...restState, addedSec: restState.addedSec + 30 }))}
                onSkip={() => void save(() => setMeta('rest', { ...restState, skipped: true }))} />
            </>
          )
          : <div className="cta"><Button className="main" label="운동 끝내기" onClick={() => setSheet('finish')} /></div>}
      </div>
      {sheet === 'more' && <MoreSheet workout={workout} item={item} onClose={() => setSheet(null)} onFinish={() => setSheet('finish')} />}
      {sheet === 'substitute' && item && <SubstituteSheet workout={workout} item={item} data={data} onClose={() => setSheet(null)} />}
      {sheet === 'finish' && <FinishSheet workout={workout} onClose={() => setSheet(null)} onDone={onBack} />}
    </main>
  )
}

function ItemPanel({ workout, item, warmup, data, paused, progress }: {
  workout: Workout; item: WorkoutItem; warmup: boolean; data: AppData; paused: boolean; progress: React.ReactNode
}) {
  const exercise = EXERCISES[item.exerciseId]
  const { load } = exercise
  const setting = settingFor(data.settings, item.exerciseId)
  const { error, save } = useSave()

  const working = workingSets(item)
  const warmed = item.sets.filter((s) => s.warmup)
  const index = warmup ? warmed.length : working.length
  const key = `${warmup}:${index}`

  const previous = historyFor(item.exerciseId, item.equipment, data.workouts).filter((e) => workingSets(e.item).length).at(-1)
  const lastTime = previous ? workingSets(previous.item) : []
  // 직접 고르기로 한 종목은 예전 시작 무게로 채우지 않는다.
  const weight = working.at(-1)?.weight ?? item.plan.weight ?? (item.plan.pick ? null : setting.start ?? exercise.start)
  const goal = (n: number) => {
    if (sameWeight(weight, item.plan.weight) && item.plan.repGoals?.[n]) return item.plan.repGoals[n]
    return lastTime[n] && sameWeight(lastTime[n].weight, weight) ? lastTime[n].reps : item.plan.repMin
  }
  const defaults = (isWarmup: boolean, n: number): Draft =>
    isWarmup
      ? { weight: warmed.at(-1)?.weight ?? warmupWeight(weight, item.exerciseId, setting.step), reps: WARMUP_REPS }
      : { weight, reps: goal(n) }

  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [field, setField] = useState<Field>('reps')
  const [editing, setEditing] = useState<string | null>(null)
  const [removed, setRemoved] = useState<{ set: SetRecord; at: number; name: string } | null>(null)
  const draft = drafts[key] ?? defaults(warmup, index)
  // 같은 세트를 여러 번 눌러도 같은 ID라 하나만 남는다.
  const setId = useMemo(newId, [key])
  const busy = useRef(false)
  const openedAt = useRef(Date.now())
  const nowRow = useRef<HTMLDivElement>(null)
  // 최신 Chrome은 scrollIntoView가 Promise를 돌려주므로 반환하지 않는다.
  useEffect(() => { void nowRow.current?.scrollIntoView({ block: 'nearest' }) }, [key])

  const complete = async () => {
    if (busy.current || Date.now() - openedAt.current < DOUBLE_TAP_MS) return
    busy.current = true
    const ok = await save(() => saveSet(workout.id, item.slotId, { id: setId, warmup, ...draft, rir: null, at: Date.now() }))
    if (ok) {
      openedAt.current = Date.now()
      setField('reps')
      setEditing(null)
      setRemoved(null)
    }
    busy.current = false
  }

  const edited = item.sets.find((s) => s.id === editing)
  const shown: Draft = edited ?? draft
  const change = (next: Draft) =>
    edited ? void save(() => saveSet(workout.id, item.slotId, { ...edited, ...next })) : setDrafts((d) => ({ ...d, [key]: next }))

  const needWeight = load !== 'bodyweight' && !weight
  const needStep = load !== 'bodyweight' && !setting.step && data.meta[`stepLater:${item.exerciseId}`] !== data.today
  const setup = !edited && (needWeight || (needStep && !item.sets.length))
  const saveSetup = (v: Partial<Pick<ExerciseSetting, 'start' | 'step'>>) => save(async () => {
    const { start, ...rest } = v
    // 아프거나 오래 쉰 날 고른 무게는 오늘 계획에만 쓴다.
    if (item.plan.pick && start) await updateWorkout(workout.id, (w) => { w.items.find((i) => i.slotId === item.slotId)!.plan.weight = start })
    const kept = item.plan.pick ? rest : v
    if (Object.keys(kept).length) await updateSettings((s) => { s.exercises[item.exerciseId] = { ...settingFor(s.exercises, item.exerciseId), ...kept } })
  })

  const stepSize = shown.weight && setting.step
    ? setting.step.unit === shown.weight.unit ? setting.step.value : Math.round(toKg(setting.step) * 100) / 100
    : load === 'assist' ? 5 : 2.5

  const row = (isWarmup: boolean, n: number, set?: SetRecord) => {
    const now = !set && isWarmup === warmup && n === index
    const v: Draft = set ?? (now ? draft : defaults(isWarmup, n))
    const active = set ? set.id === editing : now && !edited
    return (
      <div key={`${isWarmup}:${n}`} ref={now ? nowRow : undefined}>
        <SetRow no={isWarmup ? `준비${n + 1}` : `${n + 1}`} name={`${isWarmup ? '준비 ' : ''}${n + 1}세트`}
          weight={load === 'bodyweight' ? '맨몸' : v.weight ? String(v.weight.value) : '?'} unit={unitLabel(load, v.weight)} reps={v.reps}
          state={set ? 'done' : now ? 'now' : 'next'} field={active ? field : null}
          onField={set ? (f) => { setEditing(set.id); setField(f) } : now ? (f) => { setEditing(null); setField(f) } : undefined}
          onComplete={set ? () => setEditing(null) : now && !paused && !setup ? complete : undefined} />
      </div>
    )
  }
  const list = (isWarmup: boolean, sets: SetRecord[], count: number) =>
    Array.from({ length: Math.max(sets.length, count) }, (_, n) => row(isWarmup, n, sets[n]))

  return (
    <>
      <div>
        <Heading level={1}>{exercise.name}</Heading>
        <Text type="supporting" color="secondary" as="div" display="block">
          {item.plan.sets + item.extraSets}세트 중 {working.length}세트 완료. {lastTime.length ? `지난번 ${lastTime.map((s) => s.reps).join(', ')}회` : '첫 기록'}. 목표 {item.plan.repMin}~{item.plan.repMax}회
        </Text>
      </div>
      {progress}
      <div className="scroll" style={{ gap: 8 }}>
        {list(true, warmed, item.warmups)}
        {list(false, working, item.plan.sets + item.extraSets)}
        {setup && (
          <SetupCard exercise={exercise} needWeight={needWeight} careful={!!item.plan.pick} needStep={needStep}
            unit={load === 'assist' ? 'lb' : (weight ?? setting.step ?? setting.start ?? exercise.start)?.unit ?? null}
            onSave={(v) => void saveSetup(v)} onLater={() => void setMeta(`stepLater:${item.exerciseId}`, data.today)} />
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!setup && (
        field === 'weight' && shown.weight
          ? <NumberDial key="weight" label={load === 'assist' ? '추 번호' : '무게'} value={shown.weight.value} step={stepSize} min={load === 'assist' ? 0 : 0.5}
              hint={load === 'assist' ? '숫자가 작을수록 어려워요' : undefined} onChange={(value) => change({ ...shown, weight: { ...shown.weight!, value } })} />
          : <NumberDial key="reps" label="횟수" value={shown.reps} step={1} min={0} onChange={(reps) => change({ ...shown, reps })} />
      )}
      {edited && (
        <div className="row">
          <Button variant="secondary" label="고치기 끝" onClick={() => setEditing(null)} />
          <Button variant="ghost" label="이 세트 지우기" onClick={async () => {
            const at = item.sets.findIndex((s) => s.id === edited.id)
            const name = `${edited.warmup ? '준비 ' : ''}${(edited.warmup ? warmed : working).indexOf(edited) + 1}세트`
            if (!await save(() => deleteSet(workout.id, item.slotId, edited.id))) return
            setEditing(null)
            setRemoved({ set: edited, at, name })
          }} />
        </div>
      )}
      {removed && !edited && (
        <UndoNotice text={`${removed.name}를 지웠어요`} onUndo={async () => {
          if (await save(() => restoreSet(workout.id, item.slotId, removed.set, removed.at))) setRemoved(null)
        }} />
      )}
    </>
  )
}
