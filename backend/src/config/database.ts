import { Pool, PoolConfig } from 'pg';

if (!process.env.VERCEL) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('dotenv').config();
  } catch (_) {}
}

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
const useSSL = isProduction || process.env.DB_SSL === 'true' || Boolean(process.env.DATABASE_URL);
const maxConnections = process.env.VERCEL ? 2 : 20;
const idleTimeoutMs = process.env.VERCEL ? 5000 : 30000;

const poolConfig: PoolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: maxConnections,
      idleTimeoutMillis: idleTimeoutMs,
      connectionTimeoutMillis: 10000,
      allowExitOnIdle: Boolean(process.env.VERCEL),
    }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432'),
      database: process.env.DB_NAME || 'expediente_clinico',
      user: process.env.DB_USER || process.env.USER || 'marcoantonio',
      password: process.env.DB_PASSWORD || '',
      ssl: useSSL ? { rejectUnauthorized: false } : undefined,
      max: maxConnections,
      idleTimeoutMillis: idleTimeoutMs,
      connectionTimeoutMillis: 5000,
      allowExitOnIdle: Boolean(process.env.VERCEL),
    };

const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

export default pool;
