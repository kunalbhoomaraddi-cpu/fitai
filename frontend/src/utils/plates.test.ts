import { describe, expect, it } from 'vitest'
import { gearOf, platesPerSide, roundTo, warmupSets } from './plates'

describe('platesPerSide', () => {
  it('loads a 20 kg bar to 100 kg with 25 + 15 a side', () => {
    expect(platesPerSide(100, 20, 'kg')).toEqual({ plates: [25, 15], loaded: 100, off: 0 })
  })
  it('handles small plates and says when it cannot match exactly', () => {
    expect(platesPerSide(62.5, 20, 'kg').plates).toEqual([20, 1.25])
    expect(platesPerSide(61, 20, 'kg')).toEqual({ plates: [20], loaded: 60, off: 1 })
  })
  it('works in pounds with a 45 lb bar', () => {
    expect(platesPerSide(225, 45, 'lb').plates).toEqual([45, 45])
    expect(platesPerSide(135, 45, 'lb').plates).toEqual([45])
  })
  it('needs no plates at or below the bar', () => {
    expect(platesPerSide(20, 20, 'kg').plates).toEqual([])
    expect(platesPerSide(15, 20, 'kg').off).toBe(-5)
  })
})

describe('warmupSets', () => {
  it('ramps a heavy barbell lift from the empty bar', () => {
    expect(warmupSets(100, 'kg', 'barbell')).toEqual([
      { weight: 20, reps: 10, note: 'Empty bar' }, { weight: 50, reps: 5, note: 'About 50%' },
      { weight: 70, reps: 3, note: 'About 70%' }, { weight: 85, reps: 1, note: 'About 85%' },
    ])
  })
  it('uses fewer sets for lighter lifts and none when already light', () => {
    expect(warmupSets(40, 'kg', 'barbell').map(s => s.weight)).toEqual([20, 32.5])
    expect(warmupSets(30, 'kg', 'barbell').map(s => s.weight)).toEqual([20])
    expect(warmupSets(22.5, 'kg', 'barbell')).toEqual([])
  })
  it('suggests dumbbell warm-ups in dumbbell steps, never the working weight', () => {
    const w = warmupSets(24, 'kg', 'dumbbell')
    expect(w.map(s => s.weight)).toEqual([12, 18])
    expect(w.every(s => s.weight % 2 === 0 && s.weight < 24)).toBe(true)
    expect(warmupSets(4, 'kg', 'dumbbell')).toEqual([])
  })
  it('rounds to loadable pounds', () => {
    expect(warmupSets(225, 'lb', 'barbell').map(s => s.weight)).toEqual([45, 115, 160, 190])
  })
})

describe('helpers', () => {
  it('rounds and classifies kit', () => {
    expect(roundTo(41.3, 2.5)).toBe(42.5)
    expect(gearOf(['barbell', 'bench'])).toBe('barbell')
    expect(gearOf(['dumbbells'])).toBe('dumbbell')
    expect(gearOf(['cables'])).toBe('other')
  })
})
