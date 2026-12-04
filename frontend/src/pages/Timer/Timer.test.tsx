import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Timer from './Timer'
import { announce, midCue, PRESETS, segments, totalSecs, type TimerSetup } from '../../utils/intervals'

const speak = vi.fn()
const beep = vi.fn()
const logTimer = vi.fn()
vi.mock('../../utils/cues', () => ({
  speak: (t: string) => speak(t), beep: (l?: boolean) => beep(l), buzz: vi.fn(), unlockCues: vi.fn(), stopSpeaking: vi.fn(), canSpeak: () => true,
}))
vi.mock('../../context/ToastContext', () => ({ useToast: () => vi.fn() }))
vi.mock('../../services/fitai', () => ({ workoutApi: { logTimer: (...a: unknown[]) => logTimer(...a) } }))

const tabata = PRESETS.find(p => p.id === 'tabata')!

describe('interval engine', () => {
  it('builds prep, work and rest with no rest after the last round', () => {
    const s = segments(tabata)
    expect(s[0]).toMatchObject({ kind: 'prep', secs: 10, next: 'Squat jumps' })
    expect(s.filter(x => x.kind === 'work')).toHaveLength(8)
    expect(s.filter(x => x.kind === 'rest')).toHaveLength(7)
    expect(s.at(-1)).toMatchObject({ kind: 'work', round: 8, rounds: 8, label: 'High knees' })
    expect(totalSecs(s)).toBe(10 + 8 * 20 + 7 * 10)
  })
  it('adds a long rest between sets and a cool-down', () => {
    const t: TimerSetup = { id: 'x', name: 'C', kind: 'intervals', prep: 0, work: 30, rest: 10, rounds: 3, sets: 2, setRest: 60, moves: ['A', 'B', 'C'], cooldown: 60 }
    const s = segments(t)
    expect(s.map(x => x.kind).join(' ')).toBe('work rest work rest work rest work rest work rest work cooldown')
    expect(s[5]).toMatchObject({ secs: 60, label: 'Set 1 done. Long rest', next: 'A' })
    expect(s[10]).toMatchObject({ round: 6, rounds: 6 })
  })
  it('runs a flow pose by pose with its own times', () => {
    const yoga = PRESETS.find(p => p.id === 'yoga')!
    const s = segments(yoga).filter(x => x.kind === 'work')
    expect(s[0]).toMatchObject({ label: 'Mountain pose', secs: 30 })
    expect(s.at(-1)).toMatchObject({ label: 'Rest on your back', secs: 90 })
  })
  it('clamps silly values', () => {
    const s = segments({ ...tabata, work: 1, rounds: 999, prep: -5 })
    expect(s[0]).toMatchObject({ kind: 'work', secs: 5 })
    expect(s.filter(x => x.kind === 'work')).toHaveLength(50)
  })
  it('says the right things', () => {
    const s = segments(tabata)
    expect(announce(s[0], tabata)).toBe('Get ready. First: Squat jumps.')
    expect(announce(s[2], tabata)).toBe('Rest. Next: Push-ups.')
    expect(announce(s.at(-1)!, tabata)).toBe('Last round. High knees!')
    expect(midCue({ kind: 'work', label: 'x', secs: 40, round: 1, rounds: 2 }, 20)).toBe('Halfway')
    expect(midCue({ kind: 'work', label: 'x', secs: 20, round: 1, rounds: 2 }, 10)).toBeNull()
  })
})

describe('timer page', () => {
  beforeEach(() => { vi.useFakeTimers(); speak.mockReset(); beep.mockReset(); logTimer.mockReset(); localStorage.clear() })
  afterEach(() => vi.useRealTimers())
  const tick = (ms: number) => { for (let t = 0; t < ms; t += 200) act(() => { vi.advanceTimersByTime(Math.min(200, ms - t)) }) }

  it('counts down, speaks each phase, beeps the last 3 seconds, and saves the workout', async () => {
    logTimer.mockResolvedValue({})
    render(<Timer />)
    fireEvent.click(screen.getByRole('button', { name: 'Start Tabata' }))
    expect(speak).toHaveBeenLastCalledWith('Get ready. First: Squat jumps.')
    expect(screen.getByText('Get ready')).toBeInTheDocument()
    tick(7300)
    expect(beep).toHaveBeenCalled()
    tick(3000)
    expect(speak).toHaveBeenLastCalledWith('Squat jumps!')
    expect(screen.getByText('Round 1 of 8')).toBeInTheDocument()
    // pause holds the clock
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    tick(60000)
    expect(screen.getByText('Paused')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }))
    tick(20500)
    expect(speak).toHaveBeenLastCalledWith('Rest. Next: Push-ups.')
    tick(220000)  // the rest of the timer, including a phone sleeping through segments
    expect(screen.getByRole('heading', { name: 'Done' })).toBeInTheDocument()
    expect(speak).toHaveBeenLastCalledWith('Done! Great work.')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save to my workouts' })) })
    expect(logTimer).toHaveBeenCalledWith(expect.objectContaining({ name: 'Tabata', kind: 'intervals', rounds: 8 }))
    expect(logTimer.mock.calls[0][0].seconds).toBeGreaterThanOrEqual(230)
  })

  it('catches up when the phone sleeps through several intervals', () => {
    render(<Timer />)
    fireEvent.click(screen.getByRole('button', { name: 'Start Tabata' }))
    act(() => { vi.advanceTimersByTime(60000) })  // one long jump, like a locked phone
    tick(600)
    // 60 s in: prep 10 + work 20 + rest 10 + work 20, so the second rest has just started
    expect(screen.getByRole('timer').getAttribute('aria-label')).toBe('Rest, 10 seconds left')
    expect(speak).toHaveBeenLastCalledWith('Rest. Next: Mountain climbers.')
  })

  it('makes, keeps and deletes your own timer', () => {
    render(<Timer />)
    fireEvent.click(screen.getByRole('button', { name: 'New timer' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Finisher' } })
    fireEvent.change(screen.getByLabelText('Work'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Rounds'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save timer' }))
    expect(screen.getByText('Finisher')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('fitai.timers')!)[0]).toMatchObject({ name: 'Finisher', work: 30, rounds: 4 })
    fireEvent.click(screen.getByRole('button', { name: 'Delete Finisher' }))
    expect(screen.queryByText('Finisher')).not.toBeInTheDocument()
  })
})
