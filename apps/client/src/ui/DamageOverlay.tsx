import type { DamageFeedbackState } from '../game/damage-feedback';

export function DamageOverlay({ damage }: { damage: DamageFeedbackState }) {
  return <div className="damage-feedback" data-testid="damage-feedback" role="img" aria-label={damage.label} style={{ opacity: damage.opacity }}>
    <div className="damage-vignette" />
    {damage.angle !== null && <div className="damage-direction" data-testid="damage-direction" data-angle={damage.angle} style={{ transform: `translate(-50%, -50%) rotate(${damage.angle}deg)` }}><i /></div>}
    <span className="damage-caption">{damage.label}</span>
  </div>;
}
