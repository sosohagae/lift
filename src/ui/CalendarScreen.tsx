'use client'

import { Calendar, type ISODateString } from '@astryxdesign/core/Calendar'
import { Card } from '@astryxdesign/core/Card'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Text } from '@astryxdesign/core/Text'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { addDays } from '@/rules/body'
import { MUSCLE_NAMES, ROUTINE_IDS, weighted } from '@/rules/catalog'
import { activeMinutes } from '@/rules/session'
import { dayMarks, type Period, periodRange, summarize, within } from '@/rules/summary'
import type { Muscle, RoutineId, Workout } from '@/rules/types'
import { formatDay } from './format'
import { PageTitle } from './parts/PageTitle'
import { Ticks } from './parts/Ticks'
import { WorkoutDetail } from './WorkoutDetail'

/** 하루에 여러 루틴을 했으면 색을 나란히 칠한다. */
const paint = (marks: RoutineId[]) => {
  const stops = marks.map((r, i) => `var(--routine-${r.toLowerCase()}) ${(i * 100) / marks.length}% ${((i + 1) * 100) / marks.length}%`)
  return marks.length === 1 ? `var(--routine-${marks[0].toLowerCase()})` : `linear-gradient(90deg, ${stops.join(', ')})`
}
const markName = (marks: RoutineId[]) => marks.join('')
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const TICKS = 24
/** 선택일은 한 적이 있을 때만 보여준다. */
const shownRoutines = (counts: Record<RoutineId, number>) => ROUTINE_IDS.filter((r) => r === 'A' || r === 'B' || counts[r])

/** Astryx 달력에는 날짜별 표시가 없어 날짜 버튼의 data-date로 칠한다. */
const markCss = (marks: ReturnType<typeof dayMarks>) =>
  Object.entries(marks)
    .filter(([date]) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .map(([date, mark]) => {
      const cell = `.workout-calendar button[data-date="${date}"]`
      return `${cell}{background:${paint(mark)};padding-bottom:10px}${cell},${cell} *{color:var(--ink)}${cell}::after{content:"${markName(mark)}"}`
    })
    .join('')

export function CalendarScreen({ workouts, today }: { workouts: Workout[]; today: string }) {
  const [period, setPeriod] = useState<Period>('month')
  const [focus, setFocus] = useState(today)
  const [opened, setOpened] = useState<string[] | null>(null)

  const marks = dayMarks(workouts)
  const { from, to } = periodRange(period, period === 'month' ? focus : today)
  const sum = summarize(workouts, from, to)
  const week = periodRange('week', today)
  const muscles = summarize(workouts, week.from, week.to).muscles
  const list = within(workouts, from, to).reverse()
  const openDay = (date: string) => {
    const ids = within(workouts, date, date).map((w) => w.id)
    if (ids.length) setOpened(ids)
  }
  const shown = opened && workouts.filter((w) => opened.includes(w.id) && w.deletedAt === null)
  const title = period === 'week' ? '이번 주' : period === 'year' ? `${from.slice(0, 4)}년` : from.slice(0, 7) === today.slice(0, 7) ? '이번 달' : `${Number(from.slice(5, 7))}월`

  return (
    <main className="app">
      <PageTitle>기록</PageTitle>
      <SegmentedControl label="기간" layout="fill" value={period} onChange={(v) => { setPeriod(v as Period); setFocus(today) }}>
        <SegmentedControlItem value="week" label="주" />
        <SegmentedControlItem value="month" label="월" />
        <SegmentedControlItem value="year" label="년" />
      </SegmentedControl>
      <div className="scroll with-nav">
        {period === 'month' && (
          <Card padding={0}>
            <style>{markCss(marks)}</style>
            <div className="workout-calendar">
              <Calendar mode="single" value={null} weekStartsOn="sun" hasOutsideDays={false} hasVariableRowCount
                focusDate={focus as ISODateString} onFocusDateChange={setFocus} onChange={openDay} />
            </div>
          </Card>
        )}
        {period === 'week' && (
          <Card padding={3}>
            <div className="grid week">
              {WEEKDAYS.map((name, n) => {
                const date = addDays(from, n)
                const mark = marks[date]
                return (
                  <button key={date} type="button" className="line" style={{ flexDirection: 'column', gap: 6 }} disabled={!mark}
                    aria-label={`${formatDay(date)}${mark ? ` 루틴 ${markName(mark)}` : ' 운동 없음'}`} onClick={() => openDay(date)}>
                    <span className="small dim">{name}</span>
                    <span>{Number(date.slice(8))}</span>
                    {mark ? <span className="badge" style={{ background: paint(mark) }}>{markName(mark)}</span> : <span className="dim" />}
                  </button>
                )
              })}
            </div>
          </Card>
        )}
        {period === 'year' && (
          <div className="grid year">
            {Array.from({ length: 12 }, (_, n) => {
              const month = periodRange('month', `${from.slice(0, 4)}-${String(n + 1).padStart(2, '0')}-01`)
              const s = summarize(workouts, month.from, month.to)
              return (
                <Card key={n} padding={3}>
                  <Text type="label" as="div" display="block">{n + 1}월</Text>
                  <Text type="supporting" color={s.total ? 'primary' : 'secondary'} as="div" display="block">{shownRoutines(s.counts).map((r) => `${r} ${s.counts[r]}`).join(', ')}</Text>
                </Card>
              )
            })}
          </div>
        )}
        <div className="legend">{shownRoutines(sum.counts).map((r) => <span key={r} className={r}>루틴 {r} {sum.counts[r]}회</span>)}</div>
        <div className="row">
          <Card padding={3} className="grow">
            <Text type="supporting" color="secondary" as="div" display="block">{title}</Text>
            <div className="big">{sum.total}<small>회</small></div>
          </Card>
          <Card padding={3} className="grow">
            <Text type="supporting" color="secondary" as="div" display="block">운동 시간</Text>
            <div className="big">{Math.floor(sum.minutes / 60)}<small>시간</small>{sum.minutes % 60}<small>분</small></div>
          </Card>
        </div>
        <Card padding={3}>
          <Text type="label" as="div" display="block">이번 주 부위별 세트 (직접 + 간접)</Text>
          {(Object.keys(MUSCLE_NAMES) as Muscle[]).map((m) => (
            <div key={m} className="muscle">
              <span>{MUSCLE_NAMES[m]}</span>
              <Ticks on={Math.min(TICKS, weighted(muscles[m]) * 2)} total={TICKS} label={`직접 ${muscles[m].direct}세트, 간접 ${muscles[m].indirect}세트`} />
              <span>{muscles[m].direct} + {muscles[m].indirect}</span>
            </div>
          ))}
        </Card>
        {list.length > 0 && (
          <Card padding={3}>
            <Text type="label" as="div" display="block">운동 기록</Text>
            {list.map((w) => (
              <button key={w.id} type="button" className="line" onClick={() => setOpened([w.id])}>
                <span className={`badge ${w.routine}`} aria-hidden>{w.routine}</span>
                <span className="grow">{formatDay(w.localDate)}, 루틴 {w.routine}, {Math.round(activeMinutes(w) ?? 0)}분</span>
                <ChevronRight size={16} className="dim" aria-hidden />
              </button>
            ))}
          </Card>
        )}
      </div>
      {shown && shown.length > 0 && <WorkoutDetail workouts={shown} onClose={() => setOpened(null)} />}
    </main>
  )
}
