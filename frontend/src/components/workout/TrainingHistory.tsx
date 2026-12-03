import { BarChart3 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { WeeklyBarChart } from '../charts/LazyCharts'
import { Card, CardHeader, Segmented, Skeleton } from '../ui'
import { useAuth } from '../../context/AuthContext'
import { workoutApi } from '../../services/fitai'
import type { TrainingWeek } from '../../types'
import { liftShow, weightUnit } from '../../utils/format'

type Metric = 'workouts' | 'sets' | 'volume'
const RANGES = [[13, '3M'], [26, '6M'], [52, '1Y'], [104, '2Y']] as const

/** Week by week over months: workouts, sets, or total weight moved. */
export function TrainingHistory() {
  const { units } = useAuth()
  const [weeks, setWeeks] = useState<(typeof RANGES)[number][0]>(26)
  const [metric, setMetric] = useState<Metric>('workouts')
  const [data, setData] = useState<TrainingWeek[] | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => { setData(null); workoutApi.weekly(weeks).then(setData).catch(() => setError(true)) }, [weeks])
  if (error) return null
  const rows = (data ?? []).map(w => ({ ...w, volume: Math.round(liftShow(w.volume_kg, units)) }))
  const total = rows.reduce((t, w) => t + w[metric], 0)
  const active = rows.filter(w => w.workouts > 0).length
  const fmt = (v: number) => Math.round(v).toLocaleString()
  const unit = metric === 'volume' ? weightUnit(units) : ''
  const label = metric === 'workouts' ? 'workouts' : metric === 'sets' ? 'sets' : `${weightUnit(units)} moved`
  return (
    <Card>
      <CardHeader title="Training over time" subtitle={data ? `${fmt(total)} ${label} in ${weeks} weeks; trained in ${active} of them` : 'Loading'} icon={<BarChart3 className="h-4 w-4" />}
        action={<Segmented size="sm" options={RANGES} value={weeks} onChange={setWeeks} />} />
      <div className="px-5 pt-4"><Segmented size="sm" options={[['workouts', 'Workouts'], ['sets', 'Sets'], ['volume', 'Weight moved']] as const} value={metric} onChange={setMetric} /></div>
      <div className="px-2 pb-3 pt-3">
        {!data ? <Skeleton className="mx-3 h-[220px]" /> : <WeeklyBarChart data={rows} dataKey={metric} name={metric === 'volume' ? 'Weight moved' : metric === 'sets' ? 'Sets' : 'Workouts'} unit={unit} />}
      </div>
      <p className="px-5 pb-4 text-[11.5px] text-fg-dim">
        {metric === 'volume' ? 'Weight moved is weight × reps over every logged set. Bodyweight moves add reps but no weight.' : metric === 'sets' ? 'Every set you ticked off.' : 'Finished workouts each week, Monday to Sunday.'}
        {data && active > 0 && ` Average in weeks you trained: ${fmt(total / active)} ${label}.`}
      </p>
    </Card>
  )
}
