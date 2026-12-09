import pino from 'pino';
import { env } from '../config/env';

/**
 * Logger terstruktur (pino).
 * Level diambil dari env agar produksi bisa lewat `LOG_LEVEL=warn`.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'pssp-nodejs-server' },
});
