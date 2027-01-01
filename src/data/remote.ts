import { createClient, isAuthError, type SupabaseClient } from '@supabase/supabase-js'
import type { Remote, RemoteRow } from './sync'

const PAGE = 1000
const TIMEOUT_MS = 20_000
export type Backup = Remote & {
  signIn(email: string, password: string): Promise<'ok' | 'wrong' | 'failed'>
  signOut(): Promise<void>
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

/** 로그인이 정말 풀렸을 때만 참. 서버가 멈췄거나 인터넷이 끊긴 것과 구분한다. */
const isRejected = (e: unknown) => isAuthError(e) && [400, 401, 403].includes(e.status ?? 0)

/** 멈춘 프로젝트는 540을 주는데, 라이브러리가 이를 로그인 거절로 보고 로그아웃시킨다. 일시 장애(503)로 바꾼다. */
const patientFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(TIMEOUT_MS) })
  return response.status === 540 ? new Response(null, { status: 503 }) : response
}

let client: SupabaseClient | undefined

/** 주소와 키가 없으면 백업 없이 휴대폰 안에서만 동작한다. */
export function supabaseRemote(): Backup | null {
  if (!url || !key || typeof window === 'undefined') return null
  const db = (client ??= createClient(url, key, { auth: { detectSessionInUrl: false }, global: { fetch: patientFetch } }))
  return {
    async userId() {
      const { data, error } = await db.auth.getSession()
      if (error && !isRejected(error)) throw error
      return data.session?.user.id ?? null
    },
    async pullAll() {
      const rows: RemoteRow[] = []
      for (;;) {
        const { data, error } = await db.from('records').select('kind,id,rev,deleted_at,data')
          .order('kind').order('id').range(rows.length, rows.length + PAGE - 1)
        if (error) throw error
        // 서버의 한 번 한도가 PAGE보다 작을 수 있어 빈 쪽이 나올 때까지 읽는다.
        if (!data.length) return rows
        rows.push(...(data as RemoteRow[]))
      }
    },
    async push(rows, userId) {
      // 보내는 사이 계정이 바뀌면 서버가 거절하도록 주인을 적는다.
      const { data, error } = await db.from('records').upsert(rows.map((r) => ({ ...r, user_id: userId })), { onConflict: 'user_id,kind,id' }).select('kind,id,rev')
      if (error) throw error
      return data as Pick<RemoteRow, 'kind' | 'id' | 'rev'>[]
    },
    async signIn(email, password) {
      const { error } = await db.auth.signInWithPassword({ email, password })
      return !error ? 'ok' : isRejected(error) ? 'wrong' : 'failed'
    },
    async signOut() {
      await db.auth.signOut({ scope: 'local' })
    },
  }
}
