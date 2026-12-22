type Props = Record<string, unknown>
/** Makes an element. Text always goes in as text, so nothing a player types can become HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: (Node | string | null | false | undefined)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (k in e && k !== 'list') (e as unknown as Props)[k] = v; else e.setAttribute(k, String(v))
  e.append(...kids.filter((k): k is Node | string => k !== null && k !== false && k !== undefined)); return e
}
export const root = document.getElementById('ui')!

let ac: AudioContext | null = null
/** Tiny synthesised sounds: [frequency, start, length] in Hz and seconds. */
export function beep(notes: [number, number, number][], type: OscillatorType = 'sine', gain = 0.05) {
  try {
    ac ??= new AudioContext(); void ac.resume()
    for (const [f, at, len] of notes) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len) }
  } catch { /* sound is optional */ }
}
let hum: GainNode | null = null
/** Low rumble of wheels on a track, 0 to 1. */
export function rumble(level: number) {
  try {
    if (!hum) { if (!level) return; ac ??= new AudioContext(); const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); let v = 0; for (let i = 0; i < d.length; i++) { v = v * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = v } const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = b; s.loop = true; f.type = 'lowpass'; f.frequency.value = 240; hum = ac.createGain(); hum.gain.value = 0; s.connect(f).connect(hum).connect(ac.destination); s.start() }
    hum.gain.setTargetAtTime(level * 0.22, ac!.currentTime, 0.4)
  } catch { /* sound is optional */ }
}
/** Reads an announcement aloud, if the browser has a voice. */
export function speak(text: string) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en-SG'; u.rate = 0.95; u.volume = 0.7; speechSynthesis.speak(u) } catch { /* captions still show */ } }
export const sound = {
  whisper: () => beep([[520, 0, 0.12], [780, 0.08, 0.2]], 'triangle'), no: () => beep([[240, 0, 0.18], [180, 0.12, 0.25]], 'triangle'),
  buzz: () => beep([[150, 0, 0.13], [150, 0.2, 0.13]], 'square', 0.03), pop: () => beep([[640 + Math.random() * 200, 0, 0.06]], 'sine', 0.018), panic: () => beep([[660, 0, 0.18], [880, 0.2, 0.18], [660, 0.4, 0.18], [880, 0.6, 0.3]], 'triangle', 0.045),
}
