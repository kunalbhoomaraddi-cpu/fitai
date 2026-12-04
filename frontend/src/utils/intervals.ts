/** Interval timer: turns a timer setup into a flat list of timed segments, and says what to announce. */

export type SegKind = 'prep' | 'work' | 'rest' | 'cooldown'
export interface Segment { kind: SegKind; label: string; secs: number; round: number; rounds: number; next?: string }

export type TimerKind = 'intervals' | 'flow'
export interface TimerSetup {
  id: string; name: string; kind: TimerKind
  /** intervals: work/rest repeated. flow: a list of poses or moves, each with its own time, no rest between. */
  prep: number; work: number; rest: number; rounds: number
  /** Move or pose names. Intervals cycle through them; flows use them in order with `times`. */
  moves: string[]; times?: number[]
  /** Optional: rest between sets of rounds (circuits). */
  sets?: number; setRest?: number
  cooldown?: number
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n || 0)))

export function clean(s: TimerSetup): TimerSetup {
  return {
    ...s,
    name: (s.name || 'My timer').slice(0, 40),
    prep: clamp(s.prep, 0, 60), work: clamp(s.work, 5, 600), rest: clamp(s.rest, 0, 300), rounds: clamp(s.rounds, 1, 50),
    sets: clamp(s.sets ?? 1, 1, 10), setRest: clamp(s.setRest ?? 60, 0, 300), cooldown: clamp(s.cooldown ?? 0, 0, 600),
    moves: s.moves.map(m => m.trim().slice(0, 40)).filter(Boolean).slice(0, 30),
    times: s.times?.map(t => clamp(t, 5, 600)),
  }
}

export function segments(raw: TimerSetup): Segment[] {
  const s = clean(raw)
  const out: Segment[] = []
  if (s.prep) out.push({ kind: 'prep', label: 'Get ready', secs: s.prep, round: 0, rounds: 0 })
  if (s.kind === 'flow') {
    const moves = s.moves.length ? s.moves : ['Move']
    moves.forEach((m, i) => out.push({ kind: 'work', label: m, secs: s.times?.[i] ?? s.work, round: i + 1, rounds: moves.length }))
  } else {
    const moves = s.moves.length ? s.moves : ['Work']
    const sets = s.sets ?? 1
    const total = s.rounds * sets
    let n = 0
    for (let set = 0; set < sets; set++) {
      for (let r = 0; r < s.rounds; r++) {
        n++
        out.push({ kind: 'work', label: moves[(n - 1) % moves.length], secs: s.work, round: n, rounds: total })
        const lastOfSet = r === s.rounds - 1, last = n === total
        if (last) break
        if (lastOfSet && s.setRest) out.push({ kind: 'rest', label: `Set ${set + 1} done. Long rest`, secs: s.setRest, round: n, rounds: total })
        else if (!lastOfSet && s.rest) out.push({ kind: 'rest', label: 'Rest', secs: s.rest, round: n, rounds: total })
      }
    }
  }
  if (s.cooldown) out.push({ kind: 'cooldown', label: 'Cool down', secs: s.cooldown, round: 0, rounds: 0 })
  // what comes next, for "Rest. Next: squats"
  for (let i = 0; i < out.length; i++) out[i].next = out.slice(i + 1).find(x => x.kind === 'work')?.label
  return out
}

export const totalSecs = (segs: Segment[]) => segs.reduce((t, s) => t + s.secs, 0)

/** The words spoken when a segment starts. */
export function announce(seg: Segment, setup: TimerSetup): string {
  if (seg.kind === 'prep') return `Get ready. ${seg.next ? `First: ${seg.next}.` : ''}`.trim()
  if (seg.kind === 'rest') return `${seg.label}.${seg.next ? ` Next: ${seg.next}.` : ''}`
  if (seg.kind === 'cooldown') return 'Cool down. Walk around and breathe slowly.'
  const last = seg.round === seg.rounds && seg.rounds > 1
  if (setup.kind === 'flow') return `${seg.label}.${last ? ' Last one.' : ''}`
  const name = seg.label === 'Work' ? 'Go' : seg.label
  return `${last ? 'Last round. ' : ''}${name}!`
}

/** Spoken part-way through a long segment, keyed by seconds left. */
export function midCue(seg: Segment, left: number): string | null {
  if (seg.kind === 'work' && seg.secs >= 30 && left === Math.floor(seg.secs / 2)) return 'Halfway'
  if (seg.kind === 'work' && seg.secs >= 45 && left === 10) return 'Ten seconds'
  return null
}

export const fmt = (secs: number) => { const s = Math.max(0, Math.ceil(secs)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

export const PRESETS: TimerSetup[] = [
  { id: 'tabata', name: 'Tabata', kind: 'intervals', prep: 10, work: 20, rest: 10, rounds: 8, moves: ['Squat jumps', 'Push-ups', 'Mountain climbers', 'High knees'] },
  { id: 'hiit', name: 'HIIT 40/20', kind: 'intervals', prep: 10, work: 40, rest: 20, rounds: 10, moves: ['Burpees', 'Squats', 'Push-ups', 'Lunges', 'Plank jacks'], cooldown: 60 },
  { id: 'emom', name: 'EMOM 12', kind: 'intervals', prep: 10, work: 60, rest: 0, rounds: 12, moves: ['10 kettlebell swings', '10 push-ups', '12 goblet squats'] },
  { id: 'circuit', name: 'Circuit 3 sets', kind: 'intervals', prep: 10, work: 45, rest: 15, rounds: 5, sets: 3, setRest: 90, moves: ['Squats', 'Push-ups', 'Reverse lunges', 'Plank', 'Jumping jacks'] },
  {
    id: 'yoga', name: 'Morning yoga flow', kind: 'flow', prep: 5, work: 45, rest: 0, rounds: 1,
    moves: ['Mountain pose', 'Forward fold', 'Cat-cow', 'Downward dog', 'Low lunge, right', 'Low lunge, left', 'Warrior two, right', 'Warrior two, left', 'Cobra', "Child's pose", 'Bridge', 'Lying twist, right', 'Lying twist, left', 'Rest on your back'],
    times: [30, 30, 45, 45, 40, 40, 40, 40, 30, 45, 40, 30, 30, 90],
  },
  {
    id: 'stretch', name: 'Cool-down stretch', kind: 'flow', prep: 5, work: 30, rest: 0, rounds: 1,
    moves: ['Quad stretch, right', 'Quad stretch, left', 'Hamstring stretch', 'Hip flexor, right', 'Hip flexor, left', 'Chest stretch', 'Shoulder stretch, right', 'Shoulder stretch, left', "Child's pose"],
  },
]
