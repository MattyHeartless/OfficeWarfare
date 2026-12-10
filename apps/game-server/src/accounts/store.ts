import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';

export interface Account { id: number; name: string; coins: number }
export interface StoredCharacter { slot: number; name: string; look: unknown }
export interface Profile { characters: StoredCharacter[]; settings: Record<string, unknown> }

/** Cambios del esquema en orden; PRAGMA user_version recuerda cuántos ya se aplicaron. Nunca editar uno publicado: agregar otro. */
const migrations = [
  `CREATE TABLE accounts (id INTEGER PRIMARY KEY, google_sub TEXT NOT NULL UNIQUE, name TEXT NOT NULL, created_at INTEGER NOT NULL, last_login_at INTEGER NOT NULL);
   CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
   CREATE TABLE characters (account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, slot INTEGER NOT NULL, name TEXT NOT NULL, look TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (account_id, slot));
   CREATE TABLE settings (account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, data TEXT NOT NULL, updated_at INTEGER NOT NULL);`,
  `ALTER TABLE accounts ADD COLUMN coins INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE coin_movements (id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, amount INTEGER NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL);`,
  `CREATE TABLE purchases (account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, item TEXT NOT NULL, price INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (account_id, item));`,
  // La Tanda (un tiro gratis por cuenta) y las piezas bloqueadas: lo que ya usaban los godines guardados queda regalado.
  `ALTER TABLE accounts ADD COLUMN free_spins INTEGER NOT NULL DEFAULT 1;
   INSERT OR IGNORE INTO purchases (account_id, item, price, created_at)
     SELECT account_id, 'cabeza:' || json_extract(look, '$.cabeza'), 0, updated_at FROM characters
     UNION ALL SELECT account_id, 'torso:' || json_extract(look, '$.torso'), 0, updated_at FROM characters
     UNION ALL SELECT account_id, 'piernas:' || json_extract(look, '$.piernas'), 0, updated_at FROM characters
     UNION ALL SELECT account_id, 'zapatos:' || json_extract(look, '$.zapatos'), 0, updated_at FROM characters
     UNION ALL SELECT account_id, 'accesorio:' || json_extract(look, '$.accesorio'), 0, updated_at FROM characters;`
];

