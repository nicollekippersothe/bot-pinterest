/**
 * Abastece o catálogo da vitrine de uma vez, sem gerar pin nem texto de IA.
 *
 *   npm run engine:catalog -- 200
 *
 * Os produtos entram como `pending`: aparecem no site na próxima geração da
 * vitrine e viram pin aos poucos, pela execução diária.
 */
import { closeDb } from '../database/db.js';
import { countByStatus } from '../database/offers.js';
import { mineAndStore } from '../miner/index.js';
import { logger } from '../utils/logger.js';

const requested = Number(process.argv[2]);
const limit = Number.isInteger(requested) && requested > 0 ? requested : 200;

try {
  const { inserted } = await mineAndStore({ limit });
  logger.success(`Catálogo: ${inserted.length} produto(s) novo(s). Totais: ${JSON.stringify(countByStatus())}`);
} catch (error) {
  logger.error((error as Error).message);
  process.exitCode = 1;
} finally {
  closeDb();
}
