import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { logger } from '../utils/logger.js';

const run = promisify(execFile);

/**
 * Vídeo curto do pin: 5 s de zoom lento sobre a imagem já pronta (frase e marca
 * inclusas). O Pinterest dá mais alcance a vídeo do que a imagem parada, e isto
 * não depende de vídeo da Shopee nem de IA.
 *
 * 720x1080 (2:3) e CRF 26 deixam o arquivo em ~430 KB: cabe no limite de 5 MB do
 * plano gratuito do Make e não incha o repositório, onde `public/pins/` é versionado.
 *
 * Precisa de `ffmpeg` no PATH (vem instalado no runner do GitHub). Sem ele, ou
 * em qualquer falha, devolve null e o pin segue só com a imagem.
 */
export async function buildPinVideo(pinPath: string): Promise<string | null> {
  const out = pinPath.replace(/\.[a-z]+$/i, '.mp4');
  const filter = [
    'scale=1600:2400',
    "zoompan=z='min(zoom+0.0008,1.1)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=150:s=720x1080:fps=30",
    'format=yuv420p',
  ].join(',');

  try {
    await run('ffmpeg', [
      '-loglevel', 'error', '-y',
      '-loop', '1', '-i', pinPath,
      '-vf', filter, '-t', '5',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '26',
      '-movflags', '+faststart', out,
    ], { timeout: 120_000 });
    return out;
  } catch (error) {
    logger.warn(`Vídeo de ${path.basename(pinPath)} não gerado: ${(error as Error).message.split('\n')[0]}`);
    return null;
  }
}
