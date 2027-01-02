'use client'

import { useEffect, useState } from 'react'
import { lastSetAt } from '@/rules/session'
import { Body } from './Body'
import { CalendarScreen } from './CalendarScreen'
import { Onboarding } from './Onboarding'
import { BottomNav, type Tab } from './parts/BottomNav'
import { RegisterSW } from './RegisterSW'
import { Today } from './Today'
import { useAppData } from './useAppData'
import { useBackup } from './useBackup'
import { useTextSize } from './useTextSize'
import { WorkoutScreen } from './WorkoutScreen'

const RESUME_MS = 3 * 60 * 60 * 1000

export function App() {
  useTextSize()
  const data = useAppData()
  const backup = useBackup(data)
  const [tab, setTab] = useState<Tab>('today')
  const [inWorkout, setInWorkout] = useState<boolean | null>(null)
  const { ready, active } = data

  // 운동 중에 앱이 꺼졌다 켜지면 하던 화면으로 바로 간다. 오래된 운동은 오늘 화면에서 고른다.
  useEffect(() => {
    if (ready) setInWorkout((v) => v ?? (!!active && Date.now() - (lastSetAt(active) ?? active.startedAt) < RESUME_MS))
  }, [ready, active])

  let screen = <main className="app" aria-busy />
  if (ready && inWorkout !== null) {
    if (!data.app.onboardedOn) screen = <Onboarding today={data.today} backup={backup} />
    else if (active && inWorkout) screen = <WorkoutScreen key={active.id} workout={active} data={data} onBack={() => setInWorkout(false)} />
    else screen = (
      <>
        {tab === 'today' && <Today data={data} stalled={backup.stalled} onOpenWorkout={() => setInWorkout(true)} />}
        {tab === 'calendar' && <CalendarScreen workouts={data.workouts} today={data.today} />}
        {tab === 'body' && <Body data={data} backup={backup} />}
        <BottomNav at={tab} onChange={setTab} />
      </>
    )
  }
  return <>{screen}<RegisterSW /></>
}
