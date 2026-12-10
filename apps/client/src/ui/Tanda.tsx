import { useEffect, useRef, useState } from 'react';
import { rarityNames, rollTanda, tandaConfig, tandaOdds, tandaTable } from '@office/game-config/shop';
import type { Prize, PrizeKind, TandaItem } from '@office/game-config/shop';
import type { WeaponId } from '@office/game-config';
import { weaponNames, weaponPreview } from '../assets/weapon-previews';
import { spinTanda } from '../network/account';
import type { SessionState } from '../network/account';
import { loopUiSound, playUiSound } from '../game/ui-sounds';
import { PrizeModal } from './PrizeModal';

// Cada tipo de premio ocupa en la rueda lo mismo que su probabilidad.
const slices = tandaOdds.map((odd, index) => {
  const from = tandaOdds.slice(0, index).reduce((sum, item) => sum + item.percent, 0) * 3.6;
  return { ...odd, from, to: from + odd.percent * 3.6 };
});
const wheel = `conic-gradient(${slices.map((s) => `${s.color} ${s.from}deg ${s.to}deg`).join(', ')})`;
/** Velocidad mientras nadie la detiene (grados por segundo) y vueltas que da frenando. */
const speed = 1440, brakingTurns = 9;
const table = tandaTable((id) => weaponNames[id]);
const percent = (value: number) => `${Number(value.toFixed(2))}%`;
/** El festejo grande se guarda para lo de verdad raro: legendarias y el aguinaldo de 1000. */
const soundOf = (prize: Prize) => prize.kind === 'nada' ? 'tandaNothing' : prize.kind === 'legendaria' || prize.clips === 1000 ? 'tandaEpic' : 'tandaPrize';
const asPrize = (kind: PrizeKind, entry: TandaItem): Prize => ({ kind, title: entry.name, ...(entry.item ? { item: entry.item } : {}), ...(entry.clips ? { clips: entry.clips } : {}) });

