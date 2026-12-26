import { useEffect, useRef } from 'react';
import { lowPowerQuery } from './motionPreferences';

const lifetime = 1600;
const ambientLifetime = 2600;
const tau = Math.PI * 2;

type Burst = { x: number; y: number; born: number; flip: number; ambient?: boolean };
type Point = { x: number; y: number };

// Match the curved 20px lattice in flow-grid.svg.
function gridPoint(x: number, y: number, offset: number): Point {
  const wave = tau * x / 240 + tau * y / 320;
  return {
    x: x + 13 * Math.sin(tau * y / 320) + 5 * Math.sin(wave),
    y: y + 8 * Math.sin(wave) - offset,
  };
}

function nearestNode(x: number, y: number, offset: number): Point {
  const column = Math.round(x / 20) * 20;
  const row = Math.round((y + offset) / 20) * 20;
  let nearest = { x: column, y: row };
  let distance = Infinity;
  for (let dx = -20; dx <= 20; dx += 20) {
    for (let dy = -20; dy <= 20; dy += 20) {
      const node = { x: column + dx, y: row + dy };
      const point = gridPoint(node.x, node.y, offset);
      const d = Math.hypot(point.x - x, point.y - y);
      if (d < distance) {
        nearest = node;
        distance = d;
      }
    }
  }
  return nearest;
}

