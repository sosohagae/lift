'use client'

import { useEffect, useState } from 'react'
import { type Backup, supabaseRemote } from '@/data/remote'
import { isPending, isStalled, syncNow, type SyncState } from '@/data/sync'
import type { AppData } from './useAppData'

/** 바뀐 기록이 생기거나, 앱이 다시 보이거나, 인터넷이 돌아오면 보낸다. 화면은 기다리지 않는다. */
export function useBackup(data: AppData) {
  const [remote] = useState<Backup | null>(supabaseRemote)
  const [signedIn, setSignedIn] = useState<boolean>()
  const [state, setState] = useState<SyncState | 'busy'>('busy')

  const pending = [...data.workouts, ...data.measures, data.app].filter(isPending)
  const change = pending.reduce((n, r) => n + r.rev, 0)
  const run = async () => {
    if (!remote) return
    setState('busy')
    // 오류는 로그인은 돼 있는데 서버에 닿지 못한 경우다.
    setSignedIn(await remote.userId().then((id) => id !== null, () => true))
    const result = await syncNow(remote)
    if (result === 'signedOut') setSignedIn(false)
    setState(result)
  }

  useEffect(() => { if (data.ready) void run() }, [data.ready, change])
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') void run() }
    addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      removeEventListener('online', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [])

  const owner = data.meta.restoredFor as string | undefined
  return {
    remote, state, run, pending: pending.length,
    /** 아직 모르면, 전에 백업을 켠 휴대폰은 로그인한 것으로 본다. */
    signedIn: signedIn ?? owner !== undefined,
    checking: remote !== null && signedIn === undefined,
    restored: owner !== undefined,
    /** 한 번이라도 백업을 켠 휴대폰에서만 알린다. 로그인이 풀린 경우도 포함한다. */
    stalled: owner !== undefined && isStalled(pending, Date.now()),
    lastBackupAt: (data.meta.lastBackupAt as number | null | undefined) ?? null,
    signIn: async (email: string, password: string) => {
      const result = await remote!.signIn(email, password)
      if (result === 'ok') {
        setSignedIn(true)
        void run()
      }
      return result
    },
    signOut: async () => {
      await remote!.signOut()
      setSignedIn(false)
      setState('signedOut')
    },
  }
}
export type BackupState = ReturnType<typeof useBackup>
