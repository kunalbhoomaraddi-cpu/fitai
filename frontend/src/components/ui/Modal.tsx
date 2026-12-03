import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
const stack: object[] = [] // sheets can open on top of each other: only the top one handles keys, and the page scrolls again when the last closes

/** A sheet on phones (slides up from the bottom) and a centred dialog on larger screens.
 *  It's named by its title, takes focus when it opens, keeps Tab inside, closes on Escape,
 *  and hands focus back to whatever opened it. */
export function Modal({ open, onClose, title, children, wide, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const me = {}
    stack.push(me)
    document.body.style.overflow = 'hidden'
    // With a mouse, focus the first field so typing can start; on phones focus the sheet (no surprise keyboard)
    const first = panel.current?.querySelector<HTMLElement>('input:not([type=hidden]):not([disabled]), textarea:not([disabled]), select:not([disabled])')
    ;(first && window.matchMedia?.('(pointer: fine)').matches ? first : panel.current)?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me || !panel.current) return
      if (e.key === 'Escape') { close.current(); return }
      if (e.key !== 'Tab') return
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => !el.closest('[hidden]') && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none')
      if (!items.length) { e.preventDefault(); return }
      const a = items[0], z = items[items.length - 1], at = document.activeElement
      if (!panel.current.contains(at)) { e.preventDefault(); a.focus() }
      else if (e.shiftKey && (at === a || at === panel.current)) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && at === z) { e.preventDefault(); a.focus() }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      stack.splice(stack.indexOf(me), 1)
      if (!stack.length) document.body.style.overflow = ''
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true })
    }
  }, [open])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="absolute inset-0 animate-fade-in bg-black/75" onClick={onClose} />
      <div ref={panel} tabIndex={-1} className={clsx('relative flex max-h-[92dvh] w-full animate-pop flex-col rounded-t-3xl border border-line bg-ink-850 shadow-pop outline-none sm:rounded-3xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <div className="flex items-center justify-between border-b border-line-soft px-5 py-4">
          <h2 id={titleId} className="font-sans text-base font-semibold text-fg">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-xl text-fg-muted hover:bg-white/5 hover:text-fg sm:mr-0 sm:h-8 sm:w-8"><X className="h-5 w-5 sm:h-4 sm:w-4" /></button>
        </div>
        <div className={clsx('overflow-y-auto overscroll-contain px-5 py-5', !footer && 'pb-[max(1.25rem,env(safe-area-inset-bottom))]')}>{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line-soft px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
