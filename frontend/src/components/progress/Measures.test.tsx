import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Measures } from './Measures'

const toast = vi.fn()
const add = vi.fn()
vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../charts/LazyCharts', () => ({ TrendChart: () => <div data-testid="chart" /> }))
const hr = { id: 1, name: 'Resting heart rate', unit: 'bpm', better: 'down', count: 3, latest: { value: 61, on: '2026-12-03' }, change_30d: -3, trend: 'down', good: true, spark: [64, 62, 61] }
const presets = [{ key: 'resting_hr', name: 'Resting heart rate', unit: 'bpm', better: 'down', min: 25, max: 220 }, { key: 'sleep', name: 'Sleep', unit: 'h', better: 'up', min: 0, max: 24 }]
vi.mock('../../services/fitai', () => ({
  measureApi: {
    list: () => Promise.resolve({ measures: [hr], presets }),
    add: (...a: unknown[]) => add(...a),
    detail: () => Promise.resolve({ ...hr, range: '3m', points: [{ id: 1, date: '2026-11-01', value: 64 }, { id: 2, date: '2026-12-03', value: 61 }], stats: { min: 61, max: 64, average: 62.5 } }),
  },
}))

describe('health measures', () => {
  it('shows the latest reading and whether the change is good news', async () => {
    render(<Measures />)
    expect(await screen.findByText('61 bpm')).toBeInTheDocument()
    expect(screen.getByText('-3 bpm in 30 days')).toHaveClass('text-moss-400')
  })
  it('offers only measures not tracked yet, and opens the new one', async () => {
    add.mockResolvedValue({ id: 2, name: 'Sleep', unit: 'h', better: 'up', count: 0, latest: null, change_30d: null, trend: 'flat', good: null, spark: [] })
    render(<Measures />)
    await userEvent.click(await screen.findByRole('button', { name: 'Add' }))
    expect(screen.queryByRole('button', { name: /Resting heart rate\s*bpm/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Sleep/ }))
    expect(add).toHaveBeenCalledWith('Sleep', 'h', 'up')
    expect(await screen.findByLabelText('New reading')).toBeInTheDocument()
  })
  it('opens a measure with its range, stats and chart', async () => {
    render(<Measures />)
    await userEvent.click(await screen.findByRole('button', { name: /Resting heart rate/ }))
    expect(await screen.findByTestId('chart')).toBeInTheDocument()
    expect(screen.getByText('62.5 bpm')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '3M' })).toHaveAttribute('aria-checked', 'true')
  })
})