export const sessionDays = 30;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Cuentas en SQLite (un archivo en la máquina del servidor). No guarda contraseñas ni correos; de la sesión solo el hash. */
export class AccountStore {
  private db: DatabaseSync;
  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    const version = Number((this.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);
    for (let i = version; i < migrations.length; i++) this.db.exec(`BEGIN; ${migrations[i]} PRAGMA user_version = ${i + 1}; COMMIT;`);
  }
  /** Crea la cuenta la primera vez que entra alguien de Google; después solo actualiza su último ingreso. */
  signIn(googleSub: string, name: string, now = Date.now()): Account {
    this.db.prepare('INSERT INTO accounts (google_sub, name, created_at, last_login_at) VALUES (?, ?, ?, ?) ON CONFLICT(google_sub) DO UPDATE SET last_login_at = excluded.last_login_at')
      .run(googleSub, name, now, now);
    const row = this.db.prepare('SELECT id, name, coins FROM accounts WHERE google_sub = ?').get(googleSub) as { id: number; name: string; coins: number };
    return { id: Number(row.id), name: row.name, coins: Number(row.coins) };
  }
  createSession(accountId: number, now = Date.now()): string {
    const token = randomBytes(32).toString('base64url');
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    this.db.prepare('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)').run(hash(token), accountId, now + sessionDays * 86_400_000);
    return token;
  }
  accountFor(token: string | undefined, now = Date.now()): Account | null {
    if (!token) return null;
    const row = this.db.prepare('SELECT a.id, a.name, a.coins FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ? AND s.expires_at > ?')
      .get(hash(token), now) as { id: number; name: string; coins: number } | undefined;
    return row ? { id: Number(row.id), name: row.name, coins: Number(row.coins) } : null;
  }
  endSession(token: string | undefined) { if (token) this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(token)); }
  profile(accountId: number): Profile {
    const characters = this.db.prepare('SELECT slot, name, look FROM characters WHERE account_id = ? ORDER BY slot').all(accountId) as unknown as { slot: number; name: string; look: string }[];
    const settings = this.db.prepare('SELECT data FROM settings WHERE account_id = ?').get(accountId) as { data: string } | undefined;
    return {
      characters: characters.map((c) => ({ slot: Number(c.slot), name: c.name, look: JSON.parse(c.look) as unknown })),
      settings: settings ? JSON.parse(settings.data) as Record<string, unknown> : {}
    };
  }
  /** Reemplaza todos los godines de la cuenta, en orden. */
  saveCharacters(accountId: number, godines: readonly { name: string; look: unknown }[], now = Date.now()) {
    this.db.exec('BEGIN');
    try {
      this.db.prepare('DELETE FROM characters WHERE account_id = ?').run(accountId);
      const insert = this.db.prepare('INSERT INTO characters (account_id, slot, name, look, updated_at) VALUES (?, ?, ?, ?, ?)');
      godines.forEach((godin, slot) => insert.run(accountId, slot, godin.name, JSON.stringify(godin.look), now));
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  saveSettings(accountId: number, data: Record<string, unknown>, now = Date.now()) {
    this.db.prepare('INSERT INTO settings (account_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(account_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
      .run(accountId, JSON.stringify(data), now);
  }
  /** Suma monedas y deja el movimiento anotado; devuelve el saldo nuevo. */
  addCoins(accountId: number, amount: number, reason: string, now = Date.now()): number {
    this.db.exec('BEGIN');
    try {
      this.db.prepare('UPDATE accounts SET coins = coins + ? WHERE id = ?').run(amount, accountId);
      this.db.prepare('INSERT INTO coin_movements (account_id, amount, reason, created_at) VALUES (?, ?, ?, ?)').run(accountId, amount, reason, now);
      const row = this.db.prepare('SELECT coins FROM accounts WHERE id = ?').get(accountId) as { coins: number };
      this.db.exec('COMMIT');
      return Number(row.coins);
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  purchases(accountId: number): string[] {
    return (this.db.prepare('SELECT item FROM purchases WHERE account_id = ?').all(accountId) as unknown as { item: string }[]).map((row) => row.item);
  }
  /** Cobra y entrega en un solo paso: o pasan las dos cosas o ninguna. */
  buy(accountId: number, item: string, price: number, now = Date.now()): 'ok' | 'owned' | 'poor' {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (this.db.prepare('SELECT 1 FROM purchases WHERE account_id = ? AND item = ?').get(accountId, item)) { this.db.exec('ROLLBACK'); return 'owned'; }
      const paid = this.db.prepare('UPDATE accounts SET coins = coins - ? WHERE id = ? AND coins >= ?').run(price, accountId, price);
      if (!paid.changes) { this.db.exec('ROLLBACK'); return 'poor'; }
      this.db.prepare('INSERT INTO purchases (account_id, item, price, created_at) VALUES (?, ?, ?, ?)').run(accountId, item, price, now);
      this.db.prepare('INSERT INTO coin_movements (account_id, amount, reason, created_at) VALUES (?, ?, ?, ?)').run(accountId, -price, `compra ${item}`, now);
      this.db.exec('COMMIT');
      return 'ok';
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  freeSpins(accountId: number): number {
    return Number((this.db.prepare('SELECT free_spins FROM accounts WHERE id = ?').get(accountId) as { free_spins: number }).free_spins);
  }
  /** Un tiro de la Tanda, entero o nada: se cobra (o se gasta el gratis) y se entrega el premio ya sorteado. */
  spin(accountId: number, prize: { clips?: number; item?: string }, cost: number, refund: number, now = Date.now()): { ok: false } | { ok: true; free: boolean; duplicate: boolean } {
    const note = (amount: number, reason: string) => {
      this.db.prepare('UPDATE accounts SET coins = coins + ? WHERE id = ?').run(amount, accountId);
      this.db.prepare('INSERT INTO coin_movements (account_id, amount, reason, created_at) VALUES (?, ?, ?, ?)').run(accountId, amount, reason, now);
    };
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const free = !!this.db.prepare('UPDATE accounts SET free_spins = free_spins - 1 WHERE id = ? AND free_spins > 0').run(accountId).changes;
      if (!free) {
        const paid = this.db.prepare('UPDATE accounts SET coins = coins - ? WHERE id = ? AND coins >= ?').run(cost, accountId, cost);
        if (!paid.changes) { this.db.exec('ROLLBACK'); return { ok: false }; }
        this.db.prepare('INSERT INTO coin_movements (account_id, amount, reason, created_at) VALUES (?, ?, ?, ?)').run(accountId, -cost, 'tanda', now);
      }
      let duplicate = false;
      if (prize.item) {
        duplicate = !this.db.prepare('INSERT OR IGNORE INTO purchases (account_id, item, price, created_at) VALUES (?, ?, 0, ?)').run(accountId, prize.item, now).changes;
        if (duplicate) note(refund, `repetido ${prize.item}`);
      } else if (prize.clips) note(prize.clips, 'premio tanda');
      this.db.exec('COMMIT');
      return { ok: true, free, duplicate };
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  close() { this.db.close(); }
}
