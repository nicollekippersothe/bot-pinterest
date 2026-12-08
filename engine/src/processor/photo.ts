import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { downloadImage } from './image.js';
import { logger } from '../utils/logger.js';

/**
 * Trata a foto do produto para a vitrine.
 *
 * As fotos da Shopee chegam cada uma de um jeito: fundo branco estourado, borda
 * branca larga, foto com o produto encostado na margem. Lado a lado na grade,
 * isso vira um mosaico desencontrado. Aqui todas passam pelo mesmo tratamento:
 *
 * 1. Corta a borda branca sobrando em volta do produto.
 * 2. Centraliza num quadrado com respiro igual para todas.
 * 3. Multiplica pela cor do papel do site: o branco vira o creme da página e o
 *    resto da foto fica praticamente igual. Produto em fundo branco passa a
 *    parecer fotografado no mesmo estúdio que os outros.
 * 4. Salva em WebP, que pesa bem menos que o JPEG original.
 *
 * Foto que não baixa não derruba nada: a vitrine cai para a URL da Shopee.
 */

const SIZE = 720;
const PADDING = 0.07;
/** Mesmo `--card` do site.css. */
const PAPER = { r: 248, g: 245, b: 239 };

export async function treatProductPhoto(sourceUrl: string, outFile: string): Promise<boolean> {
  if (fs.existsSync(outFile)) return true;

  let source: Buffer;
  try {
    source = await downloadImage(sourceUrl);
  } catch (error) {
    logger.warn(`Foto não baixou (${(error as Error).message}): ${sourceUrl}`);
    return false;
  }

  try {
    const flat = await sharp(source).rotate().flatten({ background: '#ffffff' }).toBuffer();

    // Só corta borda quase branca. Em foto sem borda o trim não acha nada e
    // devolve a imagem inteira.
    let trimmed = flat;
    try {
      trimmed = await sharp(flat).trim({ background: '#ffffff', threshold: 18 }).toBuffer();
    } catch {
      trimmed = flat;
    }

    const meta = await sharp(trimmed).metadata();
    const width = meta.width ?? SIZE;
    const height = meta.height ?? SIZE;
    // Foto que já ocupa o quadro (cena, banner) não ganha respiro: fica cortada
    // rente, como está. Respiro só para produto recortado em fundo branco.
    const wasTrimmed = width < ((await sharp(flat).metadata()).width ?? width) * 0.97
      || height < ((await sharp(flat).metadata()).height ?? height) * 0.97;
    const inner = Math.round(SIZE * (wasTrimmed ? 1 - PADDING * 2 : 1));

    const fitted = await sharp(trimmed)
      .resize(inner, inner, { fit: wasTrimmed ? 'contain' : 'cover', background: '#ffffff' })
      .toBuffer();

    const canvas = sharp({
      create: { width: SIZE, height: SIZE, channels: 3, background: '#ffffff' },
    }).composite([{ input: fitted, gravity: 'center' }]);

    const paper = await sharp({
      create: { width: SIZE, height: SIZE, channels: 3, background: PAPER },
    }).png().toBuffer();

    const base = await canvas.png().toBuffer();
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    await sharp(base)
      .composite([{ input: paper, blend: 'multiply' }])
      .webp({ quality: 80, effort: 5 })
      .toFile(outFile);
    return true;
  } catch (error) {
    logger.warn(`Falha ao tratar a foto ${sourceUrl}: ${(error as Error).message}`);
    return false;
  }
}
