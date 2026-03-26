import crypto from 'crypto';
import type { DbContext, ModuleConfigReader } from './types';

const CONFIG_SECRET = process.env.CONFIG_SECRET;

if (!CONFIG_SECRET) {
  console.warn(
    '[config] WARNING: CONFIG_SECRET environment variable is not set. Using default dev key — change this in production.',
  );
}

const ENCRYPTION_KEY = crypto.scryptSync(
  CONFIG_SECRET ?? 'dev-matrix-dev-key-change-me',
  'developer-matrix',
  32,
);

function encrypt(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decrypt(stored: string): string {
  const parts = stored.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted value format');
  }
  const [ivHex, tagHex, ciphertextHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const ciphertext = Buffer.from(ciphertextHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

interface ConfigRow {
  value: string;
  is_secret: number;
}

export function createConfigReader(db: DbContext, moduleName: string): ModuleConfigReader {
  return {
    async get<T = string>(key: string): Promise<T | undefined> {
      const row = db.queryOne<ConfigRow>(
        `SELECT value, is_secret FROM module_configs WHERE module = ? AND key = ?`,
        [moduleName, key],
      );

      if (!row) return undefined;

      let raw = row.value;
      if (row.is_secret) {
        raw = decrypt(raw);
      }

      return JSON.parse(raw) as T;
    },

    async getRequired<T = string>(key: string): Promise<T> {
      const value = await this.get<T>(key);
      if (value === undefined) {
        throw new Error(`Required config key "${key}" is not set for module "${moduleName}"`);
      }
      return value;
    },

    async set(key: string, value: unknown, isSecret = false): Promise<void> {
      const now = new Date().toISOString();
      let serialized = JSON.stringify(value);
      if (isSecret) {
        serialized = encrypt(serialized);
      }

      const existing = db.queryOne(
        `SELECT 1 FROM module_configs WHERE module = ? AND key = ?`,
        [moduleName, key],
      );

      if (existing) {
        db.run(
          `UPDATE module_configs SET value = ?, is_secret = ?, updated_at = ? WHERE module = ? AND key = ?`,
          [serialized, isSecret ? 1 : 0, now, moduleName, key],
        );
      } else {
        db.run(
          `INSERT INTO module_configs (module, key, value, is_secret, updated_at) VALUES (?, ?, ?, ?, ?)`,
          [moduleName, key, serialized, isSecret ? 1 : 0, now],
        );
      }
    },
  };
}
