import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProgramCard } from './ProgramCard'
import { targetText } from '../../utils/workout'
import type { Program, WorkoutPlan } from '../../types'

const toast = vi.fn()
const startBlock = vi.fn()
const stopBlock = vi.fn()
vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../services/fitai', () => ({
  workoutApi: { startBlock: (...a: unknown[]) => startBlock(...a), stopBlock: (...a: unknown[]) => stopBlock(...a) },
}))
beforeEach(() => { toast.mockReset(); startBlock.mockReset(); stopBlock.mockReset() })

const sched = (weeks: number, deloads: number[]) => Array.from({ length: weeks }, (_, i) => ({ week: i + 1, start_on: '2026-12-01', phase: deloads.includes(i + 1) ? 'deload' as const : 'build' as const, title: 'x' }))
const prog = (p: Partial<Program> = {}): Program => ({
  weeks: 6, start_on: '2026-12-01', end_on: '2027-01-11', deload_weeks: [6], status: 'active', week: 2, starts_in: 0, phase: 'build', title: 'Build',
  text: 'Follow the targets.', deload: false, next_deload_on: '2027-01-05', schedule: sched(6, [6]), ...p,
})
const plan = (program: Program | null = null) => ({ id: 5, title: 'Upper/Lower', program, days: [] } as unknown as WorkoutPlan)

describe('training blocks', () => {
  it('starts a block with the chosen length and start day', async () => {
    const onChange = vi.fn()
    startBlock.mockResolvedValue(plan(prog()))
    render(<ProgramCard plan={plan()} onChange={onChange} />)
    await userEvent.click(screen.getByRole('radio', { name: '8 weeks' }))
    expect(screen.getByText('Weeks 4 and 8 are deloads.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'Next Monday' }))
    await userEvent.click(screen.getByRole('button', { name: 'Start block' }))
    expect(startBlock).toHaveBeenCalledWith(5, 8, 'monday')
    expect(onChange).toHaveBeenCalled()
  })

  it('shows the week, its focus and the next deload, and can end the block', async () => {
    stopBlock.mockResolvedValue(plan())
    render(<ProgramCard plan={plan(prog())} onChange={vi.fn()} />)
    expect(screen.getByRole('heading', { name: /Week 2 of 6: Build/ })).toBeInTheDocument()
    expect(screen.getByText('Follow the targets.')).toBeInTheDocument()
    expect(screen.getByText(/Next deload week starts/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'End block' }))
    expect(stopBlock).toHaveBeenCalledWith(5)
  })

  it('offers the next block when one finishes', async () => {
    startBlock.mockResolvedValue(plan(prog()))
    render(<ProgramCard plan={plan(prog({ status: 'finished', week: null, phase: null, title: null, text: null, next_deload_on: null }))} onChange={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Block finished' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Start the next 6 weeks' }))
    expect(startBlock).toHaveBeenCalledWith(5, 6, 'today')
  })

  it('explains deload targets', () => {
    expect(targetText({ action: 'deload', kg: 40, reps: 8, last_kg: 40, last_reps: 12 }, 'metric').head).toBe('40 kg × 8')
    expect(targetText({ action: 'deload', kg: null, reps: 40, last_kg: null, last_reps: 40 }, 'metric').head).toBe('Keep it easy')
  })
})
