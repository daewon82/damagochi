'use client';

import { useCallback, useRef } from 'react';

export type SoundType =
  | 'button' | 'cancel' | 'feed' | 'snack' | 'clean' | 'heal'
  | 'sleep' | 'light' | 'scold' | 'gameStart' | 'gameCorrect'
  | 'gameWrong' | 'gameWin' | 'gameOver' | 'evolve' | 'death';

export function useSound() {
  const ctxRef = useRef<AudioContext | null>(null);

  function getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!ctxRef.current) {
        const AC = window.AudioContext || (window as typeof window & { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctxRef.current = new AC();
      }
      if (ctxRef.current.state === 'suspended') ctxRef.current.resume();
      return ctxRef.current;
    } catch { return null; }
  }

  function tone(
    ctx: AudioContext, freq: number, start: number, dur: number,
    type: OscillatorType = 'square', vol = 0.18
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.start(start);
    osc.stop(start + dur + 0.01);
  }

  const play = useCallback((sound: SoundType) => {
    const ctx = getCtx();
    if (!ctx) return;
    const t = ctx.currentTime;

    const seq = (notes: [number, number][], type: OscillatorType = 'square', vol = 0.2) =>
      notes.reduce((offset, [freq, dur]) => {
        tone(ctx, freq, t + offset, dur, type, vol);
        return offset + dur;
      }, 0);

    switch (sound) {
      case 'button':
        tone(ctx, 880, t, 0.04, 'square', 0.12);
        break;

      case 'cancel':
        seq([[440, 0.05], [300, 0.08]], 'square', 0.12);
        break;

      case 'feed':
        seq([[523, 0.08], [659, 0.08], [784, 0.12]], 'square', 0.2);
        break;

      case 'snack':
        seq([[659, 0.06], [784, 0.06], [1047, 0.06], [1319, 0.1]], 'square', 0.18);
        break;

      case 'clean':
        seq([[300, 0.05], [200, 0.05], [523, 0.1], [659, 0.12]], 'square', 0.2);
        break;

      case 'heal':
        seq([[440, 0.08], [523, 0.08], [659, 0.08], [880, 0.15]], 'sine', 0.2);
        break;

      case 'sleep':
        seq([[523, 0.15], [440, 0.15], [392, 0.25]], 'sine', 0.15);
        break;

      case 'light':
        seq([[880, 0.05], [1047, 0.08]], 'square', 0.15);
        break;

      case 'scold':
        seq([[180, 0.1], [140, 0.1], [110, 0.18]], 'sawtooth', 0.28);
        break;

      case 'gameStart':
        seq([[262, 0.07], [330, 0.07], [392, 0.07], [523, 0.07], [659, 0.07], [784, 0.12]], 'square', 0.2);
        break;

      case 'gameCorrect':
        seq([[784, 0.07], [1047, 0.12]], 'square', 0.22);
        break;

      case 'gameWrong':
        seq([[200, 0.1], [150, 0.15]], 'sawtooth', 0.28);
        break;

      case 'gameWin':
        seq([[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.08], [784, 0.06], [1047, 0.06], [1319, 0.18]], 'square', 0.22);
        break;

      case 'gameOver':
        seq([[392, 0.12], [330, 0.12], [262, 0.12], [196, 0.2]], 'sawtooth', 0.22);
        break;

      case 'evolve':
        seq([[262, 0.08], [330, 0.08], [392, 0.08], [523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.18]], 'square', 0.25);
        break;

      case 'death':
        seq([[392, 0.15], [330, 0.15], [262, 0.15], [196, 0.15], [147, 0.3]], 'sine', 0.18);
        break;
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return { play };
}
