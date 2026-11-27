import { useState } from 'react'
import { Label, Modal, Segmented } from '../ui'
import { NumCell } from './NumCell'
import { BARS, platesPerSide, warmupSets, type Gear, type LoadUnit } from '../../utils/plates'

// Competition colours by size, so a glance at the picture matches the plates on the gym floor
const PLATE_STYLE: Record<number, { bg: string; h: number }> = {
  25: { bg: '#D6453D', h: 56 }, 20: { bg: '#2F6FD6', h: 56 }, 15: { bg: '#E8B931', h: 50 }, 10: { bg: '#3E9B57', h: 44 },
  5: { bg: '#E9ECE6', h: 34 }, 2.5: { bg: '#3A3F3B', h: 28 }, 1.25: { bg: '#A7AEA8', h: 22 },
  45: { bg: '#2F6FD6', h: 56 }, 35: { bg: '#E8B931', h: 50 },
}

function fmt(n: number) { return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '') }

/** One side of the bar, drawn: the sleeve and its plates, heaviest nearest the middle. */
function BarSide({ plates, unit }: { plates: number[]; unit: LoadUnit }) {
  return (
    <div className="flex items-center" role="img" aria-label={plates.length ? `Each side: ${plates.map(fmt).join(' + ')} ${unit}` : 'No plates'}>
      <span className="h-2.5 w-6 rounded-l bg-fg-dim/60" />
      <span className="h-6 w-1.5 rounded-sm bg-fg-dim" />
      {plates.map((p, i) => {
        const st = PLATE_STYLE[p] ?? { bg: '#8A918B', h: 30 }
        return <span key={i} className="mx-px w-2.5 rounded-sm ring-1 ring-black/20" style={{ height: st.h, background: st.bg }} />
      })}
      <span className="h-2.5 w-8 rounded-r bg-fg-dim/60" />
    </div>
  )
}

function PlateText({ total, bar, unit }: { total: number; bar: number; unit: LoadUnit }) {
  const l = platesPerSide(total, bar, unit)
  if (!l.plates.length) return <span className="text-fg-dim">Just the bar</span>
  return (
    <span>
      <span className="text-fg">{l.plates.map(fmt).join(' + ')}</span> <span className="text-fg-dim">a side</span>
      {l.off > 0 && <span className="text-amber"> (makes {fmt(l.loaded)})</span>}
    </span>
  )
}

/** Warm-up sets and plate loading for one exercise, in the units the person lifts in. */
export function PlateCalculator({ open, onClose, name, gear, unit, start }: {
  open: boolean; onClose: () => void; name: string; gear: Gear; unit: LoadUnit; start: number | null
}) {
  const [work, setWork] = useState<number | null>(start)
  const [bar, setBar] = useState<number>(BARS[unit][0])
  const w = work ?? 0
  const sets = w > 0 ? warmupSets(w, unit, gear, bar) : []
  const working = gear === 'barbell' && w > 0 ? platesPerSide(w, bar, unit) : null
  return (
    <Modal open={open} onClose={onClose} title={`Warm-up for ${name}`}>
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Working weight ({unit})</Label>
            <div><NumCell decimal label={`Working weight in ${unit}`} value={work} placeholder={unit === 'kg' ? '60' : '135'} onValue={setWork} /></div>
          </div>
          {gear === 'barbell' && (
            <div>
              <Label>Bar</Label>
              <Segmented size="sm" options={BARS[unit].map(b => [b, `${b} ${unit}`] as const)} value={bar} onChange={setBar} />
            </div>
          )}
        </div>

        {w <= 0 ? <p className="text-sm text-fg-muted">Type the weight you'll use for your working sets.</p> : (
          <>
            <div>
              <p className="mb-2 text-[13px] font-medium text-fg-muted">Warm-up sets</p>
              {sets.length === 0
                ? <p className="text-sm text-fg-muted">This is light enough to start with your working sets. Do a few easy reps first if you like.</p>
                : <ol className="divide-y divide-line-soft rounded-xl border border-line">
                    {sets.map((s, i) => (
                      <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-4 py-3 text-sm">
                        <span><b className="tabular-nums">{fmt(s.weight)} {unit}</b> × {s.reps}<span className="ml-2 text-xs text-fg-dim">{s.note}</span></span>
                        {gear === 'barbell' && <span className="text-[13px]"><PlateText total={s.weight} bar={bar} unit={unit} /></span>}
                        {gear === 'dumbbell' && <span className="text-xs text-fg-dim">each hand</span>}
                      </li>
                    ))}
                  </ol>}
              <p className="mt-2 text-xs text-fg-dim">Rest about a minute between warm-ups. They should feel easy.</p>
            </div>

            {working && (
              <div className="rounded-xl border border-lime/30 bg-lime/[0.05] p-4">
                <p className="text-[13px] font-medium text-fg-muted">Working sets: {fmt(w)} {unit}</p>
                <p className="mt-1 text-[15px]"><PlateText total={w} bar={bar} unit={unit} /></p>
                <div className="mt-3 overflow-x-auto"><BarSide plates={working.plates} unit={unit} /></div>
                {working.off > 0 && <p className="mt-2 text-xs text-amber">Standard plates can't make exactly {fmt(w)} {unit}; the closest is {fmt(working.loaded)} {unit}.</p>}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
