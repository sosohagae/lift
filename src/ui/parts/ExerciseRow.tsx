import { ClickableCard } from '@astryxdesign/core/ClickableCard'
import { Text } from '@astryxdesign/core/Text'
import { Check, ChevronRight } from 'lucide-react'

export function ExerciseRow({ index, title, detail, done, change, check, onClick }: {
  index: number; title: string; detail: string; done: boolean
  change: string | null; check: boolean; onClick: () => void
}) {
  return (
    <ClickableCard label={title} padding={2} onClick={onClick}>
      <div className="row" style={{ gap: 12 }}>
        <div className={`thumb${done ? ' done' : ''}`}>{done ? <Check size={18} aria-label="완료" /> : index}</div>
        <div className="grow">
          <Text type="label" as="div" display="block">{title}</Text>
          <Text type="supporting" color="secondary" as="div" display="block">{detail}</Text>
        </div>
        {change && <span className="chip">{change}</span>}
        {check && <span className="chip warn">확인 필요</span>}
        <ChevronRight size={16} className="dim" aria-hidden />
      </div>
    </ClickableCard>
  )
}
