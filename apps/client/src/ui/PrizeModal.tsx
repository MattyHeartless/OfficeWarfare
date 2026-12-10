import { useEffect, useRef, useState } from 'react';
import { soundLevels } from '../game/ui-sounds';

const colors = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#9b5de5', '#ff9f1c', '#f72585'];
interface Bit { x: number; y: number; vx: number; vy: number; angle: number; turn: number; size: number; color: string; spark: boolean; life: number }

/**
 * Papelitos y chispas al ritmo del audio: la lluvia sigue su volumen y cada golpe fuerte lanza un estallido.
 * Así queda sincronizado aunque se cambie el archivo de sonido.
 */
function Confetti() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const surface = canvas.current, paint = surface?.getContext('2d');
    if (!surface || !paint || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { levels, step } = soundLevels('tandaEpic');
    const bits: Bit[] = [];
    const random = (from: number, to: number) => from + Math.random() * (to - from);
    const add = (x: number, y: number, vx: number, vy: number, spark: boolean) => bits.push({ x, y, vx, vy, angle: random(0, 7), turn: random(-9, 9), size: spark ? random(2, 5) : random(7, 14), color: colors[Math.floor(Math.random() * colors.length)]!, spark, life: spark ? random(0.5, 1.1) : 6 });
    const burst = (x: number, y: number) => {
      for (let i = 0; i < 70; i++) { const way = random(0, Math.PI * 2), force = random(120, 620); add(x, y, Math.cos(way) * force, Math.sin(way) * force - 160, i % 2 === 0); }
    };
    const start = performance.now();
    let frame = 0, previous = start, index = -1, lastBurst = -1;
    const draw = (now: number) => {
      const seconds = (now - start) / 1000, elapsed = Math.min(0.05, Math.max(0, now - previous) / 1000);
      previous = now;
      const width = surface.width = surface.clientWidth, height = surface.height = surface.clientHeight;
      const current = Math.floor(seconds / step);
      for (; index < current; index++) {
        const level = levels[index + 1] ?? 0, before = levels[index] ?? 0, at = (index + 1) * step;
        // Golpe: el volumen sube de pronto.
        if (level > 0.45 && level - before > 0.2 && at - lastBurst > 0.25 || index === -1) {
          lastBurst = at;
          burst(index === -1 ? width / 2 : random(width * 0.15, width * 0.85), index === -1 ? height * 0.4 : random(height * 0.15, height * 0.55));
        }
        for (let i = Math.round(level * 14); i > 0; i--) add(random(0, width), -20, random(-40, 40), random(80, 220), false);
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const bit = bits[i]!;
        bit.life -= elapsed;
        bit.vx *= 0.97; bit.vy = bit.spark ? bit.vy * 0.96 + 260 * elapsed : Math.min(190, bit.vy + 520 * elapsed);
        bit.x += bit.vx * elapsed; bit.y += bit.vy * elapsed; bit.angle += bit.turn * elapsed;
        if (bit.life <= 0 || bit.y > height + 30) { bits.splice(i, 1); continue; }
        paint.save(); paint.translate(bit.x, bit.y); paint.rotate(bit.angle); paint.fillStyle = bit.color;
        if (bit.spark) { paint.shadowColor = bit.color; paint.shadowBlur = 10; paint.beginPath(); paint.arc(0, 0, bit.size, 0, 7); paint.fill(); }
        // El papelito "aletea": se le aplasta el alto según su giro.
        else paint.fillRect(-bit.size / 2, -bit.size / 3 * Math.abs(Math.cos(bit.angle * 2)), bit.size, bit.size * 0.66 * Math.abs(Math.cos(bit.angle * 2)) + 1);
        paint.restore();
      }
      if (bits.length || seconds < levels.length * step) frame = requestAnimationFrame(draw);
      else paint.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas className="prize-confetti" ref={canvas} aria-hidden="true" />;
}

/** Tu saldo subiendo: se ve lo que tenías, entra el "+N" y el contador corre hasta el total. */
function Wallet({ from, to, long }: { from: number; to: number; long: boolean }) {
  const [shown, setShown] = useState(from);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(to); return; }
    const wait = 650, lasts = long ? 2200 : 1200, start = performance.now();
    let frame = 0;
    const count = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - start - wait) / lasts));
      setShown(Math.round(from + (to - from) * (1 - (1 - progress) ** 2)));
      if (progress < 1) frame = requestAnimationFrame(count);
    };
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  }, [from, to, long]);
  return <div className={`prize-wallet${shown === to ? ' is-done' : ''}`} role="status" aria-label={`Ahora tienes ${to} clips`}>
    <span>Tus clips</span>
    <b>📎 {shown}</b>
    <em aria-hidden="true">+{to - from}</em>
  </div>;
}

