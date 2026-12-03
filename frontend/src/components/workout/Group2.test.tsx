import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MuscleMap, recoveryText } from './MuscleMap'
import { RoutineEditor } from './Routines'
import type { MuscleInfo } from '../../types'

const toast = vi.fn()
const create = vi.fn()
vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }))
const M = (muscle: string, p: Partial<MuscleInfo> = {}): MuscleInfo => ({ muscle, sets: 0, target_low: 10, target_high: 20, status: 'none', last_trained: null, hours_since: null, recovery: 'fresh', ready_at: null, ...p })
vi.mock('../../services/fitai', () => ({
  workoutApi: {
    muscles: () => Promise.resolve({ start: '2026-11-27', end: '2026-12-03', experience: 'intermediate', total_sets: 16, summary: 'Under the weekly target: chest.',
      muscles: [M('chest', { sets: 6, status: 'low', recovery: 'recovering', ready_at: '2099-01-01T09:00Z', last_trained: '2026-12-03' }), M('back', { sets: 10, status: 'good', recovery: 'ready', last_trained: '2026-12-01' }), M('core')] }),
  },
  routineApi: {
    catalogue: () => Promise.resolve([
      { exercise_id: 'c1', name: 'Landmine Press', muscle: 'shoulders', secondary: [], kind: 'weighted', equipment: ['barbell'], custom: true, id: 1 },
      { exercise_id: 'plank', name: 'Plank', muscle: 'core', secondary: [], kind: 'timed', equipment: ['bodyweight'], custom: false },
    ]),
    create: (...a: unknown[]) => create(...a),
  },
}))

beforeEach(() => { toast.mockReset(); create.mockReset() })

describe('muscle map', () => {
  it('lists each muscle with sets, target state and recovery, and switches views', async () => {
    render(<MuscleMap />)
    expect(await screen.findByText('Under the weekly target: chest.', { exact: false })).toBeInTheDocument()
    const chest = screen.getByRole('button', { name: /Chest/ })
    expect(within(chest).getByText(/6 sets/)).toBeInTheDocument()
    expect(within(chest).getByText(/below target/)).toBeInTheDocument()
    expect(within(chest).getByText(/Recovering, ready/)).toBeInTheDocument()
    expect(within(screen.getByRole('button', { name: /Core/ })).getByText(/Rested/)).toBeInTheDocument()
    await userEvent.click(chest)
    expect(chest).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('radio', { name: 'Recovery' }))
    expect(screen.getByText('Recovering')).toBeInTheDocument()
  })
  it('words recovery plainly', () => {
    expect(recoveryText(M('back', { recovery: 'ready', last_trained: '2026-12-01' }))).toMatch(/^Ready\. Last trained/)
    expect(recoveryText(M('back'))).toMatch(/^Rested/)
  })
})

describe('routine editor', () => {
  it('builds a routine from the picker with sets, reps and rest', async () => {
    create.mockResolvedValue({ id: 9, name: 'Core and press', exercises: [], muscles: [], sets: 0, minutes: 10, last_used_at: null, created_at: null })
    const onSaved = vi.fn()
    render(<RoutineEditor open onClose={() => undefined} routine={null} onSaved={onSaved} />)
    await userEvent.type(screen.getByLabelText('Name'), 'Core and press')
    await userEvent.click(screen.getByRole('button', { name: 'Add exercises' }))
    await userEvent.click(await screen.findByRole('button', { name: /Landmine Press/ }))
    await userEvent.click(screen.getByRole('button', { name: /Plank/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getByDisplayValue('30 sec')).toBeInTheDocument()  // timed moves start with a time
    await userEvent.click(screen.getAllByRole('button', { name: 'More sets' })[0])
    await userEvent.click(screen.getByRole('button', { name: 'Move Plank up' }))
    await userEvent.click(screen.getByRole('button', { name: 'Superset with the next exercise' }))
    expect(screen.getByRole('button', { name: 'Superset with Landmine Press' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Save routine' }))
    expect(create).toHaveBeenCalledWith('Core and press', [
      { exercise_id: 'plank', sets: 3, reps: '30 sec', rest_seconds: 60, superset_next: true },
      { exercise_id: 'c1', sets: 4, reps: '8–12', rest_seconds: 90, superset_next: false },
    ])
    expect(onSaved).toHaveBeenCalled()
  })
  it('will not save without a name or exercises', async () => {
    render(<RoutineEditor open onClose={() => undefined} routine={null} onSaved={() => undefined} />)
    await userEvent.click(screen.getByRole('button', { name: 'Save routine' }))
    expect(toast).toHaveBeenCalledWith('error', 'Give the routine a name')
    await userEvent.type(screen.getByLabelText('Name'), 'X')
    await userEvent.click(screen.getByRole('button', { name: 'Save routine' }))
    expect(toast).toHaveBeenCalledWith('error', 'Add at least one exercise')
    expect(create).not.toHaveBeenCalled()
  })
})
