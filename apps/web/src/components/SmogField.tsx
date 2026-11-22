"use client";

import { useEffect, useRef } from "react";

interface Puff {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
}
interface Mote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
}

/** Living smog. `density` (0-1) eases smoothly, so a better choice visibly clears the air. */
export function SmogField({ density, className = "" }: { density: number; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const target = useRef(density);
  target.current = density;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0,
      height = 0,
      frame = 0,
      visible = true;
    let current = target.current;
    let puffs: Puff[] = [];
    let motes: Mote[] = [];
    const readHaze = () =>
      getComputedStyle(document.documentElement).getPropertyValue("--haze").trim().split(/\s+/).join(",");
    let haze = readHaze();
    const updateHaze = () => {
      haze = readHaze();
    };
    const themeObserver = new MutationObserver(updateHaze);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
    colorScheme.addEventListener("change", updateHaze);

    const seed = () => {
      const scale = Math.max(0.55, Math.min(1, width / 1200));
      puffs = Array.from({ length: Math.round(26 * scale) }, () => ({
        x: Math.random() * width,
        y: height * (0.15 + Math.random() * 0.95),
        r: (150 + Math.random() * 240) * (0.6 + scale * 0.5),
        vx: (0.06 + Math.random() * 0.16) * (Math.random() > 0.3 ? 1 : -1),
        vy: (Math.random() - 0.5) * 0.03,
        alpha: 0.05 + Math.random() * 0.09,
        phase: Math.random() * Math.PI * 2,
      }));
      motes = Array.from({ length: Math.round(150 * scale) }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.5 + Math.random() * 1.5,
        vx: 0.05 + Math.random() * 0.25,
        vy: -0.05 - Math.random() * 0.12,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      const box = canvas.getBoundingClientRect();
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      seed();
    };

    const draw = (time: number) => {
      current += (target.current - current) * (reduced ? 1 : 0.035);
      context.clearRect(0, 0, width, height);

      const veil = context.createLinearGradient(0, 0, 0, height);
      veil.addColorStop(0, `rgba(${haze},${0.03 + current * 0.1})`);
      veil.addColorStop(1, `rgba(${haze},${0.1 + current * 0.5})`);
      context.fillStyle = veil;
      context.fillRect(0, 0, width, height);

      for (const puff of puffs) {
        if (!reduced) {
          puff.x += puff.vx * (0.6 + current);
          puff.y += puff.vy + Math.sin(time / 5000 + puff.phase) * 0.05;
          if (puff.x - puff.r > width) puff.x = -puff.r;
          if (puff.x + puff.r < 0) puff.x = width + puff.r;
        }
        const gradient = context.createRadialGradient(puff.x, puff.y, 0, puff.x, puff.y, puff.r);
        const alpha = puff.alpha * current * 2.2;
        gradient.addColorStop(0, `rgba(${haze},${alpha})`);
        gradient.addColorStop(1, `rgba(${haze},0)`);
        context.fillStyle = gradient;
        context.fillRect(puff.x - puff.r, puff.y - puff.r, puff.r * 2, puff.r * 2);
      }

      const count = Math.floor(motes.length * current);
      context.fillStyle = `rgba(${haze},0.75)`;
      for (let index = 0; index < count; index++) {
        const mote = motes[index];
        if (!reduced) {
          mote.x += mote.vx;
          mote.y += mote.vy + Math.sin(time / 1400 + mote.phase) * 0.12;
          if (mote.x > width) mote.x = 0;
          if (mote.y < 0) mote.y = height;
        }
        context.beginPath();
        context.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
        context.fill();
      }
      if (visible) frame = requestAnimationFrame(draw);
    };

    resize();
    frame = requestAnimationFrame(draw);
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const intersection = new IntersectionObserver(([entry]) => {
      const wasVisible = visible;
      visible = entry.isIntersecting;
      if (visible && !wasVisible) frame = requestAnimationFrame(draw);
    });
    intersection.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersection.disconnect();
      themeObserver.disconnect();
      colorScheme.removeEventListener("change", updateHaze);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
