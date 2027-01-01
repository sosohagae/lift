'use client'

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { emptySettings, localDate } from '@/data/actions'
import { db } from '@/data/db'

/** 현재 시각. 화면이 다시 보이면 바로 맞춘다. */
export function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = setInterval(tick, everyMs)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [everyMs])
  return now
}

export function useAppData() {
  const today = localDate(useNow(30_000))
  const stored = useLiveQuery(async () => {
    const [workouts, measures, app, meta] = await Promise.all([
      db.workouts.toArray(), db.measures.toArray(), db.settings.get('app'), db.meta.toArray(),
    ])
    return { workouts, measures, app, meta }
  })
  const app = stored?.app ?? emptySettings()
  const workouts = stored?.workouts ?? []
  return {
    ready: stored !== undefined,
    app,
    meta: Object.fromEntries((stored?.meta ?? []).map((m) => [m.key, m.value])) as Record<string, unknown>,
    active: workouts.find((w) => w.endedAt === null && w.deletedAt === null),
    workouts,
    measures: stored?.measures ?? [],
    settings: app.exercises,
    setChanges: app.setChanges,
    painFrom: app.painBreakFrom,
    today,
  }
}
export type AppData = ReturnType<typeof useAppData>

/** 저장이 실패하면 입력은 그대로 두고 문구만 보여준다. */
export function useSave() {
  const [error, setError] = useState<string | null>(null)
  const save = async (job: () => Promise<unknown>): Promise<boolean> => {
    try {
      await job()
      setError(null)
      return true
    } catch (e) {
      console.error(e)
      setError('저장하지 못했어요. 다시 눌러 주세요')
      return false
    }
  }
  return { error, save }
}

/** 숫자 입력칸은 포커스를 잃어야 값을 넘긴다. 저장을 누르면 먼저 확정하고 새 값으로 실행한다. */
export function useCommit(action: () => unknown) {
  const latest = useRef(action)
  useLayoutEffect(() => { latest.current = action })
  return () => {
    flushSync(() => { if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur() })
    void latest.current()
  }
}
