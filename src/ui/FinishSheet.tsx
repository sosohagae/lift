import { Button } from '@astryxdesign/core/Button'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { finishWorkout } from '@/data/actions'
import { workingSets } from '@/rules/progression'
import type { Effort, Workout } from '@/rules/types'
import { EffortPicker } from './parts/EffortPicker'
import { Sheet } from './parts/Sheet'
import { useSave } from './useAppData'

export function FinishSheet({ workout, onClose, onDone }: { workout: Workout; onClose: () => void; onDone: () => void }) {
  const [effort, setEffort] = useState<Effort | null>(null)
  const { error, save } = useSave()
  const empty = !workout.items.some((i) => workingSets(i).length)
  const finish = async () => {
    if (await save(() => finishWorkout(workout.id, effort))) onDone()
  }
  return (
    <Sheet title="운동 끝내기" onClose={onClose}>
      {empty
        ? <Text as="p" display="block">본세트가 없어서 기록으로 남지 않아요.</Text>
        : (
          <>
            <EffortPicker value={effort} onChange={setEffort} />
          </>
        )}
      {error && <p className="error" role="alert">{error}</p>}
      <Button variant="primary" label="끝내기" onClick={finish} />
    </Sheet>
  )
}
