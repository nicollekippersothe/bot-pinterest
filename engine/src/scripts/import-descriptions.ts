/**
 * Grava descrições escritas à mão (ou numa sessão com o Claude) a partir de um
 * TSV `id<TAB>descrição`. Título, hashtags e legenda vêm do template.
 *
 *   npm run engine:import-descriptions -- caminho/arquivo.tsv
 */
import fs from 'node:fs';
import { closeDb } from '../database/db.js';
import { findById, updateOffer } from '../database/offers.js';
import { buildFallbackCopy, PIN_DESCRIPTION_MAX, truncate } from '../processor/copywriter.js';
import { logger } from '../utils/logger.js';

const file = process.argv[2];
if (!file) throw new Error('Informe o arquivo TSV.');
let written = 0;
try {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const [id, text] = line.split('\t');
    const offer = id && text ? findById(Number(id)) : null;
    if (!offer) continue;
    const base = buildFallbackCopy(offer);
    updateOffer(offer.id, {
      pin_title: base.pinTitle,
      pin_description: truncate(text, PIN_DESCRIPTION_MAX),
      hashtags: JSON.stringify(base.hashtags),
      telegram_caption: base.telegramCaption,
      copy_source: 'claude',
    });
    written++;
  }
  logger.success(`${written} descrições gravadas.`);
} finally {
  closeDb();
}
