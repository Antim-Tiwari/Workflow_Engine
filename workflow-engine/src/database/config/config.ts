import { buildDbConfig } from './db-options';

const dbConfig = buildDbConfig(process.env);

const config = {
  development: dbConfig,
  test: dbConfig,
  production: dbConfig,
};

export default config;
