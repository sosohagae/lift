import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { deleteSet, deleteWorkout, restoreSet, saveSet } from '@/data/actions'
import { EXERCISES } from '@/rules/catalog'
import { effortLabel, effortOf } from '@/rules/effort'
import { workingSets } from '@/rules/progression'
import { activeMinutes, grossKcal } from '@/rules/session'
import type { SetRecord, Workout } from '@/rules/types'
import { formatDayFull, formatWeight } from './format'
import { NumberDial } from './parts/NumberDial'
import { Sheet } from './parts/Sheet'
import { UndoNotice } from './parts/UndoNotice'
import { useSave } from './useAppData'

export function WorkoutDetail({ workouts, onClose }: { workouts: Workout[]; onClose: () => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Workout | null>(null)
  const [removed, setRemoved] = useState<{ workoutId: string; slotId: string; set: SetRecord; at: number; name: string } | null>(null)
  const { error, save } = useSave()

  const removeSet = async (w: Workout, slotId: string, set: SetRecord, name: string) => {
    const left = w.items.flatMap(workingSets).filter((s) => s.id !== set.id)
    // 본세트가 하나도 남지 않으면 운동을 지울지 묻는다.
    if (!left.length) setDeleting(w)
    else {
      const at = w.items.find((i) => i.slotId === slotId)!.sets.findIndex((s) => s.id === set.id)
      if (!await save(() => deleteSet(w.id, slotId, set.id))) return
      setEditing(null)
      setRemoved({ workoutId: w.id, slotId, set, at, name })
    }
  }

  return (
    <>
      <Sheet title={formatDayFull(workouts[0].localDate)} onClose={onClose}>
        {workouts.map((w) => {
          const minutes = activeMinutes(w)
          const kcal = grossKcal(w.bodyWeightKg, minutes)
          const effort = effortOf(w)
          return (
            <div key={w.id} className="stack">
              <div className="row">
                <span className={`badge ${w.routine}`} aria-hidden>{w.routine}</span>
                <span>루틴 {w.routine}, {Math.round(minutes ?? 0)}분{kcal ? `, ${kcal}kcal 소모` : ''}{effort ? `, 강도 ${effort} ${effortLabel(effort)}` : ''}</span>
              </div>
              {w.items.filter((i) => i.sets.length || (removed?.workoutId === w.id && removed.slotId === i.slotId)).map((i) => {
                const { name, load } = EXERCISES[i.exerciseId]
                let working = 0
                return (
                  <div key={i.slotId}>
                    <Text type="label" as="div" display="block">{name}</Text>
                    {i.sets.map((s) => {
                      const no = s.warmup ? '준비' : `${++working}세트`
                      const put = (edit: Partial<SetRecord>) => void save(() => saveSet(w.id, i.slotId, { ...s, ...edit }))
                      return (
                        <div key={s.id}>
                          <button type="button" className="line" aria-expanded={editing === s.id} aria-label={`${name} ${no} 고치기`}
                            onClick={() => setEditing(editing === s.id ? null : s.id)}>
                            <span className="dim" style={{ minWidth: '2.75rem' }}>{no}</span>
                            <span className="grow">{formatWeight(s.weight, load)} × {s.reps}회</span>
                            {s.rir !== null && <span className="small dim">여유 {s.rir === 4 ? '4+' : s.rir}회</span>}
                          </button>
                          {editing === s.id && (
                            <div className="stack">
                              {s.weight && <NumberDial label={load === 'assist' ? '추 번호' : '무게'} value={s.weight.value} min={load === 'assist' ? 0 : 0.5}
                                step={EXERCISES[i.exerciseId].defaultStep?.value ?? (load === 'assist' ? 5 : 2.5)} onChange={(value) => put({ weight: { ...s.weight!, value } })} />}
                              <NumberDial label="횟수" value={s.reps} min={0} step={1} onChange={(reps) => put({ reps })} />
                              <Button variant="ghost" label="이 세트 지우기" onClick={() => removeSet(w, i.slotId, s, `${name} ${no}`)} />
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {removed?.workoutId === w.id && removed.slotId === i.slotId && (
                      <UndoNotice text={`${removed.name}를 지웠어요`} onUndo={async () => {
                        if (await save(() => restoreSet(w.id, i.slotId, removed.set, removed.at))) setRemoved(null)
                      }} />
                    )}
                  </div>
                )
              })}
              <Button variant="destructive" label="운동 기록 지우기" onClick={() => setDeleting(w)} />
            </div>
          )
        })}
        {error && <p className="error" role="alert">{error}</p>}
      </Sheet>
      {deleting && (
        <AlertDialog isOpen onOpenChange={(open) => { if (!open) setDeleting(null) }} title="이 운동 기록을 지울까요?"
          description="다음 루틴과 무게 추천도 다시 계산돼요." cancelLabel="취소" actionLabel="지우기" actionVariant="destructive"
          onAction={async () => {
            if (await save(() => deleteWorkout(deleting.id))) {
              setDeleting(null)
              onClose()
            }
          }} />
      )}
    </>
  )
}