export type PrizeTier = 'nada' | 'clips' | 'comun' | 'rara' | 'arma' | 'epico';

/** Pedacitos animados con CSS; cada uno recibe su posición, retraso y rumbo al azar. */
function Bits({ count, className, symbol, wait = 1.1 }: { count: number; className: string; symbol: string; wait?: number }) {
  const [bits] = useState(() => Array.from({ length: count }, (_, index) => {
    const way = index / count * Math.PI * 2 + Math.random() * 0.5, far = 110 + Math.random() * 70;
    return { '--left': `${Math.random() * 100}%`, '--delay': `${Math.random() * wait}s`, '--time': `${1 + Math.random() * 0.8}s`,
      '--x': `${Math.cos(way) * far}px`, '--y': `${Math.sin(way) * far}px`, '--spin': `${Math.random() * 720 - 360}deg` } as React.CSSProperties;
  }));
  return <div className={className} aria-hidden="true">{bits.map((style, index) => <i key={index} style={style}>{symbol}</i>)}</div>;
}

/** Ventana del premio de la Tanda. Cada nivel festeja distinto; los papelitos a pantalla completa son solo del épico. */
export function PrizeModal({ title, detail, image, tier, clips, wallet, onClose }: { title: string; detail: string; image?: string | undefined; tier: PrizeTier; clips?: number | undefined; wallet?: { from: number; to: number } | null; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  // Más clips, lluvia más tupida.
  const aguinaldo = (clips ?? 0) >= 1000;
  const rain = Math.min(130, 24 + Math.round((clips ?? 0) / 5));
  // Esc cierra solo esta ventana, no la Tesorería que está detrás.
  return <dialog className={`prize-modal is-${tier}`} ref={dialog} aria-labelledby="prize-title" onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onClose(); }}>
    <div className="prize-card">
      <p>{tier === 'epico' ? '★ ¡PREMIO LEGENDARIO! ★' : tier === 'nada' ? 'Ni modo…' : '¡Ganaste!'}</p>
      <div className="prize-art">
        {(tier === 'rara' || tier === 'arma') && <><span className="prize-rays" aria-hidden="true" /><Bits count={22} className="prize-burst" symbol="●" /></>}
        {image ? <img src={image} alt="" /> : <i aria-hidden="true">{tier === 'nada' ? '💨' : '📎'}</i>}
        {tier === 'comun' && <Bits count={14} className="prize-twinkle" symbol="✦" />}
        {tier === 'nada' && <Bits count={7} className="prize-puffs" symbol="💨" />}
      </div>
      <h2 id="prize-title">{title}</h2>
      <small>{detail}</small>
      {wallet && <Wallet from={wallet.from} to={wallet.to} long={aguinaldo} />}
      <button type="button" className="primary" autoFocus onClick={onClose}>{tier === 'nada' ? 'De vuelta al trabajo' : '¡A cobrar!'}</button>
    </div>
    {tier === 'clips' && <Bits count={rain} className="prize-rain" symbol="📎" />}
    {/* El aguinaldo, además de los papelitos: diluvio de clips. */}
    {aguinaldo && <Bits count={320} className="prize-rain is-flood" symbol="📎" wait={2.6} />}
    {tier === 'epico' && <Confetti />}
  </dialog>;
}
