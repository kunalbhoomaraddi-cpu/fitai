import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MacroTargets } from './MacroTargets'
import { RepeatFoods, RepeatThis } from './nutrition/Repeats'
import type { FoodEntry } from '../types'

const toast = vi.fn()
const setMacros = vi.fn()
const addRepeat = vi.fn()
const editRepeat = vi.fn()
vi.mock('../context/ToastContext', () => ({ useToast: () => toast }))
const targets = { calories: { calorie_target: 2200 }, macros: { protein_g: 140, carbs_g: 250, fat_g: 70 } }
vi.mock('../services/fitai', () => ({
  profileApi: { targets: () => Promise.resolve(targets), setMacros: (...a: unknown[]) => setMacros(...a) },
  nutritionApi: {
    addRepeat: (...a: unknown[]) => addRepeat(...a), editRepeat: (...a: unknown[]) => editRepeat(...a), stopRepeat: vi.fn(),
    repeats: () => Promise.resolve([{ id: 4, meal: 'breakfast', name: 'Masala chai', quantity_g: 150, calories: 95, protein_g: 3, carbs_g: 13, fat_g: 3, weekdays: [0, 1, 2, 3, 4, 5, 6], days_text: 'Every day', start_on: '2026-12-01', active: true }]),
  },
}))

beforeEach(() => { toast.mockReset(); setMacros.mockReset(); addRepeat.mockReset(); editRepeat.mockReset() })

describe('macro targets', () => {
  it('shows the calculated targets, then saves your own grams with a live calorie total', async () => {
    setMacros.mockResolvedValue({ ...targets, calories: { calorie_target: 2250, calculated_target: 2200 }, macros: { protein_g: 160, carbs_g: 230, fat_g: 70 }, macro_plan: { custom: { protein_g: 160, carbs_g: 230, fat_g: 70 }, rest_day_carbs_pct: 25 } })
    render(<MacroTargets />)
    expect(await screen.findByText(/Worked out from your profile: 2,200 kcal, 140 g protein/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'My own' }))
    const protein = screen.getByLabelText('Protein (g)')
    await userEvent.clear(protein); await userEvent.type(protein, '160')
    await userEvent.clear(screen.getByLabelText('Carbs (g)')); await userEvent.type(screen.getByLabelText('Carbs (g)'), '230')
    expect(screen.getByText('2,190 kcal')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: '25%' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save targets' }))
    expect(setMacros).toHaveBeenCalledWith({ custom: { protein_g: 160, carbs_g: 230, fat_g: 70 }, rest_day_carbs_pct: 25 })
  })
  it('will not save targets under 1,200 kcal', async () => {
    render(<MacroTargets />)
    await userEvent.click(await screen.findByRole('radio', { name: 'My own' }))
    for (const [l, v] of [['Protein (g)', '60'], ['Carbs (g)', '80'], ['Fat (g)', '30']]) { await userEvent.clear(screen.getByLabelText(l)); await userEvent.type(screen.getByLabelText(l), v) }
    expect(screen.getByText(/won't go under 1,200 kcal/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save targets' })).toBeDisabled()
  })
})

describe('repeat foods', () => {
  const entry = { id: 7, name: 'Masala chai', meal: 'breakfast', quantity_g: 150, calories: 95, protein_g: 3, carbs_g: 13, fat_g: 3, source: 'reference', eaten_on: '2026-12-03' } as unknown as FoodEntry
  it('repeats a food on the chosen days', async () => {
    addRepeat.mockResolvedValue({ name: 'Masala chai', meal: 'breakfast', days_text: 'Mon, Tue, Wed, Thu, Fri' })
    const onChanged = vi.fn()
    render(<RepeatThis entry={entry} repeating={false} onChanged={onChanged} />)
    await userEvent.click(screen.getByRole('button', { name: 'Sat' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sun' }))
    await userEvent.click(screen.getByRole('button', { name: 'Repeat on these days' }))
    expect(addRepeat).toHaveBeenCalledWith(7, [0, 1, 2, 3, 4])
    expect(onChanged).toHaveBeenCalled()
  })
  it('lists repeats and pauses one', async () => {
    editRepeat.mockResolvedValue({ id: 4, meal: 'breakfast', name: 'Masala chai', calories: 95, weekdays: [], days_text: 'Every day', active: false })
    render(<RepeatFoods refreshKey={0} onChanged={() => undefined} />)
    expect(await screen.findByText(/Every day, breakfast, 95 kcal/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pause Masala chai' }))
    expect(editRepeat).toHaveBeenCalledWith(4, { active: false })
    expect(await screen.findByText(/Paused/)).toBeInTheDocument()
  })
})
