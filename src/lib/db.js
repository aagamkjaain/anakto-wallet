import sqlite3 from 'sqlite3';
import path from 'path';

const dbPath = path.resolve(process.cwd(), 'wallet.db');

export const ETH_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;

/**
 * Validate that a string is a properly formatted 20-byte Ethereum hex address.
 */
export function isValidEthAddress(address) {
  return typeof address === 'string' && ETH_ADDRESS_REGEX.test(address.trim());
}

/**
 * Validate and normalize POST /api/setlimits payload.
 */
export function validateLimitsPayload(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object' };
  }

  const { address, lowerLimit, upperLimit } = body;

  if (!address || !isValidEthAddress(address)) {
    return { ok: false, error: 'Invalid Ethereum address format' };
  }

  const lower = typeof lowerLimit === 'number' ? lowerLimit : Number(lowerLimit);
  const upper = typeof upperLimit === 'number' ? upperLimit : Number(upperLimit);

  if (!Number.isFinite(lower) || !Number.isFinite(upper)) {
    return { ok: false, error: 'Lower and upper limits must be valid finite numbers' };
  }

  if (lower < 0 || upper < 0) {
    return { ok: false, error: 'Limits must be non-negative' };
  }

  if (lower >= upper) {
    return { ok: false, error: 'Lower limit must be strictly less than upper limit' };
  }

  return {
    ok: true,
    data: {
      address: address.trim().toLowerCase(),
      lowerLimit: lower,
      upperLimit: upper,
    },
  };
}

function runAsync(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function getAsync(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row || null);
    });
  });
}

function allAsync(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows || []);
    });
  });
}

async function runMigrations(db) {
  await runAsync(db, 'PRAGMA journal_mode = WAL;');
  await runAsync(db, 'PRAGMA busy_timeout = 5000;');
  await runAsync(db, 'PRAGMA foreign_keys = ON;');

  await runAsync(
    db,
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    )`
  );

  const appliedRows = await allAsync(db, 'SELECT version FROM schema_migrations');
  const applied = new Set(appliedRows.map((r) => r.version));

  if (!applied.has(1)) {
    await runAsync(db, 'BEGIN IMMEDIATE');
    try {
      await runAsync(
        db,
        `CREATE TABLE IF NOT EXISTS users (
          address TEXT PRIMARY KEY,
          lastLogin INTEGER
        )`
      );
      await runAsync(
        db,
        `CREATE TABLE IF NOT EXISTS limits (
          address TEXT PRIMARY KEY,
          lower_limit REAL NOT NULL CHECK (lower_limit >= 0),
          upper_limit REAL NOT NULL CHECK (upper_limit > lower_limit),
          updated_at INTEGER NOT NULL DEFAULT 0
        )`
      );
      await runAsync(
        db,
        'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)',
        [1, Math.floor(Date.now() / 1000)]
      );
      await runAsync(db, 'COMMIT');
    } catch (err) {
      await runAsync(db, 'ROLLBACK').catch(() => {});
      throw err;
    }
  }

  if (!applied.has(2)) {
    const cols = await allAsync(db, 'PRAGMA table_info(limits)');
    const hasUpdatedAt = cols.some((c) => c.name === 'updated_at');
    await runAsync(db, 'BEGIN IMMEDIATE');
    try {
      if (!hasUpdatedAt) {
        await runAsync(
          db,
          'ALTER TABLE limits ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0'
        );
      }
      await runAsync(
        db,
        'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)',
        [2, Math.floor(Date.now() / 1000)]
      );
      await runAsync(db, 'COMMIT');
    } catch (err) {
      await runAsync(db, 'ROLLBACK').catch(() => {});
      throw err;
    }
  }
}

/**
 * Return a singleton SQLite connection initialized with WAL mode and schema migrations.
 * Note: Application-level limits stored here are UI-only guardrails and are distinct
 * from smart-contract-enforced restrictions.
 */
async function getDb() {
  if (!globalThis.__anaktoDbPromise) {
    globalThis.__anaktoDbPromise = (async () => {
      const db = await new Promise((resolve, reject) => {
        const instance = new sqlite3.Database(dbPath, (err) => {
          if (err) reject(err);
          else resolve(instance);
        });
      });
      await runMigrations(db);
      return db;
    })().catch((err) => {
      globalThis.__anaktoDbPromise = null;
      throw err;
    });
  }
  return globalThis.__anaktoDbPromise;
}

/**
 * Fetch application-level spending limits for a normalized lowercase Ethereum address.
 */
export async function getLimitsByAddress(address) {
  const normalized = address.trim().toLowerCase();
  const db = await getDb();
  const row = await getAsync(
    db,
    'SELECT lower_limit, upper_limit, updated_at FROM limits WHERE address = ?',
    [normalized]
  );

  if (!row) {
    return {
      lowerLimit: null,
      upperLimit: null,
      updatedAt: null,
      enforcementScope: 'application-ui-only',
    };
  }

  return {
    lowerLimit: row.lower_limit,
    upperLimit: row.upper_limit,
    updatedAt: row.updated_at || null,
    enforcementScope: 'application-ui-only',
  };
}

/**
 * Atomically insert or update application-level spending limits for an address.
 */
export async function upsertLimits(address, lowerLimit, upperLimit) {
  const normalized = address.trim().toLowerCase();
  const nowSec = Math.floor(Date.now() / 1000);
  const db = await getDb();

  await runAsync(db, 'BEGIN IMMEDIATE');
  try {
    await runAsync(
      db,
      `INSERT INTO limits (address, lower_limit, upper_limit, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(address) DO UPDATE SET
         lower_limit = excluded.lower_limit,
         upper_limit = excluded.upper_limit,
         updated_at = excluded.updated_at`,
      [normalized, lowerLimit, upperLimit, nowSec]
    );
    await runAsync(db, 'COMMIT');
    return {
      lowerLimit,
      upperLimit,
      updatedAt: nowSec,
      enforcementScope: 'application-ui-only',
    };
  } catch (err) {
    await runAsync(db, 'ROLLBACK').catch(() => {});
    throw err;
  }
}
