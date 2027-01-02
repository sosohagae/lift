import { Button } from '@astryxdesign/core/Button'
import { Text } from '@astryxdesign/core/Text'
import { replaceItem, updateWorkout } from '@/data/actions'
import { EXERCISES, slotById, substitutesFor } from '@/rules/catalog'
import { workingSets } from '@/rules/progression'
import { planItem, settingFor } from '@/rules/session'
import type { Workout, WorkoutItem } from '@/rules/types'
import { Sheet } from './parts/Sheet'
import { type AppData, useSave } from './useAppData'

export function SubstituteSheet({ workout, item, data, onClose }: { workout: Workout; item: WorkoutItem; data: AppData; onClose: () => void }) {
  const { error, save } = useSave()
  const slot = slotById(item.slotId)
  const started = workingSets(item).length > 0
  const planned = workout.items.flatMap((i) => [i.exerciseId, i.slotId])
  const back = item.exerciseId === slot.exerciseId ? [] : [{ id: slot.exerciseId, secondary: false }]
  const options = started ? [] : [...back, ...substitutesFor(slot.exerciseId, planned)].slice(0, 3)
  const volume = item.plan.sets < item.plan.baseSets ? 'cut' : 'full'
  const run = async (job: () => Promise<unknown>) => { if (await save(job)) onClose() }

  return (
    <Sheet title="종목 바꾸기" onClose={onClose}>
      <Text color="secondary" as="p" display="block">
        {started ? '이미 기록한 세트는 그대로 두고 남은 세트만 건너뛰어요.' : '오늘만 바꿔요.'}
      </Text>
      <div className="stack">
        {options.map(({ id, secondary }) => (
          <Button key={id} variant="secondary" label={`${EXERCISES[id].name}${secondary ? ' (자극이 달라질 수 있어요)' : ''}`}
            onClick={() => run(() => replaceItem(workout.id, planItem({ ...data, slot, exerciseId: id, sore: workout.sore ?? null, volume }), settingFor(data.settings, id).equipment))} />
        ))}
        <Button variant="ghost" label={started ? '남은 세트 건너뛰기' : '오늘은 이 종목 건너뛰기'}
          onClick={() => run(() => updateWorkout(workout.id, (w) => { w.items.find((i) => i.slotId === item.slotId)!.stop = 'equipment' }))} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </Sheet>
  )
}
