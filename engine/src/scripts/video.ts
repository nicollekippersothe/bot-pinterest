/**
 * Gera um Short de achadinhos em storage/videos/.
 *
 *   npm run engine:video -- --theme=cozinha
 *   npm run engine:video -- --theme=beleza --silent   (sem narração, testa a montagem)
 *
 * A voz vem de ELEVENLABS_VOICE_ID; a chave, de ELEVENLABS_API_KEY.
 */
import { closeDb } from '../database/db.js';
import { THEMES, buildPlan, pickOffers, renderShort } from '../video/short.js';
import { logger } from '../utils/logger.js';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];

try {
  const theme = THEMES.find((t) => t.slug === (arg('theme') ?? 'cozinha'));
  if (!theme) throw new Error(`Tema desconhecido. Use: ${THEMES.map((t) => t.slug).join(', ')}`);
  const offers = pickOffers(theme, Number(arg('count') ?? 5));
  if (offers.length < 3) throw new Error(`Só ${offers.length} produtos com foto no tema ${theme.slug}.`);
  const plan = buildPlan(theme, offers);
  const voiceId = arg('voice') ?? process.env.ELEVENLABS_VOICE_ID;
  const silent = process.argv.includes('--silent') || !voiceId;
  if (silent) logger.warn('Sem narração (--silent ou sem ELEVENLABS_VOICE_ID).');
  const file = await renderShort(plan, { voiceId, silent });
  logger.info(`Vídeo pronto: ${file}`);
} catch (error) {
  logger.error((error as Error).message);
  process.exitCode = 1;
} finally {
  closeDb();
}
