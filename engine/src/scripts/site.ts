/**
 * Gera a vitrine estática em `public/achados/` a partir do banco.
 *
 *   npm run engine:site
 *
 * Roda no GitHub Actions logo depois do feed; o commit dispara o deploy da Vercel.
 */
import { closeDb } from '../database/db.js';
import { buildSite } from '../publisher/site.js';
import { logger } from '../utils/logger.js';

try {
  await buildSite();
} catch (error) {
  logger.error((error as Error).message);
  process.exitCode = 1;
} finally {
  closeDb();
}
