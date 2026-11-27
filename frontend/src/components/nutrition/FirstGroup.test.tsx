import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ReviewList, extraFatRow, totalsOf, withExtraFat, type ReviewRow } from './FoodReview'
import { groceryText } from './GroceryList'
import { hhmm, hm } from '../Fasting'
import type { GroceryResult } from '../../types'

const dal: ReviewRow = { name: 'Dal Tadka', seen_as: 'dal', grams: 150, portion: '1 katori', per_100g: { calories: 120, protein_g: 6, carbs_g: 15, fat_g: 4 },
  calories: 180, protein_g: 9, carbs_g: 22.5, fat_g: 6, basis: 'database', source_id: 'in:dal_tadka', servings: [], confidence: 0.9, picked: true }

describe('extra oil or ghee', () => {
  it('makes one extra row with the right calories', () => {
    expect(extraFatRow('ghee', 5)).toMatchObject({ name: 'Ghee (extra)', grams: 5, calories: 45, fat_g: 5, portion: '1 tsp', extra: true })
    expect(extraFatRow('butter', 14).calories).toBe(100)
  })
  it('replaces or clears the extra row and counts it in the total', () => {
    let rows = withExtraFat([dal], 'oil', 10)
    rows = withExtraFat(rows, 'ghee', 14)
    expect(rows.filter(r => r.extra)).toHaveLength(1)
    expect(totalsOf(rows).calories).toBe(180 + 126)
    expect(withExtraFat(rows, 'ghee', 0)).toEqual([dal])
  })
  it('asks in the review list and keeps the chosen fat', () => {
    let rows: ReviewRow[] = [dal]
    const setRows = (f: (r: ReviewRow[]) => ReviewRow[]) => { rows = f(rows) }
    const { rerender } = render(<ReviewList rows={rows} setRows={setRows} meal="lunch" setMeal={() => undefined} />)
    expect(screen.getByText('Anything extra on top?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Butter' }))
    fireEvent.click(screen.getByRole('radio', { name: '1 tsp' }))
    expect(rows.find(r => r.extra)?.name).toBe('Butter (extra)')
    rerender(<ReviewList rows={rows} setRows={setRows} meal="lunch" setMeal={() => undefined} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(1)   // the extra isn't shown as a food row
    expect(screen.getByText(/Adds 36 kcal/)).toBeInTheDocument()
  })
})

describe('fasting times', () => {
  it('reads naturally', () => {
    expect(hm(16)).toBe('16 h'); expect(hm(13.5)).toBe('13 h 30 m'); expect(hm(0.25)).toBe('15 m')
    expect(hhmm(13.5)).toBe('13:30'); expect(hhmm(0.05)).toBe('0:03')
  })
})

describe('grocery text', () => {
  const g: GroceryResult = { plan_id: 1, title: 'x', days: 7, note: '', also: ['Jeera'], groups: [
    { category: 'Dairy, eggs & tofu', items: [{ name: 'Paneer', amount: 900, unit: 'g', text: '900 g', meals: [] }, { name: 'Eggs', amount: 12, unit: 'pcs', text: '12 eggs', meals: [] }] },
    { category: 'Grains & flours', items: [{ name: 'Rice (raw)', amount: 650, unit: 'g', text: '650 g', meals: [] }] }] }
  it('lists what is left to buy', () => {
    expect(groceryText(g)).toBe('FitAI grocery list (1 week)\n\nDairy, eggs & tofu\n- Paneer: 900 g\n- Eggs: 12 eggs\n\nGrains & flours\n- Rice (raw): 650 g\n\nAlso in the meals: Jeera')
    expect(groceryText(g, new Set(['Rice (raw)']))).not.toContain('Grains')
  })
})
