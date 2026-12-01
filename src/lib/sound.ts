// Timer alarm: a short clock-like chime made with the Web Audio API (no audio file to load).

const SOUND_KEY = 'hde:sound'

export function soundEnabled() {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off'
  } catch {
    return true
  }
}

export function setSoundEnabled(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off')
  } catch {
    // Storage unavailable: the choice lasts only for this page
  }
}

let context: AudioContext | null = null

/** Browsers only allow audio after a user gesture: call this from a click */
export function unlockAudio() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    context = context ?? new Ctx()
    void context.resume()
  } catch {
    context = null
  }
}

export function playChime() {
  unlockAudio()
  const ctx = context
  if (!ctx) return
  // Two bursts of three bell strikes
  ;[0, 0.45, 0.9, 1.6, 2.05, 2.5].forEach((t, i) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = i % 3 === 2 ? 1318 : 1760
    const start = ctx.currentTime + t
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.35, start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.4)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.42)
  })
}

/** Ring at most once per session, even across pages and reloads */
export function chimeOnce(sessionId: string) {
  const key = `hde:chimed:${sessionId}`
  try {
    if (localStorage.getItem(key)) return
    localStorage.setItem(key, '1')
  } catch {
    // Without storage we may ring twice; acceptable
  }
  if (soundEnabled()) playChime()
}
