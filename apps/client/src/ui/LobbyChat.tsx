import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { chatConfig } from '@office/game-config';
import type { ChatEntry } from '@office/protocol';

interface Props { entries: readonly ChatEntry[]; me: string; onSend(text: string): void }

/** Chat de la sala de espera. El texto se muestra tal cual (React lo escapa); el servidor limpia y limita lo que se envía. */
export function LobbyChat({ entries, me, onSend }: Props) {
  const [text, setText] = useState('');
  const list = useRef<HTMLOListElement>(null);
  /** Segundos que faltan para poder escribir otra vez. */
  const [wait, setWait] = useState(0);
  useEffect(() => { if (!wait) return; const timer = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(timer); }, [wait]);
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [entries.length]);
  function submit(event: FormEvent) {
    event.preventDefault();
    const clean = text.trim();
    // Igual que el servidor, un mensaje cada tanto: el texto se conserva para enviarlo después.
    if (!clean || wait) return;
    setWait(Math.ceil(chatConfig.minIntervalMs / 1000)); onSend(clean); setText('');
  }
  return <section className="lobby-chat" aria-label="Chat de la sala">
    <h3><span aria-hidden="true">💬 </span>Chat</h3>
    <ol ref={list} role="log" aria-live="polite">
      {entries.length === 0 && <li className="is-empty">Nadie ha escrito todavía.<br />¡Bienvenido a la oficina!</li>}
      {entries.map((entry, index) => <li key={`${index}-${entry.id}`} className={entry.id === me ? 'is-mine' : ''}><strong>{entry.name}</strong> {entry.text}</li>)}
    </ol>
    <form onSubmit={submit}>
      <input aria-label="Mensaje" placeholder="Escribe un mensaje" autoComplete="off" maxLength={chatConfig.maxLength} value={text} onChange={(event) => setText(event.target.value)} />
      <button type="submit" disabled={!!wait || !text.trim()}>{wait ? `Espera ${wait} s` : <>Enviar <span aria-hidden="true">→</span></>}</button>
    </form>
  </section>;
}
