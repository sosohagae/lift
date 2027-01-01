import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import type { BackupState } from './useBackup'

export const STALLED_HELP =
  '3일 넘게 백업하지 못했어요. 기록은 휴대폰에 그대로 있어요. Supabase 대시보드에서 프로젝트의 Resume을 누른 뒤 앱을 다시 열어 주세요. 몸상태 화면의 백업에서 로그인이 풀렸는지도 확인해 주세요.'
const LOGIN_ERROR = {
  wrong: '이메일이나 비밀번호가 맞지 않아요',
  failed: '서버에 연결하지 못했어요. 인터넷을 확인하고, 계속 안 되면 Supabase 프로젝트가 멈췄는지 봐 주세요',
}
const time = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function LoginForm({ backup }: { backup: BackupState }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async () => {
    setBusy(true)
    const result = await backup.signIn(email.trim(), password)
    setBusy(false)
    setError(result === 'ok' ? null : LOGIN_ERROR[result])
  }
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <TextInput label="이메일" type="email" size="lg" autoComplete="username" autoCapitalize="none" value={email} onChange={setEmail} />
      <TextInput label="비밀번호" type="password" size="lg" autoComplete="current-password" value={password} onChange={setPassword} />
      {error && <p className="error" role="alert">{error}</p>}
      <Button type="submit" variant="primary" label="로그인" isLoading={busy} isDisabled={!email || !password} />
    </form>
  )
}

export function BackupCard({ backup, working }: { backup: BackupState; working: boolean }) {
  const { state, pending, lastBackupAt, signedIn } = backup
  return (
    <Card padding={4}>
      <section className="stack" aria-label="백업">
        <div className="between">
          <Text type="label">백업</Text>
          <span className={`chip${pending ? ' warn' : ''}`}>{pending ? `대기 ${pending}개` : lastBackupAt ? '모두 백업됨' : '백업 전'}</span>
        </div>
        {lastBackupAt && <Text type="supporting" color="secondary" as="div" display="block">마지막 백업 {time.format(lastBackupAt)}</Text>}
        {signedIn
          ? (
            <>
              {state === 'failed' && <Banner status="warning" title="지금은 백업하지 못했어요" description="기록은 휴대폰에 있고, 연결되면 다시 보내요." />}
              {state === 'otherUser' && <Banner status="error" title="다른 계정의 기록이 있는 휴대폰이에요" description="원래 계정으로 다시 로그인해 주세요. 기록은 보내지 않았어요." />}
              <div className="row">
                <Button variant="primary" label="지금 백업" isLoading={state === 'busy'} onClick={backup.run} />
                <Button variant="ghost" label="로그아웃" onClick={backup.signOut} />
              </div>
            </>
          )
          : (
            <>
              <Text type="supporting" color="secondary" as="div" display="block">
                {backup.restored ? '다시 로그인해 주세요. 기록은 휴대폰에 그대로 있어요.' : '로그인하면 기록이 자동으로 서버에 백업돼요.'}
              </Text>
              <LoginForm backup={backup} />
            </>
          )}
      </section>
    </Card>
  )
}
