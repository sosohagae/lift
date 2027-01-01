'use client'

import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { newId, setMeta, startWorkout, updateSettings } from '@/data/actions'
import { bodyRef, daysBetween } from '@/rules/body'
import { EXERCISES, ROUTINE_IDS, slotById } from '@/rules/catalog'
import { relativeChange } from '@/rules/load'
import { workingSets } from '@/rules/progression'
import { buildToday, type PlannedItem, type TodayPlan } from '@/rules/session'
import { suggestSetAdd } from '@/rules/set-add'
import type { ItemPlan, Muscle, RoutineId, Slot, Weight } from '@/rules/types'
import { STALLED_HELP } from './Backup'
import { FinishSheet } from './FinishSheet'
import { formatDayFull, formatWeight, planWeight } from './format'
import { RecoveryRow } from './RecoveryRow'
import { PageTitle } from './parts/PageTitle'
import { ExerciseRow } from './parts/ExerciseRow'
import { Sheet } from './parts/Sheet'
import { Ticks } from './parts/Ticks'
import { type AppData, useSave } from './useAppData'

type Row = { slot: Slot; exerciseId: string; plan: ItemPlan; done: boolean; planned?: PlannedItem }
const HIDE_DAYS = 7

const setsLine = (r: Row) =>
  `${r.plan.sets}세트 × ${r.plan.repMin}~${r.plan.repMax}회, ${planWeight(r.plan, EXERCISES[r.exerciseId].load)}`

function noticeText(plan: TodayPlan, answered: boolean): string | null {
  const cut = plan.items.some((i) => i.plan.sets < i.plan.baseSets)
  switch (plan.notice) {
    case 'comeback': {
      const long = plan.items.some((i) => i.rec.action === 'comeback' && i.rec.targetRir[1] === 4)
      if ((plan.gapDays ?? 0) >= 8) return `${plan.gapDays}일 쉬었어요. 오늘은 종목마다 1세트만 줄여요.${long ? ' 무게도 조금 낮춰요.' : ''}`
      if (plan.items.some((i) => i.rec.action === 'retry') && !answered) return '지난번엔 가볍게 복귀했어요. 몸이 괜찮으면 원래 세트로 돌아가요.'
      return '오랜만에 하는 종목은 1세트 줄여요.'
    }
    case 'overload': return '횟수가 준 종목이 많고 피로가 쌓였어요. 이번 주에는 C와 D를 쉬어요.'
    case 'worn': return cut ? '지난 운동이 최대 강도라 피곤한 부위만 1세트 줄였어요.' : '지난 운동이 최대 강도였어요. 아래에서 회복 상태를 골라 주세요.'
    case 'intro': return cut ? '처음에는 1세트씩만 해요. 다음 A와 B를 잘 마치면 2세트로 늘려요.' : '선택 운동도 원래 세트로 해요.'
    case 'extra': return '이번 주 A와 B를 마쳤어요. 짧은 선택 운동이에요.'
    default: return null
  }
}

