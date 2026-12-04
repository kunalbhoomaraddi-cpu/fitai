import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WeekPlanView } from './WeekPlanView'
import type { DietPlan, WeekPlan } from '../../types'

const toast = vi.fn()
const completeMeal = vi.fn()
const getWeek = vi.fn()
const removeWeek = vi.fn()
vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../services/fitai', () => ({
  dietApi: {
    completeMeal: (...a: unknown[]) => completeMeal(...a), getWeek: (...a: unknown[]) => getWeek(...a), removeWeek: (...a: unknown[]) => removeWeek(...a),
    regenerateMeal: vi.fn(), replaceItem: vi.fn(), weekGrocery: vi.fn(() => new Promise(() => undefined)),
  },
}))
beforeEach(() => { toast.mockReset(); completeMeal.mockReset(); getWeek.mockReset(); removeWeek.mockReset() })

const m = { calories: 500, protein_g: 30, carbs_g: 60, fat_g: 15 }
const plan = (id: number, name: string, note: string | null = null): DietPlan => ({
  id, title: 'Day', plan_date: null, targets: { calorie_target: 2000, protein_g: 120, carbs_g: 240, fat_g: 60 }, preferences: {}, totals: m,
  generated_by: 'reference_engine', coach_note: note, is_saved: false, created_at: '2026-12-04T00:00:00',
  meals: [{ slot: 0, label: 'Lunch', meal_type: 'lunch', name, image: 'x', instructions: 'Cook.', nutrition_source: 'database', nutrition_note: 'n', completed: false, totals: m,
    items: [{ name: 'Rice', grams: 150, calories: 200, protein_g: 4, carbs_g: 44, fat_g: 0, food_key: 'rice' }] }],
} as unknown as DietPlan)
const week = (over: Partial<WeekPlan> = {}): WeekPlan => ({
  id: 9, title: 'Week', style: 'prep', start_on: '2030-01-07', preferences: {}, average_calories: 1980, dishes: 5, created_at: null,
  safety: 'Eat within 3 to 4 days.',
  days: [
    { date: '2030-01-07', weekday: 'Mon', day_type: 'training', plan: plan(1, 'Rajma rice') },
    { date: '2030-01-08', weekday: 'Tue', day_type: 'rest', plan: plan(2, 'Veg pulao', 'This day gives about 90 g of protein.') },
  ],
  prep: [{ cook_on: '2030-01-06', cook_day: 'Sun', covers: ['Mon', 'Tue', 'Wed'], fresh: [{ key: 'roti', name: 'Roti', grams: 200, days: ['Mon', 'Tue'], dishes: [], note: null }],
    cook: [{ key: 'rice', name: 'Cooked rice', grams: 450, days: ['Mon', 'Tue'], dishes: ['Rajma rice'], note: 'Cool it fast.' }] }],
  ...over,
})

describe('week meal plan', () => {
  it('shows day tabs, each day\'s meals and notes, and the prep guide', async () => {
    render(<WeekPlanView week={week()} onChange={vi.fn()} onMake={vi.fn()} making={false} />)
    expect(screen.getByRole('heading', { name: 'Meal prep week' })).toBeInTheDocument()
    expect(screen.getByText('Rajma rice')).toBeInTheDocument()
    expect(screen.getByText('Training day')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /Tue/ }))
    expect(screen.getByText('Veg pulao')).toBeInTheDocument()
    expect(screen.getByText('Rest day')).toBeInTheDocument()
    expect(screen.getByText(/90 g of protein/)).toBeInTheDocument()
    const guide = within(document.getElementById('prep-guide')!)
    expect(guide.getByText(/Cook on Sun/)).toBeInTheDocument()
    expect(guide.getByText('450 g')).toBeInTheDocument()
    expect(guide.getByText(/Make fresh each day/)).toBeInTheDocument()
    expect(guide.getByText(/3 to 4 days/)).toBeInTheDocument()
  })

  it('marks a meal eaten through the day plan and refreshes the week', async () => {
    completeMeal.mockResolvedValue(plan(1, 'Rajma rice'))
    const fresh = week({ dishes: 6 })
    getWeek.mockResolvedValue(fresh)
    const onChange = vi.fn()
    render(<WeekPlanView week={week()} onChange={onChange} onMake={vi.fn()} making={false} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark as eaten' }))
    expect(completeMeal).toHaveBeenCalledWith(1, 0, true)
    expect(getWeek).toHaveBeenCalledWith(9)
    expect(onChange).toHaveBeenCalledWith(fresh)
  })

  it('deletes the week, and offers to make one when there is none', async () => {
    removeWeek.mockResolvedValue(undefined)
    const onChange = vi.fn()
    const { rerender } = render(<WeekPlanView week={week()} onChange={onChange} onMake={vi.fn()} making={false} />)
    await userEvent.click(screen.getByRole('button', { name: 'Delete week plan' }))
    expect(removeWeek).toHaveBeenCalledWith(9)
    expect(onChange).toHaveBeenCalledWith(null)
    const onMake = vi.fn()
    rerender(<WeekPlanView week={null} onChange={onChange} onMake={onMake} making={false} />)
    await userEvent.click(screen.getByRole('button', { name: 'Make my week' }))
    expect(onMake).toHaveBeenCalled()
  })
})
