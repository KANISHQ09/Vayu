/** Particle model and canvas drawing for the animated smog background. */

export interface Puff {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
}

export interface Mote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
}

export interface SmogFrame {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  haze: string;
  density: number;
  time: number;
  animate: boolean;
}

const BASE_PUFFS = 26;
const BASE_MOTES = 150;
const FULL_SCALE_WIDTH = 1200;
const TAU = Math.PI * 2;

export function createParticles(width: number, height: number): { puffs: Puff[]; motes: Mote[] } {
  const scale = Math.max(0.55, Math.min(1, width / FULL_SCALE_WIDTH));
  const puffs = Array.from({ length: Math.round(BASE_PUFFS * scale) }, () => ({
    x: Math.random() * width,
    y: height * (0.15 + Math.random() * 0.95),
    r: (150 + Math.random() * 240) * (0.6 + scale * 0.5),
    vx: (0.06 + Math.random() * 0.16) * (Math.random() > 0.3 ? 1 : -1),
    vy: (Math.random() - 0.5) * 0.03,
    alpha: 0.05 + Math.random() * 0.09,
    phase: Math.random() * TAU,
  }));
  const motes = Array.from({ length: Math.round(BASE_MOTES * scale) }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 0.5 + Math.random() * 1.5,
    vx: 0.05 + Math.random() * 0.25,
    vy: -0.05 - Math.random() * 0.12,
    phase: Math.random() * TAU,
  }));
  return { puffs, motes };
}

export function readHaze(): string {
  return getComputedStyle(document.documentElement).getPropertyValue("--haze").trim().split(/\s+/).join(",");
}

function drawVeil({ context, width, height, haze, density }: SmogFrame) {
  const veil = context.createLinearGradient(0, 0, 0, height);
  veil.addColorStop(0, `rgba(${haze},${0.03 + density * 0.1})`);
  veil.addColorStop(1, `rgba(${haze},${0.1 + density * 0.5})`);
  context.fillStyle = veil;
  context.fillRect(0, 0, width, height);
}

function movePuff(puff: Puff, { width, density, time }: SmogFrame) {
  puff.x += puff.vx * (0.6 + density);
  puff.y += puff.vy + Math.sin(time / 5000 + puff.phase) * 0.05;
  if (puff.x - puff.r > width) puff.x = -puff.r;
  if (puff.x + puff.r < 0) puff.x = width + puff.r;
}

function drawPuffs(puffs: Puff[], frame: SmogFrame) {
  const { context, haze, density, animate } = frame;
  for (const puff of puffs) {
    if (animate) movePuff(puff, frame);
    const gradient = context.createRadialGradient(puff.x, puff.y, 0, puff.x, puff.y, puff.r);
    gradient.addColorStop(0, `rgba(${haze},${puff.alpha * density * 2.2})`);
    gradient.addColorStop(1, `rgba(${haze},0)`);
    context.fillStyle = gradient;
    context.fillRect(puff.x - puff.r, puff.y - puff.r, puff.r * 2, puff.r * 2);
  }
}

function moveMote(mote: Mote, { width, height, time }: SmogFrame) {
  mote.x += mote.vx;
  mote.y += mote.vy + Math.sin(time / 1400 + mote.phase) * 0.12;
  if (mote.x > width) mote.x = 0;
  if (mote.y < 0) mote.y = height;
}

function drawMotes(motes: Mote[], frame: SmogFrame) {
  const { context, haze, density, animate } = frame;
  const count = Math.floor(motes.length * density);
  context.fillStyle = `rgba(${haze},0.75)`;
  for (const mote of motes.slice(0, count)) {
    if (animate) moveMote(mote, frame);
    context.beginPath();
    context.arc(mote.x, mote.y, mote.r, 0, TAU);
    context.fill();
  }
}

/** Paints one frame of smog at the given density. */
export function drawSmog(puffs: Puff[], motes: Mote[], frame: SmogFrame) {
  frame.context.clearRect(0, 0, frame.width, frame.height);
  drawVeil(frame);
  drawPuffs(puffs, frame);
  drawMotes(motes, frame);
}
