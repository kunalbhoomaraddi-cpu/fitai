import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BuddyChallenges, Leaderboard } from './BuddyChallenges'
import { Patterns } from './progress/Patterns'
import type { BuddyChallenge } from '../types'

const toast = vi.fn()
const createChallenge = vi.fn()
const joinChallenge = vi.fn()
let patterns: unknown = null
vi.mock('../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../services/fitai', () => ({
  buddyApi: { createChallenge: (...a: unknown[]) => createChallenge(...a), joinChallenge: (...a: unknown[]) => joinChallenge(...a), leaveChallenge: vi.fn() },
  progressApi: { patterns: () => Promise.resolve(patterns) },
}))
beforeEach(() => { toast.mockReset(); createChallenge.mockReset(); joinChallenge.mockReset() })

const ch = (p: Partial<BuddyChallenge> = {}): BuddyChallenge => ({
  id: 3, title: 'Most sets', metric: 'sets', unit: 'sets', start_on: '2026-11-30', end_on: '2026-12-06', status: 'active', days_left: 4, starts_in: 0,
  creator: 'Ravi', is_creator: false, joined: false, leaders: ['Ravi'], winners: [],
  members: [{ id: 2, name: 'Ravi', you: false, value: 42, hidden: false, rank: 1 }, { id: 3, name: 'Meera', you: false, value: null, hidden: true }], ...p,
})

describe('buddy challenges', () => {
  it('shows standings, hides numbers for people not sharing, and lets you join', async () => {
    joinChallenge.mockResolvedValue(ch({ joined: true }))
    const onChanged = vi.fn()
    render(<BuddyChallenges challenges={[ch()]} demo={false} canCreate onChanged={onChanged} />)
    expect(screen.getByText('42 sets')).toBeInTheDocument()
    expect(screen.getByText('Not sharing')).toBeInTheDocument()
    expect(screen.getByText(/4 days left/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Join challenge' }))
    expect(joinChallenge).toHaveBeenCalledWith(3)
    expect(onChanged).toHaveBeenCalled()
  })
  it('starts a new challenge with the chosen options', async () => {
    createChallenge.mockResolvedValue(ch({ title: 'Diwali dash' }))
    render(<BuddyChallenges challenges={[]} demo={false} canCreate onChanged={() => undefined} />)
    await userEvent.click(screen.getByRole('button', { name: 'New challenge' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Minutes' }))
    await userEvent.click(screen.getByRole('radio', { name: '2 weeks' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Next Monday' }))
    await userEvent.type(screen.getByLabelText(/Name/), 'Diwali dash')
    await userEvent.click(screen.getByRole('button', { name: 'Start challenge' }))
    expect(createChallenge).toHaveBeenCalledWith({ metric: 'minutes', weeks: 2, start: 'monday', title: 'Diwali dash' })
  })
  it('names the winner of a finished challenge', () => {
    render(<BuddyChallenges challenges={[ch({ status: 'finished', winners: ['You'], joined: true, members: [{ id: 1, name: 'You', you: true, value: 5, hidden: false, rank: 1 }] })]} demo={false} canCreate onChanged={() => undefined} />)
    expect(screen.getByText('You won!')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Leave' })).not.toBeInTheDocument()
  })
  it('leaderboard lists you and buddies by workouts', () => {
    render(<Leaderboard rows={[{ id: 2, name: 'Ravi', you: false, workouts: 3, sets: 40, rank: 1 }, { id: 1, name: 'You', you: true, workouts: 1, sets: 12, rank: 2 }]} />)
    expect(screen.getByText(/3/, { selector: 'b' })).toBeInTheDocument()
    expect(screen.getByLabelText('leading')).toBeInTheDocument()
  })
})

describe('patterns', () => {
  it('shows each pattern with its comparison and tip', async () => {
    patterns = { weeks: 8, start: '', end: '', logged_days: 30, workouts: 12, needs: [], note: 'Patterns show what happened together in your logs, not what caused what.',
      patterns: [{ key: 'weekends', title: 'Weekends', text: 'You eat about 600 kcal more a day at weekends.', tone: 'watch', unit: 'kcal', focus: 1, tip: 'Plan one weekend treat.', compare: [{ label: 'Weekdays', value: 1900 }, { label: 'Weekends', value: 2500 }] }] }
    render(<Patterns />)
    expect(await screen.findByRole('heading', { name: 'Weekends' })).toBeInTheDocument()
    expect(screen.getByText('Worth a look')).toBeInTheDocument()
    expect(screen.getByText('2,500 kcal')).toBeInTheDocument()
    expect(screen.getByText('Plan one weekend treat.')).toBeInTheDocument()
    expect(screen.getByText(/not what caused what/)).toBeInTheDocument()
  })
  it('says what is still needed when there is nothing to show', async () => {
    patterns = { weeks: 8, start: '', end: '', logged_days: 2, workouts: 0, needs: ['a workout plan with training days'], note: '', patterns: [] }
    render(<Patterns />)
    expect(await screen.findByText('No patterns yet')).toBeInTheDocument()
    expect(screen.getByText(/a workout plan with training days/)).toBeInTheDocument()
  })
})
