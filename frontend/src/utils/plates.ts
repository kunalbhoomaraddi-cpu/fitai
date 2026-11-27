/** Plate maths and warm-up sets for a working weight. Everything is in the unit the person lifts in
 *  (kg or lb), because plates come in those units: 2 × 1.25 kg is not the same as 2 × 2.5 lb. */
export type LoadUnit = 'kg' | 'lb'
export type Gear = 'barbell' | 'dumbbell' | 'other'

export const PLATES: Record<LoadUnit, number[]> = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] }
export const BARS: Record<LoadUnit, number[]> = { kg: [20, 15, 10], lb: [45, 35, 15] }
/** The smallest jump each kind of kit allows (a pair of the smallest plates, or the next dumbbell). */
const STEP: Record<Gear, Record<LoadUnit, number>> = { barbell: { kg: 2.5, lb: 5 }, dumbbell: { kg: 2, lb: 5 }, other: { kg: 2.5, lb: 5 } }

const tidy = (x: number) => Math.round(x * 100) / 100

export function roundTo(x: number, step: number) {
  return tidy(Math.round(x / step) * step)
}

export interface Loading { plates: number[]; loaded: number; off: number }

/** Plates for each side of the bar, heaviest first. `off` is how far the bar ends up from the
 *  target when it can't be matched exactly (positive = lighter than asked). */
export function platesPerSide(total: number, bar: number, unit: LoadUnit, available: number[] = PLATES[unit]): Loading {
  if (!(total > bar)) return { plates: [], loaded: bar, off: tidy(total - bar) }
  let side = (total - bar) / 2
  const plates: number[] = []
  for (const p of available) {
    while (side >= p - 1e-9) { plates.push(p); side -= p }
  }
  const loaded = tidy(bar + 2 * plates.reduce((a, b) => a + b, 0))
  return { plates, loaded, off: tidy(total - loaded) }
}

export interface WarmupSet { weight: number; reps: number; note: string }

/** Ramp-up sets before the working weight: an empty bar, then about 50%, 70% and 85%, fewer for
 *  light loads. Nothing is suggested when the working weight is already as light as it gets. */
export function warmupSets(work: number, unit: LoadUnit, gear: Gear, bar = unit === 'kg' ? 20 : 45): WarmupSet[] {
  const step = STEP[gear][unit]
  const floor = gear === 'barbell' ? bar : step
  if (!(work > floor + step)) return []
  const ramp: [number, number][] = gear === 'barbell'
    ? (work >= bar * 2.5 ? [[0.5, 5], [0.7, 3], [0.85, 1]] : work >= bar * 1.6 ? [[0.55, 5], [0.8, 2]] : [[0.7, 3]])
    : (work >= floor + 4 * step ? [[0.5, 8], [0.75, 4]] : [[0.6, 6]])
  const out: WarmupSet[] = gear === 'barbell' ? [{ weight: bar, reps: 10, note: 'Empty bar' }] : []
  const gap = Math.max(2 * step, work * 0.1) // each warm-up should be a real step up from the last
  for (const [pct, reps] of ramp) {
    const w = Math.max(floor, roundTo(work * pct, step))
    const last = out.length ? out[out.length - 1].weight : -Infinity
    if (w < last + gap || w >= work - step / 2) continue
    out.push({ weight: w, reps, note: `About ${Math.round(pct * 100)}%` })
  }
  return out
}

export function gearOf(equipment: string[]): Gear {
  if (equipment.includes('barbell')) return 'barbell'
  if (equipment.includes('dumbbells') || equipment.includes('kettlebell')) return 'dumbbell'
  return 'other'
}
