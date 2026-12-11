/**
 * Escreve com IA a descrição dos produtos do catálogo que ainda estão com o texto
 * de template (ou sem texto). Não muda o status: o produto segue esperando o pin.
 *
 *   npm run engine:describe -- 300
 *
 * Usa a chave que existir (Anthropic ou Gemini). Para no primeiro limite de cota
 * (429), e o que faltou fica para a próxima execução.
 */
import { closeDb, getDb } from '../database/db.js';
import { updateOffer, type OfferRow } from '../database/offers.js';
import { generateCopy } from '../processor/copywriter.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

const requested = Number(process.argv[2]);
const limit = Number.isInteger(requested) && requested > 0 ? requested : 300;
/** Pausa entre chamadas, para caber na cota gratuita por minuto. */
const DELAY_MS = Number(process.env.DESCRIBE_DELAY_MS ?? 4_500);

try {
  if (!config.anthropicApiKey && !config.geminiApiKey) throw new Error('Sem chave de IA (ANTHROPIC_API_KEY ou GEMINI_API_KEY).');

  const rows = getDb()
    .prepare(
      `SELECT * FROM offers
        WHERE status != 'failed' AND (copy_source IS NULL OR copy_source = 'template')
        ORDER BY sold DESC NULLS LAST LIMIT ?`,
    )
    .all(limit) as OfferRow[];
  logger.info(`${rows.length} produto(s) sem descrição de IA.`);

  let written = 0;
  for (const row of rows) {
    let copy;
    try {
      copy = await generateCopy(row);
    } catch (error) {
      logger.warn(`Parando: ${(error as Error).message}`);
      break;
    }
    if (copy.source === 'template') continue;
    updateOffer(row.id, {
      pin_title: copy.pinTitle,
      pin_headline: copy.pinHeadline,
      pin_description: copy.pinDescription,
      hashtags: JSON.stringify(copy.hashtags),
      telegram_caption: copy.telegramCaption,
      copy_source: copy.source,
    });
    written++;
    if (written % 20 === 0) logger.info(`${written} descrições escritas...`);
    await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  }
  logger.success(`Descrições escritas: ${written} de ${rows.length}.`);
} catch (error) {
  logger.error((error as Error).message);
  process.exitCode = 1;
} finally {
  closeDb();
}
