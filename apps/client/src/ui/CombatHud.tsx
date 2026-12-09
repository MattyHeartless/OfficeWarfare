import { combatConfig, weaponSlots, weaponStats } from '@office/game-config';
import type { WeaponId } from '@office/game-config';
import type { CombatHUD } from '../game/combat-presentation';
import '../combat-hud.css';

/** Siluetas simples de cada arma para la barra de armas. Usan el color del texto del botón. */
const weaponIcons: Record<WeaponId, React.ReactNode> = {
  'ow-2000': <path d="M4 7a2 2 0 0 1 2-2h32a2 2 0 0 1 2 2v8H4zM11 15h14v3h-2l-3 15h-8l3-15h-4z" />,
  'ow-m4': <path d="M2 14h12l3-3h18l2 3h9v4h-9l-2 3h-6l-1 8h-6l1-8H14l-4 5H5l2-7H2z" />,
  'ow-engrapadora': <path d="M4 22l32-6 8 5v5H4zM6 12c4-3 22-6 30-3l-2 5-30 6z" />,
  'ow-rayo': <path d="M27 3 12 20h9l-4 13 17-19h-9z" />,
  'ow-impresora': <path d="M13 4h22v9H13zm-8 11h38v14H5zm8 8h22v9H13zm25-5h3v3h-3z" />,
};

/** Etiqueta de cada arma en la barra; las dos últimas teclas del arma coinciden con la numeración del juego. */
const weaponShort: Record<WeaponId, string> = { 'ow-2000': '2000', 'ow-m4': 'M4', 'ow-engrapadora': 'GRAPAS', 'ow-rayo': 'RAYO', 'ow-impresora': 'IMPR' };

function statusText(combat: CombatHUD): string {
  if (!combat.alive) return 'FUERA DE LA JUNTA';
  if (combat.state === 'Reloading') return 'RECARGANDO…';
  if (combat.ammo === 0) return combat.reserve > 0 ? 'RECARGA AUTOMÁTICA…' : 'SIN MUNICIÓN';
  if (combat.protected) return 'PROTEGIDO';
  return 'LISTA';
}

function Ticks({ filled, total }: { filled: number; total: number }) {
  return <div className="ammo-ticks" aria-hidden="true">{Array.from({ length: total }, (_, index) => <i key={index} className={index < filled ? 'on' : ''} />)}</div>;
}

function Segments({ value, max, kind }: { value: number; max: number; kind: 'life' | 'armor' }) {
  const on = Math.ceil((Math.max(0, Math.min(value, max)) / max) * 10);
  return <div className={`hud-segments ${kind}`} aria-hidden="true">{Array.from({ length: 10 }, (_, index) => <i key={index} className={index < on ? 'on' : ''} />)}</div>;
}

/** Gafete con vida y chaleco; el nombre es el de la persona, sin rangos ni niveles que el juego no tiene. */
export function HudBadge({ combat, name, modeLabel }: { combat: CombatHUD; name: string; modeLabel: string }) {
  const low = combat.alive && combat.health <= 30;
  return <section className="hud-badge" aria-label="Vida y chaleco">
    <i className="hud-badge-clip" aria-hidden="true" />
    <div className={`hud-meter life${low ? ' is-low' : ''}`}>
      <span className="hud-meter-label"><b aria-hidden="true">♨</b>VIDA</span>
      <strong data-testid="health">{combat.health}</strong>
      <Segments value={combat.health} max={combatConfig.maxHealth} kind="life" />
    </div>
    <div className="hud-meter armor">
      <span className="hud-meter-label"><b aria-hidden="true">▤</b>CHALECO</span>
      <strong data-testid="armor">{combat.armor}</strong>
      <Segments value={combat.armor} max={combatConfig.maxArmor} kind="armor" />
    </div>
    <footer><span>{name || 'Godín'}</span><small>{modeLabel}</small></footer>
  </section>;
}

/** Pantallita de munición: cargador en grande, reserva y una fila de marcas que se apagan al disparar. */
export function HudAmmo({ combat }: { combat: CombatHUD }) {
  const mugText = combat.mugs < 4 && combat.mug > 0 ? `+1 en ${combat.mug} s` : '';
  return <div className="hud-ammo-zone">
    <div className={`hud-mug${combat.mugs === 0 ? ' is-empty' : ''}`} title="Taza de café (G)"><kbd>G</kbd><span aria-hidden="true">☕</span><b>×{combat.mugs}</b>{mugText && <small>{mugText}</small>}</div>
    <section className={`hud-ammo${combat.ammo === 0 ? ' is-empty' : ''}`} aria-label="Munición">
      <header>{combat.weapon}</header>
      <div className="hud-ammo-count" data-testid="ammo-block"><strong data-testid="ammo"><b>{combat.ammo}</b><i> / {combat.reserve}</i></strong></div>
      <Ticks filled={combat.ammo} total={combat.magazine} />
      <footer>{statusText(combat)}</footer>
    </section>
  </div>;
}

/** Barra de armas 1–5: el ícono de cada arma en una pestaña de portapapeles; la que llevas se resalta. */
export function HudWeaponBar({ active }: { active: WeaponId }) {
  return <nav className="hud-weapons" aria-label="Armas">
    {weaponSlots.map((id, index) => <div key={id} className={`hud-weapon${id === active ? ' is-active' : ''}`} aria-current={id === active ? 'true' : undefined} title={weaponStats[id].name}>
      <kbd>{index + 1}</kbd>
      <svg viewBox="0 0 48 36" aria-hidden="true" fill="currentColor">{weaponIcons[id]}</svg>
      <span>{weaponShort[id]}</span>
    </div>)}
  </nav>;
}

/** Mira de cuatro esquinas con un clip a cada lado. */
export function HudCrosshair() {
  return <div className="hud-crosshair" aria-hidden="true"><i /><i /><i /><i /><b /><b /><u /></div>;
}

/** Post-it de eliminaciones. */
export function HudScoreNote({ eliminations, deaths }: { eliminations: number; deaths: number }) {
  return <aside className="hud-score-note" aria-label="Eliminaciones"><span>ELIMINACIONES:</span><strong>{eliminations}</strong><small>caídas: {deaths}</small></aside>;
}

/** Aviso de eliminación como nota de papel con clip. */
export function HudFeedNote({ text }: { text: string }) {
  return <div className="hud-feed-note combat-feed" role="status"><i aria-hidden="true" />{text}</div>;
}

/** Ayuda de teclas: se ve unos segundos al empezar y se desvanece sola. */
export function HudHint({ inTower }: { inTower: boolean }) {
  return <p className="hud-hint" aria-hidden="true">WASD: moverte · C: agacharte · ESPACIO: saltar · G: lanzar taza{inTower ? ' · E: usar puertas y botones' : ''} · ESC: menú</p>;
}
