import type { Dialect } from 'sequelize';

export interface DbConnectionConfig {
  dialect: Dialect;
  url?: string;
  uri?: string;
  host?: string;
  port?: number;
  username?: string;
  password?: string;
  database?: string;
  dialectOptions?: Record<string, unknown>;
  pool: {
    max: number;
    min: number;
    acquire: number;
    idle: number;
  };
}

/**
 * Builds Sequelize connection options from environment variables.
 * Uses DB_CONNECTION_STRING (Neon DB) when present, otherwise falls back
 * to DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, and DB_NAME.
 */
export function buildDbConfig(
  env: Record<string, string | undefined> = process.env,
): DbConnectionConfig {
  const connectionString = env.DB_CONNECTION_STRING?.trim();

  const requiresSsl =
    Boolean(
      connectionString &&
      /sslmode=(require|verify-ca|verify-full)|neon\.tech/i.test(
        connectionString,
      ),
    ) || env.NODE_ENV === 'production';

  const dialectOptions: Record<string, unknown> = requiresSsl
    ? {
        ssl: {
          require: true,
          rejectUnauthorized: false,
        },
      }
    : {};

  const pool = {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  };

  if (connectionString) {
    return {
      dialect: 'postgres',
      url: connectionString,
      uri: connectionString,
      dialectOptions,
      pool,
    };
  }

  return {
    dialect: 'postgres',
    host: env.DB_HOST || 'localhost',
    port: Number(env.DB_PORT) || 5432,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    dialectOptions,
    pool,
  };
}

const dbConfig = buildDbConfig(process.env);

const config = {
  development: dbConfig,
  test: dbConfig,
  production: dbConfig,
};

export default config;
