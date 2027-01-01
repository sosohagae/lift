import { formatClock } from '../format'
import { useNow } from '../useAppData'

export function RestBar({ endsAt, totalSec, onAdd, onSkip }: { endsAt: number; totalSec: number; onAdd: () => void; onSkip: () => void }) {
  const left = Math.min(totalSec, Math.max(0, Math.ceil((endsAt - useNow(250)) / 1000)))
  if (left === 0) return <button type="button" className="rest over" onClick={onSkip}>다음 세트 시작</button>
  return (
    <div className="rest">
      <div className="fill" style={{ width: `${Math.min(100, (left / totalSec) * 100)}%` }} />
      <span>쉬는 시간</span>
      <b role="timer" aria-label="남은 휴식">{formatClock(left)}</b>
      <span>
        <button type="button" onClick={onAdd}>+30초</button>
        <button type="button" onClick={onSkip}>건너뛰기</button>
      </span>
    </div>
  )
}
