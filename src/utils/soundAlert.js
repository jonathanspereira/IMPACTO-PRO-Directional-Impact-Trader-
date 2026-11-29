/**
 * Alerta sonoro via Web Audio API:
 * 2 bipes; 880 Hz para compra, 440 Hz para venda.
 */
export function playSignalSound(direction = 'buy') {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const freq = direction === 'sell' ? 440 : 880;
    const beepOffsets = [0, 0.22];

    beepOffsets.forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + offset);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.17);
    });

    setTimeout(() => {
      ctx.close?.().catch(() => {});
    }, 800);
  } catch {
    // Ignore browser autoplay restriction errors
  }
}
