/**
 * Short vertical (1080x1920) de achadinhos: roteiro, narração no ElevenLabs e
 * montagem com ffmpeg. Os quadros são desenhados com sharp a partir da foto
 * tratada da vitrine (`public/achados/img/<id>.webp`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { getDb } from '../database/db.js';
import type { OfferRow } from '../database/offers.js';
import { PUBLIC_DIR, STORAGE_DIR } from '../config/index.js';
import { shortTitle } from '../publisher/site.js';
import { logger } from '../utils/logger.js';

export const VIDEO_DIR = path.join(STORAGE_DIR, 'videos');
const PHOTO_DIR = path.join(PUBLIC_DIR, 'achados', 'img');
const W = 1080;
const H = 1920;
const FPS = 30;

const BLUE = '#2547D0';
const PINK = '#FF8AA8';
const CELLS = ['#D8F26B', '#FFC9A3', '#BFE3FF', '#FFC2D2'];
const FONT = "'DejaVu Sans', sans-serif";

export interface Scene {
  /** Texto falado pela narração. */
  speech: string;
  offer?: OfferRow;
  /** Texto grande das cenas sem produto (abertura e fechamento). */
  headline?: string;
}

export interface ShortPlan {
  slug: string;
  title: string;
  scenes: Scene[];
}

// ---------------------------------------------------------------------------
// Seleção e roteiro
// ---------------------------------------------------------------------------

interface Theme {
  slug: string;
  /** Como a abertura chama o grupo: "coisas de cozinha". */
  label: string;
  match: RegExp;
  maxPrice?: number;
}

export const THEMES: Theme[] = [
  { slug: 'cozinha', label: 'coisas de cozinha', match: /pote|marmita|panela|utens|tempero|cozinha|copo|garrafa|escorredor|tábua/i },
  { slug: 'beleza', label: 'achados de beleza', match: /maquiagem|batom|gloss|cílios|cilios|esmalte|unha|skin|sérum|serum|hidratante|perfume|cabelo|shampoo|máscara|escova/i },
  { slug: 'organizacao', label: 'organizadores', match: /organizador|nicho|prateleira|caixa|cesto|porta/i },
  { slug: 'ate-50', label: 'achados até 50 reais', match: /.*/, maxPrice: 50 },
];

function hasPhoto(offer: OfferRow): boolean {
  return fs.existsSync(path.join(PHOTO_DIR, `${offer.id}.webp`));
}

export function pickOffers(theme: Theme, count = 5): OfferRow[] {
  const rows = getDb()
    .prepare("SELECT * FROM offers WHERE feed_at IS NOT NULL ORDER BY discount DESC, sold DESC")
    .all() as OfferRow[];
  return rows
    .filter((o) => !/brinquedo|infantil/i.test(o.title))
    .filter((o) => theme.match.test(o.title) && (!theme.maxPrice || o.price <= theme.maxPrice) && hasPhoto(o))
    .slice(0, count);
}

const ORDINALS = ['Primeiro', 'Depois', 'Esse aqui', 'Olha esse', 'E pra fechar'];

