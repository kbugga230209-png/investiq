/**
 * InvestIQ SFX engine — Web Audio API, zero audio files, zero dependencies.
 *
 * Design rules (per product spec):
 *  - Sound is OPTIONAL, disabled by default, never autoplayed.
 *  - A gesture (user interaction) is required before any sound can play.
 *  - Controlled through Settings; persisted in localStorage.
 *  - Respects prefers-reduced-motion? No — but respects the user's explicit
 *    sound preference above all else.
 *
 * Each cue is synthesised: short, subtle, professional UI feedback.
 */

export type SoundCue =
  | "tick" // light hover / navigation feedback
  | "click" // button press
  | "correct" // quiz answer correct
  | "incorrect" // quiz answer incorrect
  | "success" // lesson / action completed
  | "achievement" // achievement unlocked
  | "coin" // reward coins earned
  | "trade" // transaction confirmed
  | "notify"; // generic notification

const STORAGE_KEY = "investiq.sound.enabled";

let ctx: AudioContext | null = null;
let enabled = false; // disabled by default — opt-in only
let hydrated = false;

/** External-store subscribers (React useSyncExternalStore). */
const listeners = new Set<() => void>();

/** Subscribe to sound-preference changes. Returns an unsubscribe function. */
export function subscribeSoundEnabled(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function notifyListeners(): void {
  for (const cb of listeners) cb();
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Hydrate preference from localStorage. Safe to call repeatedly. */
export function hydrateSoundPreference(): boolean {
  if (hydrated || typeof window === "undefined") return enabled;
  try {
    enabled = window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    enabled = false;
  }
  hydrated = true;
  return enabled;
}

export function isSoundEnabled(): boolean {
  return hydrated ? enabled : hydrateSoundPreference();
}

export function setSoundEnabled(value: boolean): void {
  enabled = value;
  hydrated = true;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    /* storage unavailable — preference stays session-only */
  }
  if (value) {
    // Warm up the AudioContext inside the user's click gesture
    getAudioContext();
  }
  notifyListeners();
}

interface ToneSpec {
  freq: number;
  duration: number;
  delay?: number;
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
}

function playTones(specs: ToneSpec[]): void {
  if (!isSoundEnabled()) return;
  const audio = getAudioContext();
  if (!audio) return;
  const now = audio.currentTime;

  for (const spec of specs) {
    const start = now + (spec.delay ?? 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const peak = spec.gain ?? 0.16;

    osc.type = spec.type ?? "sine";
    osc.frequency.setValueAtTime(spec.freq, start);
    if (spec.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(
        spec.slideTo,
        start + spec.duration,
      );
    }

    // Soft attack / exponential decay — no clicks
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + spec.duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(start);
    osc.stop(start + spec.duration + 0.02);
  }
}

/** Play a UI sound cue. No-op when sound is disabled. */
export function playSound(cue: SoundCue): void {
  if (!isSoundEnabled()) return;

  switch (cue) {
    case "tick":
      playTones([{ freq: 1150, duration: 0.045, type: "sine", gain: 0.05 }]);
      break;
    case "click":
      playTones([
        { freq: 680, duration: 0.06, type: "triangle", gain: 0.09 },
        { freq: 980, duration: 0.05, delay: 0.03, type: "sine", gain: 0.06 },
      ]);
      break;
    case "correct":
      playTones([
        { freq: 660, duration: 0.12, type: "sine", gain: 0.14 },
        { freq: 880, duration: 0.18, delay: 0.09, type: "sine", gain: 0.14 },
      ]);
      break;
    case "incorrect":
      playTones([
        { freq: 340, duration: 0.14, type: "triangle", gain: 0.11 },
        { freq: 260, duration: 0.2, delay: 0.1, type: "triangle", gain: 0.1 },
      ]);
      break;
    case "success":
      playTones([
        { freq: 523.25, duration: 0.14, type: "sine", gain: 0.13 },
        { freq: 659.25, duration: 0.14, delay: 0.1, type: "sine", gain: 0.13 },
        { freq: 783.99, duration: 0.26, delay: 0.2, type: "sine", gain: 0.13 },
      ]);
      break;
    case "achievement":
      playTones([
        { freq: 587.33, duration: 0.12, type: "triangle", gain: 0.13 },
        { freq: 739.99, duration: 0.12, delay: 0.09, type: "triangle", gain: 0.13 },
        { freq: 880, duration: 0.14, delay: 0.18, type: "triangle", gain: 0.13 },
        { freq: 1174.66, duration: 0.34, delay: 0.3, type: "sine", gain: 0.14 },
      ]);
      break;
    case "coin":
      playTones([
        { freq: 987.77, duration: 0.08, type: "square", gain: 0.06 },
        { freq: 1318.51, duration: 0.2, delay: 0.07, type: "square", gain: 0.06 },
      ]);
      break;
    case "trade":
      playTones([
        { freq: 420, duration: 0.09, type: "triangle", gain: 0.12 },
        { freq: 620, duration: 0.1, delay: 0.07, type: "triangle", gain: 0.12 },
        { freq: 840, duration: 0.2, delay: 0.15, type: "sine", gain: 0.12 },
      ]);
      break;
    case "notify":
      playTones([
        { freq: 880, duration: 0.1, type: "sine", gain: 0.1 },
        { freq: 1100, duration: 0.16, delay: 0.09, type: "sine", gain: 0.1 },
      ]);
      break;
  }
}
