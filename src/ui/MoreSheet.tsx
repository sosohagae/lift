import { Button } from '@astryxdesign/core/Button'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { updateWorkout } from '@/data/actions'
import type { StopReason, Workout, WorkoutItem } from '@/rules/types'
import { Sheet } from './parts/Sheet'
import { useSave } from './useAppData'

const REASONS: [StopReason, string][] = [['schedule', '시간이 없어요'], ['equipment', '기구를 쓸 수 없어요'], ['pain', '아파요'], ['form', '자세가 무너져요'], ['condition', '컨디션이 안 좋아요']]

export function MoreSheet({ workout, item, onClose, onFinish }: { workout: Workout; item: WorkoutItem | null; onClose: () => void; onFinish: () => void }) {
  const [stopping, setStopping] = useState(false)
  const { error, save } = useSave()
  const edit = async (change: (w: Workout, i: WorkoutItem) => void) => {
    const ok = await save(() => updateWorkout(workout.id, (w) => change(w, w.items.find((i) => i.slotId === item?.slotId)!)))
    if (ok) onClose()
  }
  const warmed = item ? item.sets.filter((s) => s.warmup).length : 0

  return (
    <Sheet title={stopping ? '이 종목 그만하기' : '더보기'} onClose={onClose}>
      {stopping
        ? (
          <div className="stack">
            {REASONS.map(([reason, label]) => <Button key={reason} variant="secondary" label={label} onClick={() => edit((_, i) => { i.stop = reason })} />)}
          </div>
        )
        : (
          <div className="stack">
            <Button variant="secondary" label="일시정지" onClick={() => edit((w) => { w.pauses.push({ from: Date.now(), to: null }) })} />
            {item && (
              <>
                <Button variant="secondary" label="본세트 추가" onClick={() => edit((_, i) => { i.extraSets += 1 })} />
                <Button variant="secondary" label="준비 세트 추가" onClick={() => edit((_, i) => { i.warmups = Math.max(i.warmups, warmed) + 1 })} />
                {item.warmups > warmed && <Button variant="secondary" label="준비 세트 건너뛰기" onClick={() => edit((_, i) => { i.warmups = warmed })} />}
                <Button variant="secondary" label="이 종목 그만하기" onClick={() => setStopping(true)} />
              </>
            )}
            <Button variant="primary" label="운동 끝내기" onClick={onFinish} />
          </div>
        )}
      {error && <p className="error" role="alert">{error}</p>}
    </Sheet>
  )
}