/** "49,9" vira "49 reais e 90", que a voz lê sem tropeçar. */
export function spokenPrice(value: number): string {
  const reais = Math.floor(value);
  const cents = Math.round((value - reais) * 100);
  return cents ? `${reais} reais e ${cents}` : `${reais} reais`;
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Roteiro de template: só usa nome, preço e desconto que estão no banco, para
 * nunca afirmar algo que a oferta não diz.
 */
export function buildPlan(theme: Theme, offers: OfferRow[]): ShortPlan {
  const n = offers.length;
  const scenes: Scene[] = [
    { headline: `${n} ${theme.label}`, speech: `Separei ${n} ${theme.label} que achei na Shopee. Vem ver os preços.` },
  ];
  offers.forEach((offer, i) => {
    const name = shortTitle(offer.title);
    const ordinal = i === n - 1 ? ORDINALS[4] : ORDINALS[i] ?? ORDINALS[3];
    const discount = offer.discount >= 10 ? ` Com ${Math.round(offer.discount)} por cento de desconto.` : '';
    scenes.push({ offer, speech: `${ordinal}: ${name}. Hoje estava ${spokenPrice(offer.price)}.${discount}` });
  });
  scenes.push({
    headline: 'Links na vitrine',
    speech: 'Os links estão na nossa vitrine, banca de achadinhos ponto com ponto b r. Preço muda rápido, então confere lá.',
  });
  const date = new Date().toISOString().slice(0, 10);
  return { slug: `${date}-${theme.slug}`, title: `${n} ${theme.label} na Shopee`, scenes };
}

// ---------------------------------------------------------------------------
// Narração (ElevenLabs)
// ---------------------------------------------------------------------------

export const ELEVEN_MODEL = process.env.ELEVENLABS_MODEL ?? 'eleven_multilingual_v2';

export async function synthesize(text: string, outFile: string, voiceId: string): Promise<void> {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'audio/mpeg' };
  if (process.env.ELEVENLABS_API_KEY) headers['xi-api-key'] = process.env.ELEVENLABS_API_KEY;
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      text,
      model_id: ELEVEN_MODEL,
      language_code: 'pt',
      voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.3, use_speaker_boost: true },
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
  fs.writeFileSync(outFile, Buffer.from(await res.arrayBuffer()));
}

/** Sem chave: silêncio do tamanho aproximado da fala, para testar a montagem. */
function silence(text: string, outFile: string): void {
  const seconds = Math.max(2.5, text.split(/\s+/).length / 2.6);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', seconds.toFixed(2), '-q:a', '9', outFile]);
}

function duration(file: string): number {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString();
  return Number.parseFloat(out);
}

// ---------------------------------------------------------------------------
// Quadros
// ---------------------------------------------------------------------------

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Quebra em linhas de até `max` caracteres. */
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if ((line + ' ' + word).trim().length > max && line) {
      lines.push(line);
      line = word;
    } else line = (line + ' ' + word).trim();
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function textLines(lines: string[], x: number, y: number, size: number, color: string, weight = 700): string {
  return lines
    .map((l, i) => `<text x="${x}" y="${y + i * size * 1.15}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="middle">${esc(l)}</text>`)
    .join('');
}

function awning(): string {
  const stripes = Array.from({ length: 12 }, (_, i) =>
    `<rect x="${i * 90}" y="0" width="90" height="150" fill="${i % 2 ? '#FFD84A' : BLUE}"/>` +
    `<circle cx="${i * 90 + 45}" cy="150" r="45" fill="${i % 2 ? '#FFD84A' : BLUE}"/>`).join('');
  return stripes;
}

async function titleFrame(headline: string, sub: string, outFile: string): Promise<void> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="100%" height="100%" fill="${BLUE}"/>
    ${awning()}
    <rect x="90" y="740" width="900" height="440" rx="36" fill="${PINK}" transform="rotate(-3 540 960)"/>
    ${textLines(wrap(headline, 14), 540, wrap(headline, 14).length > 1 ? 935 : 995, 110, '#FFFFFF')}
    <text x="540" y="1520" font-family="${FONT}" font-size="54" fill="#FFFFFF" text-anchor="middle">${esc(sub)}</text>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(outFile);
}

