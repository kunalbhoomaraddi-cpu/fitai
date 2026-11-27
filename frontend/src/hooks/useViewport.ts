import { useEffect, useState, type RefObject } from 'react'

/** The part of the screen you can actually see. On phones the on-screen keyboard shrinks it
 *  (window.visualViewport), which plain CSS units like 100dvh don't follow on every browser. */
function visibleHeight() {
  return Math.round(window.visualViewport?.height ?? window.innerHeight)
}

let tallest = 0
let tallestWidth = 0

/** True while a phone's on-screen keyboard is up: the visible height is well below the
 *  tallest seen at this width (a new width, e.g. rotating the phone, starts over). */
export function keyboardOpen() {
  const h = Math.min(window.innerHeight, visibleHeight())
  if (window.innerWidth !== tallestWidth) { tallestWidth = window.innerWidth; tallest = 0 }
  tallest = Math.max(tallest, h)
  const el = document.activeElement as HTMLElement | null
  const typing = !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'submit', 'file'].includes((el as HTMLInputElement).type)) || el.isContentEditable)
  return typing && h < tallest - 150
}

function subscribe(fn: () => void) {
  const vv = window.visualViewport
  window.addEventListener('resize', fn); vv?.addEventListener('resize', fn); vv?.addEventListener('scroll', fn)
  document.addEventListener('focusin', fn); document.addEventListener('focusout', fn)
  return () => {
    window.removeEventListener('resize', fn); vv?.removeEventListener('resize', fn); vv?.removeEventListener('scroll', fn)
    document.removeEventListener('focusin', fn); document.removeEventListener('focusout', fn)
  }
}

export function useKeyboardOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => subscribe(() => setTimeout(() => setOpen(keyboardOpen()), 50)), [])
  return open
}

/** Height from the top of `ref` down to the bottom of what's visible, minus the phone's bottom
 *  bar when it's showing. Used by full-height screens like the coach chat. */
export function useFillHeight(ref: RefObject<HTMLElement | null>, enabled = true) {
  const [h, setH] = useState<number | null>(null)
  useEffect(() => {
    if (!enabled) { setH(null); return }
    const measure = () => {
      const el = ref.current; if (!el) return
      const vv = window.visualViewport
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight // bottom edge of what's visible
      const nav = keyboardOpen() ? null : document.querySelector<HTMLElement>('nav[aria-label="Mobile"]')
      const navH = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().height : 0
      setH(Math.max(280, Math.round(bottom - el.getBoundingClientRect().top - navH)))
    }
    measure()
    const t = setTimeout(measure, 300) // after fonts and the demo banner settle
    const off = subscribe(() => setTimeout(measure, 60))
    return () => { clearTimeout(t); off() }
  }, [ref, enabled])
  return h
}
