import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  speed: number;
  hue: 'rose' | 'amber' | 'pearl' | 'emerald';
}

interface AmbientParticlesProps {
  bloomProgress: number;
}

const COLOR_MAP: Record<Particle['hue'], string> = {
  rose: '244, 114, 182',
  amber: '251, 191, 36',
  pearl: '255, 245, 247',
  emerald: '110, 231, 183',
};

function createGlowSprite(rgb: string): HTMLCanvasElement {
  const size = 40;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d')!;
  const half = size / 2;
  const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, `rgba(${rgb}, 1)`);
  grad.addColorStop(0.4, `rgba(${rgb}, 0.35)`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

export const AmbientParticles = React.memo(function AmbientParticles({
  bloomProgress,
}: AmbientParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(bloomProgress);
  progressRef.current = bloomProgress;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const sprites: Record<Particle['hue'], HTMLCanvasElement> = {
      rose: createGlowSprite(COLOR_MAP.rose),
      amber: createGlowSprite(COLOR_MAP.amber),
      pearl: createGlowSprite(COLOR_MAP.pearl),
      emerald: createGlowSprite(COLOR_MAP.emerald),
    };

    const count = Math.min(64, Math.max(32, Math.floor((width * height) / 26000)));
    const hues: Particle['hue'][] = ['pearl', 'rose', 'amber', 'pearl', 'rose', 'emerald'];

    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.16,
      vy: -0.12 - Math.random() * 0.24,
      radius: 0.9 + Math.random() * 2.1,
      baseAlpha: 0.15 + Math.random() * 0.42,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 1.1,
      hue: hues[i % hues.length],
    }));

    const pointer = { x: -9999, y: -9999 };
    const handlePointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    const startTime = performance.now();

    const render = (now: number) => {
      const t = (now - startTime) * 0.001;
      ctx.clearRect(0, 0, width, height);

      const bloomBoost = 0.55 + progressRef.current * 0.65;

      for (const p of particles) {
        if (!prefersReducedMotion) {
          p.x += p.vx + Math.sin(t * 0.5 + p.phase) * 0.12;
          p.y += p.vy;

          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 120 && dist > 1) {
            const force = ((120 - dist) / 120) * 0.35;
            p.x += (dx / dist) * force;
            p.y += (dy / dist) * force;
          }

          if (p.y < -20) {
            p.y = height + 20;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;
        }

        const twinkle = 0.55 + 0.45 * Math.sin(t * p.speed + p.phase);
        const alpha = Math.min(0.82, p.baseAlpha * twinkle * bloomBoost);
        const r = p.radius * 4.2;

        ctx.globalAlpha = alpha;
        ctx.drawImage(sprites[p.hue], p.x - r, p.y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
});
