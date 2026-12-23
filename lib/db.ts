import { Pool } from "pg";

declare global {
  // Reuse singleton pool across Next.js HMR reloads to avoid exhausting Supabase session pooler (max 15)
  var __thinksyPgPool: Pool | undefined;
}

export function getDbPool(): Pool {
  if (!globalThis.__thinksyPgPool) {
    globalThis.__thinksyPgPool = new Pool({
      host: process.env.DB_HOST || "aws-0-ap-southeast-1.pooler.supabase.com",
      port: Number(process.env.DB_PORT || 5432),
      database: process.env.DB_DATABASE || "postgres",
      user: process.env.DB_USERNAME || "postgres.mtpnbviztquitgszrfel",
      password: process.env.DB_PASSWORD || "programermudaindonesia",
      ssl: { rejectUnauthorized: false },
      max: 4,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
    });
  }
  return globalThis.__thinksyPgPool;
}
