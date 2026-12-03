import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

function Opener({ onClose }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false)
  const [inner, setInner] = useState(false)
  return <>
    <button onClick={() => setOpen(true)}>Open sheet</button>
    <Modal open={open} onClose={() => { setOpen(false); onClose?.() }} title="Grocery list">
      <button>First</button><button onClick={() => setInner(true)}>Open inner</button>
      <Modal open={inner} onClose={() => setInner(false)} title="Inner"><button>Inner button</button></Modal>
    </Modal>
  </>
}

describe('Modal', () => {
  it('is named by its title and takes focus', () => {
    render(<Opener />)
    const btn = screen.getByText('Open sheet'); btn.focus(); fireEvent.click(btn)
    const d = screen.getByRole('dialog', { name: 'Grocery list' })
    expect(d.contains(document.activeElement)).toBe(true)
    expect(document.body.style.overflow).toBe('hidden')
  })
  it('keeps Tab inside and gives focus back on close', () => {
    render(<Opener />)
    const btn = screen.getByText('Open sheet'); btn.focus(); fireEvent.click(btn)
    const close = screen.getByRole('button', { name: 'Close' })
    screen.getByText('Open inner').focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(close)   // wrapped from the last button to the first
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(btn)
    expect(document.body.style.overflow).toBe('')
  })
  it('Escape closes only the top sheet', () => {
    const outerClosed = vi.fn()
    render(<Opener onClose={outerClosed} />)
    fireEvent.click(screen.getByText('Open sheet'))
    fireEvent.click(screen.getByText('Open inner'))
    expect(screen.getByRole('dialog', { name: 'Inner' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Inner' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Grocery list' })).toBeInTheDocument()
    expect(outerClosed).not.toHaveBeenCalled()
    expect(document.body.style.overflow).toBe('hidden')
  })
})
