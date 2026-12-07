import clsx from 'clsx'
import { ArrowUp, Beef, Bookmark, Bot, CalendarDays, Copy, Dumbbell, Flame, History, Info, LineChart, MessageSquarePlus, Salad, Trash2, Wrench, X, Languages } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CoachCard } from '../../components/coach/CoachCards'
import { Badge, Button, IconButton, Notice, Skeleton } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { COACH_LANGUAGES, LANGUAGE_NAME } from '../../utils/language'
import { useToast } from '../../context/ToastContext'
import { coachApi, settingsApi } from '../../services/fitai'
import { useFillHeight, useKeyboardOpen } from '../../hooks/useViewport'
import type { AIStatus, ChatMessage, CoachLanguage } from '../../types'

const TOOL_LABEL: Record<string, string> = {
  calculate_bmr: 'BMR', calculate_tdee: 'TDEE', calculate_calorie_target: 'Calorie target', calculate_macros: 'Macros',
  get_user_profile: 'Profile', get_weight_history: 'Weight history', get_daily_nutrition: 'Daily nutrition', get_workout_history: 'Workout history',
  generate_workout: 'Workout generator', search_food: 'Food search', save_fitness_recommendation: 'Saved', analyze_progress: 'Progress analysis',
}
const THINKING = ['Reading your profile…', 'Checking your stored data…', 'Running the numbers…', 'Putting it together…']

function suggestionIcon(s: string) {
  const t = s.toLowerCase()
  if (t.includes('protein')) return Beef
  if (t.includes('calorie') || t.includes('lose')) return Flame
  if (t.includes('eat') || t.includes('diet')) return Salad
  if (t.includes('workout') || t.includes('strength')) return Dumbbell
  if (t.includes('week')) return CalendarDays
  return LineChart
}

function CoachAvatar({ size = 'h-9 w-9' }: { size?: string }) {
  return <div className={clsx('relative flex shrink-0 items-center justify-center rounded-xl bg-lime text-ink-950', size)}><Bot className="h-[18px] w-[18px]" /></div>
}

