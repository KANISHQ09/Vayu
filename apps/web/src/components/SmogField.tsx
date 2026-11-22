"use client";

import { useEffect, useRef } from "react";
import { createParticles, drawSmog, readHaze, type Mote, type Puff } from "@/lib/smog";

const EASING = 0.035;
const MAX_PIXEL_RATIO = 1.5;

/** Keeps the haze colour in step with the active theme. Returns a cleanup function. */
function watchTheme(onChange: () => void) {
  const themeObserver = new MutationObserver(onChange);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
  colorScheme.addEventListener("change", onChange);
  return () => {
    themeObserver.disconnect();
    colorScheme.removeEventListener("change", onChange);
  };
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

    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = true;
    let current = target.current;
    let puffs: Puff[] = [];
    let motes: Mote[] = [];
    let haze = readHaze();
    const stopWatchingTheme = watchTheme(() => {
      haze = readHaze();
    });

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      const box = canvas.getBoundingClientRect();
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      ({ puffs, motes } = createParticles(width, height));
    };

    const draw = (time: number) => {
      current += (target.current - current) * (animate ? EASING : 1);
      drawSmog(puffs, motes, { context, width, height, haze, density: current, time, animate });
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
      stopWatchingTheme();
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
