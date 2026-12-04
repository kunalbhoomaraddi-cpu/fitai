import clsx from 'clsx'
import { Check, Copy, Share2, ShoppingBasket } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, ErrorState, Modal, Segmented, Skeleton } from '../ui'
import { useToast } from '../../context/ToastContext'
import { useAsync } from '../../hooks/useAsync'
import { dietApi } from '../../services/fitai'
import type { GroceryResult } from '../../types'

const DAYS = [[1, '1 day'], [3, '3 days'], [7, '1 week']] as const
const key = (planId: number, days: number) => `fitai.grocery.${planId}.${days}`  // week lists use a negative id

/** The list as plain text, for WhatsApp or notes. Ticked items are left out. */
export function groceryText(g: GroceryResult, ticked: Set<string> = new Set()) {
  const lines = [`FitAI grocery list (${g.days === 1 ? '1 day' : g.days === 7 ? '1 week' : `${g.days} days`})`]
  for (const grp of g.groups) {
    const items = grp.items.filter(i => !ticked.has(i.name))
    if (!items.length) continue
    lines.push('', grp.category, ...items.map(i => `- ${i.name}: ${i.text}`))
  }
  if (g.also.length) lines.push('', `Also in the meals: ${g.also.join(', ')}`)
  return lines.join('\n')
}

function loadTicked(planId: number, days: number): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key(planId, days)) || '[]')) } catch { return new Set() }
}

/** What to buy for the meal plan, with things to tick off in the shop (remembered on this device). */
export function GroceryList({ open, onClose, planId, weekId }: { open: boolean; onClose: () => void; planId?: number; weekId?: number }) {
  const toast = useToast()
  const [days, setDays] = useState<1 | 3 | 7>(7)
  const id = weekId != null ? -weekId : planId ?? 0  // where ticks are remembered
  const q = useAsync(() => (weekId != null ? dietApi.weekGrocery(weekId) : dietApi.grocery(planId ?? 0, days)), [planId, weekId, days])
  const [ticked, setTicked] = useState<Set<string>>(() => loadTicked(id, days))
  useEffect(() => { setTicked(loadTicked(id, days)) }, [id, days])
  const toggle = (name: string) => setTicked(t => {
    const n = new Set(t); if (n.has(name)) n.delete(name); else n.add(name)
    try { localStorage.setItem(key(id, days), JSON.stringify([...n])) } catch { /* storage blocked */ }
    return n
  })
  const g = q.data
  const total = g ? g.groups.reduce((a, grp) => a + grp.items.length, 0) : 0
  const share = async () => {
    if (!g) return
    const text = groceryText(g, ticked)
    if (navigator.share) { try { await navigator.share({ title: 'Grocery list', text }) } catch { /* closed */ } return }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  }
  const copy = async () => {
    if (!g) return
    try { await navigator.clipboard.writeText(groceryText(g, ticked)); toast('success', 'List copied') } catch { toast('error', 'Couldn\'t copy') }
  }
  return (
    <Modal open={open} onClose={onClose} title={<span className="flex items-center gap-2"><ShoppingBasket className="h-4 w-4 text-lime" />Grocery list</span>}
      footer={g && total > 0 ? <>
        <Button variant="ghost" onClick={copy} icon={<Copy className="h-4 w-4" />}>Copy</Button>
        <Button onClick={share} icon={<Share2 className="h-4 w-4" />}>Share list</Button>
      </> : undefined}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {weekId == null ? <Segmented size="sm" options={DAYS} value={days} onChange={setDays} /> : <p className="text-sm text-fg-muted">Everything for all seven days of the week plan.</p>}
          {g && total > 0 && <p className="text-xs text-fg-dim">{ticked.size ? `${[...ticked].filter(n => g.groups.some(gr => gr.items.some(i => i.name === n))).length} of ${total} in the basket` : `${total} items`}</p>}
        </div>
        {q.error ? <ErrorState message={q.error} onRetry={() => q.reload()} /> : !g ? <Skeleton className="h-64" /> : (
          <>
            {g.groups.map(grp => (
              <section key={grp.category}>
                <h3 className="mb-1.5 font-sans text-[13px] font-semibold text-fg-muted">{grp.category}</h3>
                <ul className="divide-y divide-line-soft rounded-xl border border-line">
                  {grp.items.map(i => {
                    const done = ticked.has(i.name)
                    return (
                      <li key={i.name}>
                        <button role="checkbox" aria-checked={done} onClick={() => toggle(i.name)}
                          className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left">
                          <span className={clsx('flex h-6 w-6 shrink-0 items-center justify-center rounded-md border', done ? 'border-lime bg-lime text-ink-950' : 'border-line-strong')}>{done && <Check className="h-4 w-4" />}</span>
                          <span className={clsx('min-w-0 flex-1 text-[15px] sm:text-sm', done && 'text-fg-dim line-through')}>{i.name}</span>
                          <span className={clsx('shrink-0 text-sm font-semibold tabular-nums', done ? 'text-fg-dim' : 'text-fg')}>{i.text}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
            {g.also.length > 0 && <p className="text-xs text-fg-muted">Also in the meals (check the recipes): {g.also.join(', ')}</p>}
            <p className="text-xs text-fg-dim">{g.note}</p>
          </>
        )}
      </div>
    </Modal>
  )
}