function Typing() {
  const [i, setI] = useState(0)
  useEffect(() => { const t = setInterval(() => setI(x => (x + 1) % THINKING.length), 1400); return () => clearInterval(t) }, [])
  return (
    <div className="flex animate-fade-up gap-3">
      <CoachAvatar />
      <div className="rounded-2xl rounded-tl-md border border-line bg-ink-800 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex gap-1">{[0, 1, 2].map(d => <span key={d} className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-lime" style={{ animationDelay: `${d * 0.15}s` }} />)}</div>
          <span className="text-xs text-fg-muted">{THINKING[i]}</span>
        </div>
      </div>
    </div>
  )
}

export default function AICoach() {
  const { units, user, setUser } = useAuth()
  const toast = useToast()
  const lang: CoachLanguage = user?.coach_language ?? 'en'
  const setLang = async (v: CoachLanguage) => {
    try {
      const s = await settingsApi.update({ coach_language: v })
      setUser(s.user)
      coachApi.suggestions().then(setSuggestions).catch(() => undefined)
      toast('success', `Coach replies in ${LANGUAGE_NAME[v]}`, v !== 'en' && status && !status.is_real_llm ? 'Demo answers stay in English. The AI coach replies in your language.' : undefined)
    } catch (e) { toast('error', 'Could not change language', (e as Error).message) }
  }
  const [status, setStatus] = useState<AIStatus | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [convs, setConvs] = useState<{ id: number; title: string; updated_at: string }[]>([])
  const [convId, setConvId] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingConv, setLoadingConv] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  // On phones the chat fills exactly the visible space (above the bottom bar, or above the keyboard)
  const shellRef = useRef<HTMLDivElement>(null)
  const [phone] = useState(() => !window.matchMedia?.('(min-width: 1024px)').matches)
  const fill = useFillHeight(shellRef, phone)
  const kb = useKeyboardOpen()
  // On touch keyboards Return adds a new line; the send button sends (as in other chat apps)
  const [touch] = useState(() => !!window.matchMedia?.('(pointer: coarse)').matches)

  const loadConvs = useCallback(() => coachApi.conversations().then(setConvs).catch(() => undefined), [])
  useEffect(() => {
    coachApi.status().then(setStatus).catch(() => undefined)
    coachApi.suggestions().then(setSuggestions).catch(() => undefined)
    loadConvs()
  }, [loadConvs])
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, sending])

  const open = async (id: number) => {
    setHistoryOpen(false); setLoadingConv(true); setNotice(null)
    try { const c = await coachApi.conversation(id); setConvId(c.id); setMessages(c.messages) } catch (e) { toast('error', 'Could not open conversation', (e as Error).message) } finally { setLoadingConv(false) }
  }
  const fresh = () => { setConvId(null); setMessages([]); setNotice(null); setHistoryOpen(false); taRef.current?.focus() }
  const remove = async (id: number) => {
    try { await coachApi.remove(id); if (id === convId) fresh(); loadConvs() } catch (e) { toast('error', 'Delete failed', (e as Error).message) }
  }

  const send = async (text?: string) => {
    const msg = (text ?? input).trim()
    if (!msg || sending) return
    setInput(''); setSending(true); setNotice(null)
    const temp: ChatMessage = { id: -Date.now(), role: 'user', content: msg, cards: [], tools_used: [], provider: null, created_at: new Date().toISOString(), pending: true }
    setMessages(m => [...m, temp])
    try {
      const r = await coachApi.chat(msg, convId)
      setConvId(r.conversation_id)
      setMessages(m => [...m.filter(x => x.id !== temp.id), r.user_message, r.message])
      if (r.notice) setNotice(r.notice)
      loadConvs()
    } catch (e) {
      setMessages(m => m.filter(x => x.id !== temp.id)); setInput(msg)
      toast('error', 'Coach unavailable', (e as Error).message)
    } finally { setSending(false); taRef.current?.focus() }
  }

  const saveMsg = async (m: ChatMessage) => {
    const prev = messages[messages.findIndex(x => x.id === m.id) - 1]
    try { await coachApi.save((prev?.content || 'Coach recommendation').slice(0, 150), m.content.replace(/\n---\n[\s\S]*$/, '').slice(0, 3900)); toast('success', 'Saved to dashboard') }
    catch (e) { toast('error', 'Save failed', (e as Error).message) }
  }

  const providerBadge = status && (status.is_real_llm
    ? <Badge tone="lime"><span className="h-1.5 w-1.5 rounded-full bg-lime" />{status.active_provider === 'gemini' ? 'Gemini' : 'Groq'} {status.model}</Badge>
    : <Badge tone="amber">Demo answers</Badge>)

  const History_ = (
    <div className="flex h-full flex-col">
      <div className="p-3"><Button full variant="secondary" onClick={fresh} icon={<MessageSquarePlus className="h-4 w-4" />}>New conversation</Button></div>
      <p className="px-4 pb-2 pt-1 text-[13px] font-semibold text-fg-muted">Past conversations</p>
      <div className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
        {convs.length === 0 && <p className="px-3 py-2 text-xs text-fg-dim">Your conversations will appear here.</p>}
        {convs.map(c => (
          <div key={c.id} className={clsx('group flex items-center gap-1 rounded-xl py-1 pl-3 pr-1 text-sm transition lg:py-2 lg:pr-3 lg:text-[13px]', c.id === convId ? 'bg-white/[0.06] text-fg' : 'text-fg-muted hover:bg-white/[0.03] hover:text-fg')}>
            <button className="min-h-10 min-w-0 flex-1 truncate text-left lg:min-h-0" onClick={() => open(c.id)}>{c.title}</button>
            <button aria-label="Delete conversation" onClick={() => remove(c.id)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-dim transition hover:text-coral focus:opacity-100 lg:h-7 lg:w-7 [@media(hover:hover)]:lg:opacity-0 [@media(hover:hover)]:lg:group-hover:opacity-100"><Trash2 className="h-4 w-4 lg:h-3.5 lg:w-3.5" /></button>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <div ref={shellRef} style={fill ? { height: fill } : undefined} className="-mx-4 flex h-[calc(100dvh-4rem-5.5rem)] sm:-mx-6 lg:mx-0 lg:!h-[calc(100dvh-4rem-2.5rem)] lg:gap-4">
      <aside className="hidden w-64 shrink-0 overflow-hidden rounded-2xl border border-line bg-ink-900 lg:block">{History_}</aside>
      {historyOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setHistoryOpen(false)} />
          <div role="dialog" aria-modal="true" aria-label="Past conversations" className="absolute inset-y-0 right-0 w-[min(290px,85vw)] animate-fade-in border-l border-line bg-ink-900">
            <button onClick={() => setHistoryOpen(false)} className="absolute right-2 top-[calc(env(safe-area-inset-top)+0.5rem)] z-10 flex h-11 w-11 items-center justify-center rounded-xl text-fg-muted" aria-label="Close history"><X className="h-5 w-5" /></button>
            <div className="h-full pb-[env(safe-area-inset-bottom)] pt-[calc(env(safe-area-inset-top)+3.5rem)]">{History_}</div>
          </div>
        </div>
      )}

      <section className="flex min-w-0 flex-1 flex-col overflow-hidden border-line bg-ink-900/40 lg:rounded-2xl lg:border">
        <header className="flex items-center gap-3 border-b border-line-soft px-4 py-3 sm:px-5">
          <CoachAvatar />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">Your coach</p>
            <p className="hidden truncate text-xs text-fg-dim sm:block">Checks your profile and logs before it answers</p>
          </div>
          <div className="relative">
            <Languages className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-dim" aria-hidden />
            <select aria-label="Language the coach replies in" value={lang} onChange={e => setLang(e.target.value as CoachLanguage)}
              className="h-11 appearance-none rounded-lg border border-line bg-ink-900 pl-8 pr-3 text-base text-fg focus:border-lime/60 focus:outline-none sm:h-9 sm:text-[13px]">
              {COACH_LANGUAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="hidden sm:block">{providerBadge}</div>
          <IconButton label="Conversation history" className="lg:hidden" onClick={() => setHistoryOpen(true)}><History className="h-4 w-4" /></IconButton>
          <IconButton label="New conversation" onClick={fresh}><MessageSquarePlus className="h-4 w-4" /></IconButton>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-5">
            {status && !status.is_real_llm && messages.length === 0 && (
              <Notice tone="demo" icon={<Info className="h-4 w-4" />}><strong>Demo mode.</strong> No AI model is connected here, so answers come from FitAI's own rules. They still use your real numbers.</Notice>
            )}
            {loadingConv && <div className="space-y-4"><Skeleton className="ml-auto h-12 w-2/3" /><Skeleton className="h-40 w-4/5" /></div>}
            {!loadingConv && messages.length === 0 && (
              <div className="animate-fade-up">
                <div className="pt-2 sm:pt-6">
                  <h1 className="font-display text-[40px] font-extrabold uppercase leading-[.92] tracking-[.01em] sm:text-[52px]">What do you want to work on?</h1>
                  <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-fg-muted">Ask about your calories, a stalled weight, today's session or what to eat. I'll look at your logs first and show which numbers I used.</p>
                </div>
                <p className="mt-8 text-[13px] font-semibold text-fg-muted">Try one of these</p>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {suggestions.map(s => { const I = suggestionIcon(s); return (
                    <button key={s} onClick={() => send(s)} className="group flex items-center gap-3 rounded-xl border border-line bg-ink-850 px-4 py-3.5 text-left text-[14px] text-fg/85 transition-colors hover:border-lime/40 hover:text-fg">
                      <I className="h-4 w-4 shrink-0 text-fg-dim transition-colors group-hover:text-lime" aria-hidden />
                      <span className="flex-1">{s}</span><ArrowUp className="h-3.5 w-3.5 shrink-0 rotate-45 text-fg-dim transition group-hover:text-lime" />
                    </button>) })}
                </div>
              </div>
            )}
            {messages.map(m => m.role === 'user' ? (
              <div key={m.id} className="flex animate-fade-up justify-end">
                <div className={clsx('max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-md bg-lime/[0.12] px-4 py-2.5 text-[14.5px] text-fg ring-1 ring-lime/20', m.pending && 'opacity-70')}>{m.content}</div>
              </div>
            ) : (
              <div key={m.id} className="flex animate-fade-up gap-3">
                <CoachAvatar />
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="rounded-2xl rounded-tl-md border border-line bg-ink-800 px-4 py-3.5">
                    <div className="prose-chat"><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown></div>
                  </div>
                  {m.cards.length > 0 && <div className="grid gap-3">{m.cards.filter(c => c.type !== 'profile').map((c, i) => <CoachCard key={i} card={c} units={units} />)}</div>}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {m.tools_used.length > 0 && <span className="mr-1 flex items-center gap-1 text-[11px] text-fg-dim"><Wrench className="h-3 w-3" />Checked:</span>}
                    {m.tools_used.map(t => <Badge key={t}>{TOOL_LABEL[t] ?? t}</Badge>)}
                    <span className="ml-auto flex items-center gap-1">
                      {m.provider && <span className="mr-1 text-[11px] text-fg-dim">{m.provider.startsWith('mock') ? 'Demo answer' : m.provider.split(':')[1] ?? m.provider}</span>}
                      <IconButton label="Copy" className="h-7 w-7" onClick={() => { navigator.clipboard?.writeText(m.content); toast('success', 'Copied') }}><Copy className="h-3.5 w-3.5" /></IconButton>
                      <IconButton label="Save to dashboard" className="h-7 w-7" onClick={() => saveMsg(m)}><Bookmark className="h-3.5 w-3.5" /></IconButton>
                    </span>
                  </div>
                </div>
              </div>
            ))}
            {sending && <Typing />}
            {notice && <Notice tone="warn">{notice}</Notice>}
            <div ref={endRef} />
          </div>
        </div>

        <div className="border-t border-line-soft bg-ink-950/60 px-3 py-2.5 backdrop-blur sm:px-6 sm:py-3">
          <div className="mx-auto max-w-3xl">
            {messages.length > 0 && messages.length < 6 && !sending && (
              <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
                {suggestions.slice(0, 5).map(s => <button key={s} onClick={() => send(s)} className="min-h-9 shrink-0 rounded-full border border-line px-3.5 py-2 text-[13px] text-fg-muted transition hover:border-lime/40 hover:text-fg sm:min-h-0 sm:px-3 sm:py-1 sm:text-xs">{s}</button>)}
              </div>
            )}
            <form onSubmit={e => { e.preventDefault(); send() }} className="flex items-end gap-2 rounded-2xl border border-line bg-ink-850 p-2 transition focus-within:border-lime/50 focus-within:ring-2 focus-within:ring-lime/10">
              <textarea ref={taRef} value={input} rows={1} maxLength={2000} placeholder={phone ? 'Ask your coach…' : 'Ask about calories, workouts, progress…'} aria-label="Message the coach"
                onChange={e => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(160, e.target.scrollHeight) + 'px' }}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !touch) { e.preventDefault(); send() } }}
                className="max-h-40 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 text-base text-fg sm:min-h-[40px] sm:py-2 sm:text-[14.5px] placeholder:text-fg-dim focus:outline-none" />
              <Button type="submit" size="md" className="!h-11 !w-11 shrink-0 !px-0 sm:!h-10 sm:!w-10" disabled={!input.trim()} loading={sending} aria-label="Send">{!sending && <ArrowUp className="h-4 w-4" />}</Button>
            </form>
            <p className={clsx('mt-2 items-center justify-center gap-1.5 text-center text-[11px] text-fg-dim', kb ? 'hidden' : 'flex')}><Bot className="hidden h-3 w-3 shrink-0 sm:block" />General fitness guidance, not medical advice. Numbers come from FitAI's calculators and your logs.</p>
          </div>
        </div>
      </section>
    </div>
  )
}
