import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import Report from './Report'

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ units: 'metric' }) }))
vi.mock('../../services/fitai', () => ({
  progressApi: {
    report: () => Promise.resolve({
      weeks: 4, start: '2026-11-06', end: '2026-12-03', note: 'Not a medical document.',
      person: { name: 'Asha Rao', age: 31, gender: 'female', height_cm: 162, goal: 'weight_loss', target_weight_kg: 60, diet: 'vegetarian', experience: 'beginner' },
      weight: { points: [{ date: '2026-11-07', kg: 66 }, { date: '2026-12-02', kg: 64.8 }], weekly: [{ week_start: '2026-11-03', avg_weight_kg: 66, entries: 1 }, { week_start: '2026-12-01', avg_weight_kg: 64.8, entries: 1 }], first: 66, last: 64.8, change: -1.2, weigh_ins: 2 },
      food: { days_logged: 20, days_total: 28, calories: 1650, protein_g: 82, carbs_g: 190, fat_g: 55, protein_days: 12, calorie_days: 15, targets: { calories: 1700, protein_g: 95, carbs_g: 200, fat_g: 55 } },
      training: { workouts: 10, per_week: 2.5, minutes: 450, sets: 160, volume_kg: 12000, lifts: [{ name: 'Goblet Squat', kind: 'weighted', unit: 'kg', first: 20, last: 26, best_label: '20 kg × 9', prs: 3, sessions: 5 }] },
      body: [{ name: 'Waist', first: 82, last: 79.5, change: -2.5 }],
      health: [{ name: 'Sleep', unit: 'h', readings: 20, first: 6.5, last: 7.5, average: 7.1, low: 6, high: 8 }],
      water: { days: 18, average_ml: 2100 }, fasting: { fasts: 0, average_hours: null },
    }),
  },
}))

describe('progress report', () => {
  it('lays out the period with weight, food, training, measurements and a print button', async () => {
    render(<MemoryRouter><Report /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Asha Rao' })).toBeInTheDocument()
    expect(screen.getByText(/Weekly average changed by −1.2 kg/)).toBeInTheDocument()
    expect(screen.getByText(/Food logged on 20 of 28 days/)).toBeInTheDocument()
    expect(screen.getByText('Goblet Squat')).toBeInTheDocument()
    expect(screen.getByText('Waist')).toBeInTheDocument()
    expect(screen.getByText('Sleep (h)')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Weight from 66.0 to 64.8 kg/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Save as PDF/ })).toBeEnabled()
    expect(screen.getByRole('radio', { name: '4 weeks' })).toHaveAttribute('aria-checked', 'true')
  })
})
