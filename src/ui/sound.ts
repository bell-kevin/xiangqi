/**
 * Small synthesized sounds: the click of a wooden piece, a heavier knock for
 * a capture and a two-note chime for check. Made with the Web Audio API, so
 * there are no audio files to download.
 */
let context: AudioContext | null = null;

const audio = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!context) context = new Ctor();
  if (context.state === 'suspended') void context.resume();
  return context;
};

/** A short filtered noise burst, which sounds like wood on wood. */
const knock = (ctx: AudioContext, when: number, frequency: number, gain: number, length: number) => {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 4);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = 2.5;
  const volume = ctx.createGain();
  volume.gain.value = gain;
  source.connect(filter).connect(volume).connect(ctx.destination);
  source.start(when);
};

const tone = (ctx: AudioContext, when: number, frequency: number, length: number) => {
  const oscillator = ctx.createOscillator();
  oscillator.type = 'triangle';
  oscillator.frequency.value = frequency;
  const volume = ctx.createGain();
  volume.gain.setValueAtTime(0.0001, when);
  volume.gain.exponentialRampToValueAtTime(0.12, when + 0.02);
  volume.gain.exponentialRampToValueAtTime(0.0001, when + length);
  oscillator.connect(volume).connect(ctx.destination);
  oscillator.start(when);
  oscillator.stop(when + length + 0.05);
};

export type SoundKind = 'move' | 'capture' | 'check' | 'end';

export const playSound = (kind: SoundKind): void => {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime + 0.01;
  switch (kind) {
    case 'move':
      knock(ctx, now, 1800, 0.9, 0.07);
      break;
    case 'capture':
      knock(ctx, now, 1100, 1.2, 0.12);
      knock(ctx, now + 0.05, 2200, 0.6, 0.06);
      break;
    case 'check':
      knock(ctx, now, 1800, 0.9, 0.07);
      tone(ctx, now + 0.05, 880, 0.18);
      tone(ctx, now + 0.17, 1175, 0.25);
      break;
    case 'end':
      tone(ctx, now, 659, 0.25);
      tone(ctx, now + 0.18, 784, 0.25);
      tone(ctx, now + 0.36, 1047, 0.5);
      break;
  }
};

/** A light tap on phones that support it. */
export const buzz = (ms = 12): void => {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(ms);
};
