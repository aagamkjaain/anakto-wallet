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
 * Execute a callback with an open SQLite database connection, ensuring the
 * limits table exists and the connection is always closed afterwards.
 */
async function withDb(fn) {
  const db = await new Promise((resolve, reject) => {
    const instance = new sqlite3.Database(dbPath, (err) => {
      if (err) reject(err);
      else resolve(instance);
    });
  });

  try {
    await new Promise((resolve, reject) => {
      db.run(
        `CREATE TABLE IF NOT EXISTS limits (
          address TEXT PRIMARY KEY,
          lower_limit REAL,
          upper_limit REAL
        )`,
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });

    return await fn(db);
  } finally {
    await new Promise((resolve) => {
      db.close(() => resolve());
    });
  }
}

/**
 * Fetch spending limits for a normalized lowercase Ethereum address.
 */
export async function getLimitsByAddress(address) {
  const normalized = address.trim().toLowerCase();
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        db.get(
          `SELECT lower_limit, upper_limit FROM limits WHERE address = ?`,
          [normalized],
          (err, row) => {
            if (err) reject(err);
            else if (row) {
              resolve({
                lowerLimit: row.lower_limit,
                upperLimit: row.upper_limit,
              });
            } else {
              resolve({ lowerLimit: null, upperLimit: null });
            }
          }
        );
      })
  );
}

/**
 * Insert or update spending limits for a normalized lowercase Ethereum address.
 */
export async function upsertLimits(address, lowerLimit, upperLimit) {
  const normalized = address.trim().toLowerCase();
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        db.run(
          `INSERT OR REPLACE INTO limits (address, lower_limit, upper_limit) VALUES (?, ?, ?)`,
          [normalized, lowerLimit, upperLimit],
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      })
  );
}
