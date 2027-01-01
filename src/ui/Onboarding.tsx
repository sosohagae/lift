'use client'

import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Heading } from '@astryxdesign/core/Heading'
import { NumberInput } from '@astryxdesign/core/NumberInput'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { addMeasures, updateSettings } from '@/data/actions'
import { LoginForm } from './Backup'
import { WEIGHT_RANGE } from './Body'
import { useCommit, useSave } from './useAppData'
import type { BackupState } from './useBackup'

export function Onboarding({ today, backup }: { today: string; backup: BackupState }) {
  const [loggingIn, setLoggingIn] = useState(false)
  const [kg, setKg] = useState<number | null>(70)
  const [wrong, setWrong] = useState(false)
  const { error, save } = useSave()
  const installed = window.matchMedia('(display-mode: standalone)').matches
  const valid = kg !== null && kg >= WEIGHT_RANGE[0] && kg <= WEIGHT_RANGE[1]

  const start = useCommit(() => {
    setWrong(!valid)
    return valid && save(async () => {
    // 거절돼도 앱은 쓸 수 있다.
    await navigator.storage?.persist?.().catch(() => false)
    // 방금 잰 값이 아닐 수 있어 참고용으로만 둔다.
    await addMeasures([{ kind: 'weight', kg: kg!, date: today, at: Date.now(), standard: false, device: '' }])
    await updateSettings((s) => { s.onboardedOn = today })
    })
  })

  if (backup.checking) return <main className="app" aria-busy />
  // 로그인했는데 기록을 아직 못 받았으면 빈 상태로 시작하지 않는다.
  if (backup.signedIn && !backup.restored) {
    return (
      <main className="app">
        <div className="scroll" style={{ justifyContent: 'center' }}>
          <Heading level={1}>{backup.state === 'failed' ? '기록을 불러오지 못했어요' : '기록을 불러오는 중이에요'}</Heading>
          {backup.state === 'failed' && (
            <>
              <Text color="secondary" as="p" display="block">서버 기록은 그대로 있어요. 인터넷을 확인하고 다시 시도해 주세요.</Text>
              <Button variant="primary" label="다시 시도" onClick={backup.run} />
              <Button variant="ghost" label="로그아웃" onClick={backup.signOut} />
            </>
          )}
        </div>
      </main>
    )
  }
  if (loggingIn && !backup.signedIn) {
    return (
      <main className="app">
        <div className="scroll" style={{ justifyContent: 'center' }}>
          <Heading level={1}>내 기록 불러오기</Heading>
          <Card padding={4}><LoginForm backup={backup} /></Card>
          <Button variant="ghost" label="뒤로" onClick={() => setLoggingIn(false)} />
        </div>
      </main>
    )
  }

  return (
    <main className="app">
      <div className="scroll" style={{ justifyContent: 'center' }}>
        <Heading level={1}>LIFT</Heading>
        <Card padding={4}>
          <NumberInput label="체중" units="kg" size="lg" value={kg} min={WEIGHT_RANGE[0]} max={WEIGHT_RANGE[1]} step={0.1} hasClear onChange={setKg} />
        </Card>
        {backup.signedIn && <Text color="secondary" as="p" display="block">서버에 저장된 기록이 없어요.</Text>}
        {!installed && (
          <Card padding={4}>
            <Text type="label" as="div" display="block">홈 화면에 추가해 주세요</Text>
            <Text color="secondary" type="supporting" as="div" display="block">
              공유 버튼에서 "홈 화면에 추가"를 눌러요. 기록이 따로 저장될 수 있으니 홈 화면 아이콘으로 연 뒤에 시작해 주세요.
            </Text>
          </Card>
        )}
        {wrong && <p className="error" role="alert">{WEIGHT_RANGE[0]}~{WEIGHT_RANGE[1]}kg 사이로 넣어 주세요</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <div className="cta foot">
        <Button className="main" label="저장하고 시작" onClick={start} />
        {backup.remote && !backup.signedIn && <Button variant="ghost" label="내 기록 불러오기" onClick={() => setLoggingIn(true)} />}
      </div>
    </main>
  )
}