/** La Tanda: la ruleta. El servidor sortea y cobra; aquí solo se enseña girando hasta lo que salió. */
export function Tanda({ session, images, onChange }: { session: SessionState | null; images: Record<string, string>; onChange(state: SessionState): void }) {
  const account = session?.account ?? null;
  // spinning: gira sin parar · stopping: ya se pidió el premio y va frenando.
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'stopping'>('idle');
  const [prize, setPrize] = useState<(Prize & { duplicate: boolean }) | null>(null);
  const [error, setError] = useState('');
  // Modo de prueba (solo en desarrollo): se ve y se oye cualquier premio sin cobrar ni entregar nada.
  const [testing, setTesting] = useState(false);
  const chosen = useRef<Prize | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [wallet, setWallet] = useState<{ from: number; to: number } | null>(null);
  const hush = useRef<() => void>(() => undefined);
  useEffect(() => () => hush.current(), []);
  /** Suena lo que toca y sale la ventana con el resultado. */
  function celebrate(won: Prize & { duplicate?: boolean }, balance?: number) {
    // Si se ganaron clips (premio o devolución por repetido) se enseña el saldo subiendo. En prueba se simula.
    const gained = won.kind === 'clips' ? won.clips ?? 0 : won.duplicate ? tandaConfig.duplicate : 0;
    const to = balance ?? (account?.coins ?? 0) + gained;
    setWallet(gained ? { from: to - gained, to } : null);
    hush.current();
    hush.current = playUiSound(soundOf(won));
    setCelebrating(true);
  }
  const disc = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  const frame = useRef(0);
  const asked = useRef(false);
  const braking = useRef<{ from: number; distance: number; start: number } | null>(null);
  const music = useRef<ReturnType<typeof loopUiSound> | null>(null);
  const pending = useRef<SessionState | null>(null);
  const result = useRef<(Prize & { duplicate: boolean }) | null>(null);
  const report = useRef(onChange);
  report.current = onChange;
  const free = (account?.freeSpins ?? 0) > 0;
  const spinning = phase !== 'idle';

  // Si se cierra a medio giro se calla todo; si ya se había sorteado, el saldo nuevo se entrega igual.
  useEffect(() => () => { cancelAnimationFrame(frame.current); music.current?.stop(); if (pending.current) report.current(pending.current); }, []);

  function finish() {
    const won = result.current!, state = pending.current;
    pending.current = null; braking.current = null;
    music.current?.stop(); music.current = null;
    setPhase('idle'); setPrize(won); if (state) report.current(state);
    celebrate(won, state?.account?.coins);
  }

  function preview(won: Prize) {
    chosen.current = won;
    if (spinning) return;
    setPrize({ ...won, duplicate: false }); celebrate(won);
  }

  function brakeTo(won: Prize & { duplicate: boolean }) {
    result.current = won;
    const target = slices.find((s) => s.kind === won.kind)!;
    const landing = 360 - (target.from + (target.to - target.from) * (0.2 + Math.random() * 0.6));
    const extra = ((landing - angle.current % 360) % 360 + 360) % 360;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    braking.current = { from: angle.current, distance: reduced ? extra || 1 : 360 * brakingTurns + extra, start: performance.now() };
  }

  function start() {
    setPrize(null); setError(''); setPhase('spinning');
    asked.current = false; braking.current = null; result.current = null;
    music.current = loopUiSound('tandaMusic', 0.6);
    let previous = performance.now(), slice = -1, clicked = 0;
    const turn = (now: number) => {
      const elapsed = Math.min(0.05, Math.max(0, now - previous) / 1000);
      previous = now;
      const brake = braking.current;
      let done = false;
      if (!brake) angle.current += speed * elapsed;
      else {
        // Arranca a la misma velocidad que traía y se va apagando de a poco (cola larga) hasta el premio: unos 7 segundos.
        const progress = Math.min(1, (now - brake.start) / 1000 / (3 * brake.distance / speed));
        angle.current = brake.from + brake.distance * (1 - (1 - progress) ** 3);
        music.current?.rate(1 - 0.25 * progress);
        done = progress >= 1;
      }
      if (disc.current) disc.current.style.transform = `rotate(${angle.current}deg)`;
      // Como en la feria: un "clac" cada vez que la aguja pasa a otro color.
      const under = (360 - angle.current % 360) % 360;
      const index = slices.findIndex((s) => under >= s.from && under < s.to);
      if (slice >= 0 && index !== slice && now - clicked > 55) { playUiSound('tandaClac'); clicked = now; }
      slice = index;
      if (done) finish(); else frame.current = requestAnimationFrame(turn);
    };
    frame.current = requestAnimationFrame(turn);
  }

  /** Aquí se cobra y se sortea. El momento del clic no cambia el premio: lo decide el servidor. */
  function stop() {
    if (asked.current) return;
    asked.current = true; setPhase('stopping');
    if (testing) { pending.current = null; brakeTo({ ...(chosen.current ?? rollTanda(Math.random)), duplicate: false }); return; }
    spinTanda().then(({ prize: won, ...state }) => {
      pending.current = state;
      brakeTo(won);
    }).catch((reason: unknown) => {
      cancelAnimationFrame(frame.current); music.current?.stop(); music.current = null;
      setPhase('idle'); setError(reason instanceof Error ? reason.message : 'La Tanda no respondió.');
    });
  }

  const mine = [...account?.weapons ?? [], ...account?.pieces ?? []];
  const weapon = prize?.kind === 'arma' ? prize.item as WeaponId : null;
  const picture = weapon ? weaponPreview(weapon) : prize?.item ? images[prize.item] : null;
  const detail = !prize ? '' : prize.kind === 'nada' ? 'No ganaste nada. Así es la oficina.'
    : prize.kind === 'clips' ? `+${prize.clips} 📎`
    : prize.duplicate ? `Ya la tenías: te regresan ${tandaConfig.duplicate} 📎`
    : prize.kind === 'arma' ? '¡Arma nueva! Equípala en el Archivero.' : `¡Pieza ${rarityNames[prize.kind].toLowerCase()} nueva!`;
  const prizeName = weapon ? weaponNames[weapon] : prize?.title ?? '';
  return <div className="tanda">
    {celebrating && prize && <PrizeModal title={prizeName} detail={testing ? `PRUEBA · no se entrega · ${detail}` : detail}
      image={picture ?? undefined} clips={prize.clips} wallet={wallet}
      tier={soundOf(prize) === 'tandaEpic' ? 'epico' : prize.kind === 'legendaria' ? 'epico' : prize.kind} onClose={() => { hush.current(); setCelebrating(false); }} />}
    <div className="tanda-wheel-box">
      <i className="tanda-pointer" aria-hidden="true">▼</i>
      <div className="tanda-wheel" ref={disc} style={{ background: wheel }} aria-hidden="true"><b>📎</b></div>
      <button type="button" className="primary character-save tanda-spin"
        disabled={phase === 'stopping' || (!testing && (!account || (phase === 'idle' && !free && account.coins < tandaConfig.cost)))} onClick={spinning ? stop : start}>
        {phase === 'spinning' ? '✋ ¡Detener!' : phase === 'stopping' ? 'Frenando…' : testing ? 'Girar de prueba' : free ? '¡Tiro gratis!' : `Entrar a la Tanda · 📎 ${tandaConfig.cost}`}</button>
      {!account && !testing && <p>Inicia sesión para entrar a la Tanda.</p>}
      {account && !testing && !spinning && !free && account.coins < tandaConfig.cost && <p>Te faltan {tandaConfig.cost - account.coins} clips.</p>}
      {error && <p role="alert">{error}</p>}
    </div>
    <div className="tanda-side">
      {import.meta.env.DEV && <label className="tanda-test"><input type="checkbox" checked={testing} disabled={spinning}
        onChange={(event) => { setTesting(event.target.checked); setPrize(null); chosen.current = null; }} />Modo de prueba</label>}
      {testing && <p className="tanda-test-help">Toca un ítem de abajo para ver y oír cómo sale. "Girar de prueba" cae en el último que tocaste. No cobra ni entrega nada.</p>}
      <div className="tanda-prize" role="status">
        {!prize ? <p>{spinning ? 'A ver qué te toca…' : 'Armas, piezas para tu godín, más clips… o nada.'}</p> : <>
          {picture && <img src={picture} alt="" />}
          <strong>{prizeName}</strong>
          {testing && <em>PRUEBA · no se entrega</em>}
          <small>{detail}</small>
        </>}
      </div>
      <ul className="tanda-odds" aria-label="Probabilidades">
        {tandaOdds.map((odd) => <li key={odd.kind}><i style={{ background: odd.color }} aria-hidden="true" />{odd.label}<b>{odd.percent}%</b></li>)}
      </ul>
      <p className="tanda-note">Si te sale algo repetido, te regresan {tandaConfig.duplicate} clips.</p>
    </div>
    <section className="tanda-items" aria-label="Ítems de la Tanda">
      <h2>Ítems de la Tanda <small>probabilidad de cada uno en un tiro</small></h2>
      {table.map((group) => <div key={group.kind} className="tanda-group">
        <h3 style={{ background: group.color }}>{group.label}<b>{percent(group.percent)}</b></h3>
        <ul>
          {group.items.map((entry) => {
            const owned = !!entry.item && mine.includes(entry.item);
            const image = entry.item ? entry.item.includes(':') ? images[entry.item] : weaponPreview(entry.item as WeaponId) : null;
            const content = <>{image ? <img src={image} alt="" /> : <i aria-hidden="true">{group.kind === 'clips' ? '📎' : group.kind === 'nada' ? '☕' : '…'}</i>}
              <span>{entry.name}</span><b>{percent(entry.percent)}</b>{owned && <small>ya la tienes ✓</small>}</>;
            return <li key={entry.name} className={owned ? 'is-owned' : undefined} style={{ borderColor: group.color }}>
              {testing ? <button type="button" data-silent aria-label={`Probar ${entry.name}`} onClick={() => preview(asPrize(group.kind, entry))}>{content}</button> : content}
            </li>;
          })}
        </ul>
      </div>)}
    </section>
  </div>;
}
