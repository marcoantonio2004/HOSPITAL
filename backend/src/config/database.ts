import { Pool, PoolConfig } from 'pg';

if (!process.env.VERCEL) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('dotenv').config();
  } catch (_) {}
}

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
const useSSL = isProduction || process.env.DB_SSL === 'true' || Boolean(process.env.DATABASE_URL);
const maxConnections = process.env.VERCEL ? 3 : 20;
const idleTimeoutMs = process.env.VERCEL ? 5000 : 30000;

function normalizeDatabaseUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return rawUrl;
  // En Vercel Serverless + Supabase Supavisor, Session Mode (:5432) limita a 15 clientes totales
  // y los contenedores congelados provocan EMAXCONNSESSION. Transaction Mode (:6543) usa el mismo
  // host/credenciales y soporta cientos de clientes concurrentes en serverless.
  if (process.env.VERCEL && /pooler\.supabase\.com:5432(\/|\?|$)/i.test(rawUrl)) {
    return rawUrl.replace(/pooler\.supabase\.com:5432/i, 'pooler.supabase.com:6543');
  }
  return rawUrl;
}

const resolvedDatabaseUrl = normalizeDatabaseUrl(process.env.DATABASE_URL);

const poolConfig: PoolConfig = resolvedDatabaseUrl
  ? {
      connectionString: resolvedDatabaseUrl,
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