export function Today({ data, stalled, onOpenWorkout }: { data: AppData; stalled: boolean; onOpenWorkout: () => void }) {
  const { active, today } = data
  const [picked, setPicked] = useState<RoutineId>()
  const [volume, setVolume] = useState<'full' | 'cut'>()
  const [sore, setSore] = useState<Muscle[] | null>(null)
  const [chosen, setChosen] = useState<Record<string, Weight>>({})
  const [open, setOpen] = useState<string | null>(null)
  const [finishing, setFinishing] = useState(false)
  const { error, save } = useSave()

  const base = buildToday({ ...data, routine: active?.routine ?? picked, sore, volume })
  const plan: TodayPlan = {
    ...base,
    items: base.items.map((i) => {
      const weight = chosen[i.slot.id]
      // 무게를 바꾸면 늘려 둔 횟수 범위도 처음으로 돌린다.
      return weight ? { ...i, plan: { ...i.plan, weight, repGoals: undefined, repMax: i.plan.repMin + i.slot.repMax - i.slot.repMin } } : i
    }),
  }
  const rows: Row[] = active
    ? active.items.map((i) => ({ slot: slotById(i.slotId), exerciseId: i.exerciseId, plan: i.plan, done: !!i.stop || workingSets(i).length >= i.plan.sets + i.extraSets }))
    : plan.items.map((i) => ({ ...i, done: false, planned: i }))
  const total = rows.reduce((n, r) => n + r.plan.sets, 0)
  const doneSets = active ? active.items.reduce((n, i) => n + Math.min(workingSets(i).length, i.plan.sets), 0) : 0
  const notice = active ? null : noticeText(plan, sore !== null)
  const cut = plan.items.some((i) => i.plan.sets < i.plan.baseSets)
  const hidden = data.meta.setAddHiddenOn as string | undefined
  const addition = !active && !(hidden && daysBetween(hidden, today) < HIDE_DAYS) ? suggestSetAdd({ ...data, sore }) : null

  const increase = (i?: PlannedItem) => {
    if (!i?.rec.previous || !i.plan.weight) return null
    const diff = Math.round(Math.abs(i.plan.weight.value - i.rec.previous.value) * 100) / 100
    return EXERCISES[i.exerciseId].load === 'assist' ? `추 ▼ ${diff}` : `▲ ${diff}${i.plan.weight.unit}`
  }

  const start = () => save(async () => {
    await startWorkout(plan, bodyRef(data.measures, today).kg, Date.now(), sore)
    onOpenWorkout()
  })

  return (
    <main className="app with-nav">
      <PageTitle>오늘의 운동</PageTitle>
      {!active && (
        <SegmentedControl label="루틴" layout="fill" value={plan.routine} onChange={(v) => { setPicked(v as RoutineId); setChosen({}) }}>
          {ROUTINE_IDS.map((r) => <SegmentedControlItem key={r} value={r} label={r} />)}
        </SegmentedControl>
      )}
      <div className="scroll">
        {stalled && <Banner status="warning" title="백업이 멈췄어요" description={STALLED_HELP} collapsible={{ defaultIsOpen: false }} />}
        {notice && (
          <div className="notice">
            <span className="grow">{notice}</span>
            {plan.notice === 'comeback'
              ? !plan.painful && <Button size="sm" variant="ghost" label="아파서 쉬었어요" onClick={() => save(() => updateSettings((s) => { s.painBreakFrom = today }))} />
              : plan.notice !== 'extra' && <Button size="sm" variant="ghost" label={cut ? '원래대로 하기' : '줄여서 하기'} onClick={() => setVolume(cut ? 'full' : 'cut')} />}
          </div>
        )}
        {!active && plan.painful && (
          <Banner status="warning" title="아파서 쉰 종목은 무게를 직접 골라 주세요" description="아프면 쉬고, 계속 아프면 진료를 받으세요."
            endContent={<Button size="sm" variant="secondary" label="아픈 건 아니에요" onClick={() => save(() => updateSettings((s) => { s.painBreakFrom = null }))} />} />
        )}
        {!active && <RecoveryRow value={sore} onChange={setSore} />}
        <section className="hero" aria-label="오늘 루틴">
          <div className="between">
            <span>{formatDayFull(today)}{active ? ', 운동 중' : ''}</span>
            <small>{plan.gapDays === null ? '첫 운동' : plan.gapDays === 0 ? '마지막 운동 오늘' : `마지막 운동 ${plan.gapDays}일 전`}</small>
          </div>
          <div className="between" style={{ alignItems: 'flex-end' }}>
            <div>
              <b>루틴 {plan.routine}</b>
              <small>약 {plan.estimatedMin}분{plan.kcal ? `, ${plan.kcal}kcal 소모` : ''}</small>
            </div>
            <div>
              <Ticks on={doneSets} total={total} label={`${total}세트 중 ${doneSets}세트 완료`} />
              <small>{doneSets} / {total}세트</small>
            </div>
          </div>
        </section>
        {rows.map((r, n) => (
          <ExerciseRow key={r.slot.id} index={n + 1} title={EXERCISES[r.exerciseId].name} detail={setsLine(r)} done={r.done}
            change={increase(r.planned)}
            check={!!r.planned && !chosen[r.slot.id] && (!!r.planned.rec.alternative || r.planned.rec.action === 'manual')}
            onClick={() => setOpen(r.slot.id)} />
        ))}
        {!rows.length && <Text color="secondary" as="p" display="block">피곤한 부위를 빼면 남는 종목이 없어요. 오늘은 쉬어요.</Text>}
        {addition && (
          <Card padding={4}>
            <Text type="label" as="div" display="block">{EXERCISES[addition.exerciseId].name}을 1세트 늘려 볼까요?</Text>
            <div className="row" style={{ marginTop: 12 }}>
              <Button variant="primary" label="늘리기" onClick={() => save(() => updateSettings((s) => {
                s.setChanges.push({ id: newId(), exerciseId: addition.exerciseId, muscle: addition.muscle, acceptedOn: today })
              }))} />
              <Button variant="secondary" label="나중에" onClick={() => save(() => setMeta('setAddHiddenOn', today))} />
            </div>
          </Card>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <div className="cta">
        {active
          ? (
            <>
              <Button className="main" label="이어서 하기" onClick={onOpenWorkout} />
              <Button variant="ghost" label="여기서 끝내기" onClick={() => setFinishing(true)} />
            </>
          )
          : <Button className="main" label="운동 시작" isDisabled={!rows.length} onClick={start} />}
      </div>
      {rows.filter((r) => r.slot.id === open).map((r) => {
        const load = EXERCISES[r.exerciseId].load
        const alt = r.planned?.rec.alternative
        const change = alt && r.planned!.rec.weight && relativeChange(r.planned!.rec.weight, alt.weight, load, bodyRef(data.measures, today).kg)
        return (
          <Sheet key={r.slot.id} title={EXERCISES[r.exerciseId].name} onClose={() => setOpen(null)}>
            <div className="between">
              <span className="big">{planWeight(r.plan, load)}</span>
              <span>{r.plan.sets}세트 × {r.plan.repMin}~{r.plan.repMax}회</span>
            </div>
            {r.planned && <Text type="supporting" color="secondary" as="div" display="block">{r.planned.rec.reason}. {[...new Set(r.planned.rec.targetRir)].join('~')}회 더 할 수 있을 만큼 남겨요.</Text>}
            {alt && (
              <Button variant="secondary"
                label={chosen[r.slot.id] ? '원래 무게로 되돌리기' : `${formatWeight(alt.weight, load)}${load === 'assist' ? '번' : ''}으로 바꾸기${change ? ` (${Math.round(change * 100)}%)` : ''}`}
                onClick={() => setChosen(({ [r.slot.id]: was, ...rest }) => (was ? rest : { ...rest, [r.slot.id]: alt.weight }))} />
            )}
          </Sheet>
        )
      })}
      {finishing && active && <FinishSheet workout={active} onClose={() => setFinishing(false)} onDone={() => setFinishing(false)} />}
    </main>
  )
}