export function CursorGrid({ ambient = false }: { ambient?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !host || !ctx) return;

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const forced = matchMedia('(forced-colors: active)');
    const lowPower = matchMedia(lowPowerQuery);
    let bursts: Burst[] = [];
    let frame = 0;
    let drawTimer: ReturnType<typeof setTimeout> | undefined;
    let lastX = -Infinity;
    let lastY = -Infinity;
    let lastTime = 0;
    let flow: Animation | undefined;
    let width = 0;
    let height = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = false;
    const initialRect = host.getBoundingClientRect();
    let inView = initialRect.bottom > -160 && initialRect.top < innerHeight + 160;

    function resize() {
      if (!canvas || !ctx || !host || !active) return;
      const rect = host.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      const scale = lowPower.matches ? 1 : Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }

    function flowOffset() {
      if (lowPower.matches) {
        if (!flow || flow.playState === 'idle') {
          flow = document.getAnimations().find(
            (a) => a instanceof CSSAnimation && a.animationName === 'mobile-grid-drift',
          );
        }
        const phase = Number(flow?.currentTime || 0) % 8000;
        return phase * 320 / 8000 - (host?.getBoundingClientRect().top ?? 0);
      }
      if (!flow || flow.playState === 'idle') {
        flow = document.getAnimations().find(
          (a) => a instanceof CSSAnimation && a.animationName === 'flow-grid-up',
        );
      }
      return Number(flow?.currentTime || 0) * 320 / 10000;
    }

    function draw(now: number) {
      frame = 0;
      if (!canvas || !ctx || !host) return;
      ctx.clearRect(0, 0, width, height);
      if (!active || reduced.matches || forced.matches) {
        bursts = [];
        return;
      }
      const rect = host.getBoundingClientRect();
      const offset = flowOffset();
      const local = (x: number, y: number) => {
        const p = gridPoint(x, y, offset);
        return { x: p.x - rect.left, y: p.y - rect.top };
      };
      bursts = bursts.filter((b) => now - b.born < (b.ambient ? ambientLifetime : lifetime));
      for (const b of bursts) {
        const age = Math.max(0, (now - b.born) / (b.ambient ? ambientLifetime : lifetime));
        const alpha = b.ambient ? Math.sin(Math.PI * age) * 0.38 : Math.min(1, (1 - age) * 2);
        const origin = local(b.x, b.y);
        ctx.save();
        ctx.globalAlpha = alpha;
        const glow = ctx.createRadialGradient(origin.x, origin.y, 1, origin.x, origin.y, 14);
        glow.addColorStop(0, 'rgba(157, 75, 223, 0.55)');
        glow.addColorStop(1, 'rgba(157, 75, 223, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(origin.x - 14, origin.y - 14, 28, 28);
        ctx.fillStyle = '#a35bdb';
        ctx.shadowColor = '#9c4bdf';
        ctx.shadowBlur = lowPower.matches ? 0 : 12;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, 3.5, 0, tau);
        ctx.fill();

        for (const direction of b.ambient ? [b.flip] : [-1, 1]) {
          // A branch first follows a vertical edge, then travels horizontally.
          for (const branch of b.ambient ? [0] : [0, 1]) {
            const progress = Math.max(0, age * (b.ambient ? 5 : 9) - branch * 0.7);
            if (!progress) continue;
            const tail = Math.max(0, progress - (b.ambient ? 2.5 : 3));
            const pointAt = (t: number) => {
              const rise = branch ? Math.min(t, 1) * 20 * b.flip : 0;
              const run = branch ? Math.max(0, t - 1) : t;
              return local(b.x + direction * run * 20, b.y + rise);
            };
            const start = pointAt(tail);
            const end = pointAt(progress);
            if (Math.hypot(end.x - start.x, end.y - start.y) < 0.1) continue;
            const gradient = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
            gradient.addColorStop(0, 'rgba(145, 67, 196, 0)');
            gradient.addColorStop(0.65, 'rgba(153, 71, 212, 0.8)');
            gradient.addColorStop(1, '#b477ed');
            ctx.strokeStyle = gradient;
            ctx.lineWidth = b.ambient ? 1.6 : 2.2;
            ctx.shadowBlur = lowPower.matches ? 0 : b.ambient ? 7 : 10;
            ctx.beginPath();
            ctx.moveTo(start.x, start.y);
            const step = lowPower.matches ? 0.25 : 0.1;
            for (let t = tail + step; t < progress; t += step) {
              const p = pointAt(t);
              ctx.lineTo(p.x, p.y);
            }
            ctx.lineTo(end.x, end.y);
            ctx.stroke();
            ctx.fillStyle = '#b477ed';
            ctx.beginPath();
            ctx.arc(end.x, end.y, 2, 0, tau);
            ctx.fill();
          }
        }
        ctx.restore();
      }
      if (bursts.length) requestDraw();
    }

    function requestDraw() {
      if (!active || frame || drawTimer) return;
      if (lowPower.matches) {
        drawTimer = setTimeout(() => {
          drawTimer = undefined;
          frame = requestAnimationFrame(draw);
        }, 40);
      } else {
        frame = requestAnimationFrame(draw);
      }
    }

    function move(event: PointerEvent) {
      if (!active || event.pointerType === 'touch' || !host) return;
      const now = performance.now();
      if (now - lastTime < 65 || Math.hypot(event.clientX - lastX, event.clientY - lastY) < 19) return;
      lastX = event.clientX;
      lastY = event.clientY;
      lastTime = now;
      const node = nearestNode(event.clientX, event.clientY, flowOffset());
      bursts.push({ ...node, born: now, flip: bursts.length % 2 ? 1 : -1 });
      if (bursts.filter((b) => !b.ambient).length > 8) {
        const oldest = bursts.findIndex((b) => !b.ambient);
        bursts.splice(oldest, 1);
      }
      requestDraw();
    }

    function pulse() {
      timer = undefined;
      if (!host || !active) return;
      if (!document.hidden) {
        const rect = host.getBoundingClientRect();
        const top = Math.max(0, rect.top) + 24;
        const bottom = Math.min(innerHeight, rect.bottom) - 24;
        const left = Math.max(0, rect.left) + 30;
        const right = Math.min(innerWidth, rect.right) - 30;
        const limit = lowPower.matches ? 3 : 12;
        if (bottom > top && right > left && bursts.filter((b) => b.ambient).length < limit) {
          let x = left + Math.random() * (right - left);
          let y = top + Math.random() * (bottom - top);
          // Favor visible grid areas around the search box.
          const form = host.querySelector('form')?.getBoundingClientRect();
          for (let attempt = 0; attempt < 5 && form && x >= form.left && x <= form.right && y >= form.top && y <= form.bottom; attempt++) {
            x = left + Math.random() * (right - left);
            y = top + Math.random() * (bottom - top);
          }
          const node = nearestNode(x, y, flowOffset());
          bursts.push({ ...node, born: performance.now(), flip: Math.random() < 0.5 ? -1 : 1, ambient: true });
          requestDraw();
        }
      }
      schedulePulse();
    }

    function schedulePulse() {
      if (!ambient || !active || timer) return;
      timer = setTimeout(pulse, lowPower.matches ? 900 + Math.random() * 400 : 240 + Math.random() * 180);
    }

    function syncActivity() {
      const next = inView && !document.hidden && !reduced.matches && !forced.matches &&
        (ambient || !lowPower.matches);
      if (next === active) return;
      active = next;
      if (active) {
        resize();
        schedulePulse();
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
        if (drawTimer) clearTimeout(drawTimer);
        drawTimer = undefined;
        if (timer) clearTimeout(timer);
        timer = undefined;
        bursts = [];
        if (canvas) {
          canvas.width = 1;
          canvas.height = 1;
        }
      }
    }

    function preferenceChanged() {
      syncActivity();
      if (active) resize();
    }

    syncActivity();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncActivity();
    }, { rootMargin: '160px' });
    visibility.observe(host);
    host.addEventListener('pointermove', move);
    document.addEventListener('visibilitychange', syncActivity);
    reduced.addEventListener('change', preferenceChanged);
    forced.addEventListener('change', preferenceChanged);
    lowPower.addEventListener('change', preferenceChanged);
    return () => {
      host.removeEventListener('pointermove', move);
      observer.disconnect();
      visibility.disconnect();
      document.removeEventListener('visibilitychange', syncActivity);
      reduced.removeEventListener('change', preferenceChanged);
      forced.removeEventListener('change', preferenceChanged);
      lowPower.removeEventListener('change', preferenceChanged);
      cancelAnimationFrame(frame);
      if (drawTimer) clearTimeout(drawTimer);
      if (timer) clearTimeout(timer);
    };
  }, [ambient]);

  return <canvas ref={canvasRef} className="cursor-grid" aria-hidden="true" />;
}
