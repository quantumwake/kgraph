/**
 * tween — one eased animation on requestAnimationFrame. `onFrame` gets the
 * eased progress (0 → 1); the last frame is always exactly 1. Returns a
 * cancel function. Without rAF (SSR, tests) it jumps straight to the end.
 */
export const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function tween(duration: number, onFrame: (k: number) => void, onDone?: () => void): () => void {
    if (duration <= 0 || typeof requestAnimationFrame === 'undefined') {
        onFrame(1);
        onDone?.();
        return () => {};
    }
    let raf = 0;
    let start: number | null = null;
    const step = (now: number) => {
        start ??= now;
        const t = Math.min(1, (now - start) / duration);
        onFrame(easeInOutCubic(t));
        if (t < 1) raf = requestAnimationFrame(step);
        else onDone?.();
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
}

export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
