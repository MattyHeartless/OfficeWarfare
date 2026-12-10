import { useEffect } from 'react';

export interface Reward { total: number; balance: number; lines: { label: string; coins: number }[] }

/** Nota de nómina al terminar una partida: lo que ganaste y tu saldo. Se quita sola o con un clic. */
export function RewardNote({ reward, onClose }: { reward: Reward; onClose(): void }) {
  useEffect(() => { const timer = window.setTimeout(onClose, 15_000); return () => window.clearTimeout(timer); }, [reward]); // eslint-disable-line react-hooks/exhaustive-deps
  return <aside className="reward-note" role="status" aria-label="Clips ganados">
    <small>TU PAGA DE HOY</small>
    <strong>+{reward.total} 📎</strong>
    <ul>{reward.lines.map((line) => <li key={line.label}><span>{line.label}</span><b>+{line.coins}</b></li>)}</ul>
    <p>Tienes <b>{reward.balance}</b> clips</p>
    <button type="button" onClick={onClose}>Cobrado</button>
  </aside>;
}
