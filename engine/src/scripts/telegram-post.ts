/**
 * Publica as próximas ofertas no canal do Telegram.
 *
 *   npm run engine:telegram:post        # TELEGRAM_POSTS_PER_RUN (padrão 2)
 *   npm run engine:telegram:post -- 1   # só uma
 *
 * Roda separado do pipeline (workflow "Canal do Telegram", 5 vezes ao dia) e não
 * muda o status da oferta: só grava `telegram_message_id`, que impede repetir.
 */
import { closeDb } from '../database/db.js';
import { listNextForTelegram, updateOffer } from '../database/offers.js';
import { ensurePin } from '../publisher/feed.js';
import { isTelegramConfigured, publishToTelegram } from '../publisher/telegram.js';
import { logger } from '../utils/logger.js';

const requested = Number(process.argv[2] ?? process.env.TELEGRAM_POSTS_PER_RUN ?? 2);
const limit = Number.isInteger(requested) && requested > 0 ? requested : 2;
const DELAY_MS = 5_000;

try {
  if (!isTelegramConfigured()) {
    logger.warn('TELEGRAM_BOT_TOKEN ou TELEGRAM_CHANNEL_ID vazio: nada publicado no canal.');
  } else {
    const batch = listNextForTelegram(limit);
    if (batch.length === 0) logger.warn('Nenhuma oferta nova para o canal.');
    let sent = 0;
    for (const offer of batch) {
      const pin = await ensurePin(offer);
      if (!pin) continue;
      try {
        if (sent > 0) await new Promise((r) => setTimeout(r, DELAY_MS));
        const { messageId } = await publishToTelegram({ ...offer, pin_image_path: pin });
        updateOffer(offer.id, { telegram_message_id: messageId });
        sent += 1;
      } catch (error) {
        // Falha num produto não derruba o resto nem tira a oferta da vitrine.
        logger.error(`Telegram, oferta ${offer.id}: ${(error as Error).message}`);
      }
    }
    logger.info(`Canal: ${sent} de ${batch.length} publicadas.`);
  }
} finally {
  closeDb();
}