async function productFrame(offer: OfferRow, index: number, total: number, outFile: string): Promise<void> {
  const cell = CELLS[index % CELLS.length];
  const photo = await sharp(path.join(PHOTO_DIR, `${offer.id}.webp`)).resize(860, 860, { fit: 'contain', background: '#FFFFFF' }).png().toBuffer();
  const name = wrap(shortTitle(offer.title), 22);
  const old = offer.original_price && offer.original_price > offer.price ? formatBRL(offer.original_price) : '';
  const badge = offer.discount >= 10
    ? `<circle cx="900" cy="420" r="110" fill="${PINK}"/><text x="900" y="440" font-family="${FONT}" font-size="64" font-weight="700" fill="#FFFFFF" text-anchor="middle">-${Math.round(offer.discount)}%</text>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="100%" height="100%" fill="${cell}"/>
    ${awning()}
    <rect x="90" y="300" width="900" height="900" rx="28" fill="#FFFFFF"/>
    ${badge}
    <text x="540" y="1290" font-family="${FONT}" font-size="40" fill="#1A1A1A" text-anchor="middle">${index + 1} de ${total}</text>
    ${textLines(name, 540, 1380, 62, '#1A1A1A')}
    <g transform="rotate(-4 540 1660)">
      <rect x="250" y="1560" width="580" height="210" rx="18" fill="#C89B62"/>
      <circle cx="540" cy="1585" r="14" fill="#D23B3B"/>
      ${old ? `<text x="540" y="1640" font-family="${FONT}" font-size="40" fill="#5A4024" text-anchor="middle" text-decoration="line-through">${esc(old)}</text>` : ''}
      <text x="540" y="${old ? 1730 : 1700}" font-family="${FONT}" font-size="96" font-weight="700" fill="#1A1A1A" text-anchor="middle">${esc(formatBRL(offer.price))}</text>
    </g>
    <text x="540" y="1860" font-family="${FONT}" font-size="30" fill="#1A1A1A" text-anchor="middle">Preço consultado em ${new Date().toLocaleDateString('pt-BR')}. Link de afiliado.</text>
  </svg>`;
  await sharp(Buffer.from(svg)).composite([{ input: photo, left: 110, top: 320 }]).png().toFile(outFile);
}

// ---------------------------------------------------------------------------
// Montagem
// ---------------------------------------------------------------------------

export interface RenderOptions {
  voiceId?: string;
  /** Sem narração real (teste de montagem). */
  silent?: boolean;
}

export async function renderShort(plan: ShortPlan, opts: RenderOptions = {}): Promise<string> {
  const dir = path.join(VIDEO_DIR, plan.slug);
  fs.mkdirSync(dir, { recursive: true });
  const total = plan.scenes.filter((s) => s.offer).length;
  const clips: string[] = [];
  let productIndex = 0;

  for (const [i, scene] of plan.scenes.entries()) {
    const frame = path.join(dir, `frame-${i}.png`);
    const audio = path.join(dir, `voice-${i}.mp3`);
    const clip = path.join(dir, `clip-${i}.mp4`);

    if (scene.offer) await productFrame(scene.offer, productIndex++, total, frame);
    else await titleFrame(scene.headline ?? '', i === 0 ? 'Banca de Achadinhos' : 'bancadeachadinhos.com.br', frame);

    if (opts.silent || !opts.voiceId) silence(scene.speech, audio);
    else await synthesize(scene.speech, audio, opts.voiceId);

    const seconds = duration(audio) + 0.35;
    const frames = Math.ceil(seconds * FPS);
    // Zoom lento até 6%: dá movimento sem esconder o produto.
    const zoom = `zoompan=z='min(1+0.06*on/${frames},1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=${FPS}`;
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-loop', '1', '-i', frame, '-i', audio,
      '-filter_complex', `[0:v]scale=${W * 2}:${H * 2},${zoom},format=yuv420p[v];[1:a]apad=pad_dur=0.35,aresample=44100[a]`,
      '-map', '[v]', '-map', '[a]', '-t', seconds.toFixed(2),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-ac', '2',
      clip,
    ]);
    clips.push(clip);
    logger.info(`Cena ${i + 1}/${plan.scenes.length} pronta (${seconds.toFixed(1)}s)`);
  }

  const list = path.join(dir, 'clips.txt');
  fs.writeFileSync(list, clips.map((c) => `file '${c}'`).join('\n'));
  const out = path.join(VIDEO_DIR, `${plan.slug}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out]);
  fs.writeFileSync(path.join(VIDEO_DIR, `${plan.slug}.txt`), plan.scenes.map((s) => s.speech).join('\n'));
  return out;
}
