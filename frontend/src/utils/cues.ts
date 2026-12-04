/** Spoken cues (the browser's own text-to-speech, free and offline) and short beeps, for the interval timer. */

let ctx: AudioContext | null = null
let voice: SpeechSynthesisVoice | null = null

function pickVoice() {
  const all = window.speechSynthesis?.getVoices() ?? []
  voice = all.find(v => v.lang === 'en-IN') ?? all.find(v => v.lang.startsWith('en-') && v.localService) ?? all.find(v => v.lang.startsWith('en')) ?? null
}

/** Call from a tap: phones only allow sound and speech that starts from a user action. */
export function unlockCues() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (AC && !ctx) ctx = new AC()
    void ctx?.resume()
  } catch { /* no audio */ }
  try {
    const ss = window.speechSynthesis
    if (ss) {
      pickVoice()
      ss.onvoiceschanged = pickVoice
      const u = new SpeechSynthesisUtterance(' ')
      u.volume = 0
      ss.speak(u)
    }
  } catch { /* speech unavailable: beeps still work, and the timer must start regardless */ }
}

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export function speak(text: string) {
  try {
    const ss = window.speechSynthesis
    if (!ss || !text) return
    ss.cancel()  // never queue behind an old cue: late words are worse than none
    const u = new SpeechSynthesisUtterance(text)
    if (voice) u.voice = voice
    u.lang = voice?.lang ?? 'en-IN'
    u.rate = 1.05
    ss.speak(u)
  } catch { /* a speech engine error must never stop the timer */ }
}

export function stopSpeaking() { try { window.speechSynthesis?.cancel() } catch { /* ignore */ } }

export function beep(long = false) {
  if (!ctx) return
  try {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime, d = long ? 0.35 : 0.12
    o.type = 'sine'; o.frequency.value = long ? 1320 : 880
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d + 0.02)
  } catch { /* audio blocked */ }
}

export const buzz = (pattern: number | number[]) => { try { navigator.vibrate?.(pattern) } catch { /* not supported */ } }
