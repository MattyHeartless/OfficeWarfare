import { useState } from 'react';
import { fpsConfig, graphicsPresets } from '@office/game-config';
import { KeySettings } from './KeySettings';
import type { ViewSettings } from '@office/game-config';

interface Props { settings: ViewSettings; onChange<K extends keyof ViewSettings>(key: K, value: ViewSettings[K]): void; onBack(): void }

export function ViewOptions({ settings, onChange, onBack }: Props) {
  const [keys, setKeys] = useState(false);
  if (keys) return <KeySettings onBack={() => setKeys(false)} />;
  return <div className="view-options">
    <h2>Opciones</h2>
    <button type="button" className="keys-open" onClick={() => setKeys(true)}>⌨ Configurar teclas</button>
    <fieldset className="graphics-quality">
      <legend>Calidad gráfica</legend>
      {graphicsPresets.map((preset) => <button key={preset.id} type="button" aria-pressed={settings.renderScale === preset.renderScale && settings.shadows === preset.shadows}
        onClick={() => { onChange('renderScale', preset.renderScale); onChange('shadows', preset.shadows); }}>{preset.label}</button>)}
      <small>Si tu computadora se calienta o va lenta, baja la calidad.</small>
    </fieldset>
    <label className="range-label" htmlFor="fov">Campo de visión <output>{settings.fov}°</output></label>
    <input id="fov" type="range" min={fpsConfig.minFov} max={fpsConfig.maxFov} value={settings.fov} onChange={(event) => onChange('fov', Number(event.target.value))} />
    <label className="range-label" htmlFor="sensitivity">Sensibilidad del mouse <output>{settings.sensitivity.toFixed(1)}</output></label>
    <input id="sensitivity" type="range" min={fpsConfig.minSensitivity} max={fpsConfig.maxSensitivity} step="0.1" value={settings.sensitivity} onChange={(event) => onChange('sensitivity', Number(event.target.value))} />
    <label className="range-label" htmlFor="render-scale">Resolución de la vista <output>{Math.round(settings.renderScale * 100)}%</output></label>
    <input id="render-scale" type="range" min={fpsConfig.minRenderScale} max={fpsConfig.maxRenderScale} step="0.1" value={settings.renderScale} onChange={(event) => onChange('renderScale', Number(event.target.value))} />
    <div className="checks">
      <label><input type="checkbox" checked={settings.shadows} onChange={(event) => onChange('shadows', event.target.checked)} />Sombras</label>
      <label><input type="checkbox" checked={settings.headBob} onChange={(event) => onChange('headBob', event.target.checked)} />Balanceo al caminar</label>
    </div>
    <button type="button" className="primary" onClick={onBack}>Volver <span>←</span></button>
  </div>;
}
