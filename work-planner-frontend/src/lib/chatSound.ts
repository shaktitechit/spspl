const SOUND_PREF_KEY = "wp_chat_sound_enabled";

let audioCtx: AudioContext | null = null;

export function isChatSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  const raw = window.localStorage.getItem(SOUND_PREF_KEY);
  return raw === null ? true : raw === "true";
}

export function setChatSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SOUND_PREF_KEY, String(enabled));
}

/**
 * Plays a crisp, subtle two-note notification chime using Web Audio API.
 * Safe against autoplay restrictions (catches if AudioContext is suspended).
 */
export function playMessageReceivedSound(): void {
  if (typeof window === "undefined" || !isChatSoundEnabled()) return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === "suspended") {
      void audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;

    const playTone = (freq: number, startTime: number, duration: number, peakGain: number) => {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    };

    playTone(587.33, now, 0.12, 0.12); // D5
    playTone(880.0, now + 0.09, 0.18, 0.1); // A5
  } catch {
    // Ignore audio playback errors
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Starts a repeating incoming-call ringtone and returns a cleanup function to stop it.
 */
export function startIncomingRingtone(): () => void {
  if (typeof window === "undefined" || !isChatSoundEnabled()) {
    return () => {};
  }

  let stopped = false;

  const playRingBurst = () => {
    if (stopped || !isChatSoundEnabled()) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      const burst = (offset: number, freq: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = ctx.currentTime + offset;
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      };

      // Pleasant 2-pulse ring cadence
      burst(0.0, 659.25, 0.18);
      burst(0.14, 880.0, 0.22);
      burst(0.42, 659.25, 0.18);
      burst(0.56, 880.0, 0.26);
    } catch {
      // Ignore autoplay blocks
    }
  };

  playRingBurst();
  const timer = window.setInterval(playRingBurst, 2200);

  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}

/**
 * Starts a gentle outgoing ringback tone while waiting for a callee to answer.
 */
export function startOutgoingRingback(): () => void {
  if (typeof window === "undefined" || !isChatSoundEnabled()) {
    return () => {};
  }

  let stopped = false;

  const playPulse = () => {
    if (stopped || !isChatSoundEnabled()) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      const t = ctx.currentTime;
      for (const freq of [440, 480]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.04, t + 0.04);
        gain.gain.setValueAtTime(0.04, t + 0.85);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 1.0);
      }
    } catch {
      // Ignore autoplay blocks
    }
  };

  playPulse();
  const timer = window.setInterval(playPulse, 3000);

  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}
