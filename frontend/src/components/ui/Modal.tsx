import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'

export function Modal({ open, onClose, title, children, wide, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k); document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-black/75" onClick={onClose} />
      <div className={clsx('relative flex max-h-[92dvh] w-full animate-pop flex-col rounded-t-3xl border border-line bg-ink-850 shadow-pop sm:rounded-3xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <div className="flex items-center justify-between border-b border-line-soft px-5 py-4">
          <h2 className="font-sans text-base font-semibold text-fg sm:text-base">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-xl text-fg-muted hover:bg-white/5 hover:text-fg sm:mr-0 sm:h-8 sm:w-8"><X className="h-5 w-5 sm:h-4 sm:w-4" /></button>
        </div>
        <div className={clsx('overflow-y-auto overscroll-contain px-5 py-5', !footer && 'pb-[max(1.25rem,env(safe-area-inset-bottom))]')}>{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line-soft px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
