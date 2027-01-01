/** 무료 Supabase 프로젝트는 7일 동안 조용하면 멈춘다. 매일 빈 표를 몇 번 읽어 깨워 둔다. */
const READS = 5

export async function GET(request: Request): Promise<Response> {
  const { CRON_SECRET, NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } = process.env
  if (!CRON_SECRET || request.headers.get('authorization') !== `Bearer ${CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 })
  }
  try {
    for (let i = 0; i < READS; i++) {
      const response = await fetch(`${url}/rest/v1/heartbeat?select=id&limit=1`, { headers: { apikey: key! }, cache: 'no-store' })
      if (!response.ok) throw new Error(`heartbeat ${response.status}`)
    }
    return Response.json({ ok: true })
  } catch (e) {
    console.error('keepalive', e)
    return Response.json({ ok: false }, { status: 502 })
  }
}
