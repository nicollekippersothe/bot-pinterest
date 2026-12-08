/**
 * Endereço da vitrine: em bancadeachadinhos.vercel.app a página inicial e o
 * sitemap saem de /achados/, sem o prefixo na barra do navegador.
 * Nos outros endereços (bot-pinterest.vercel.app) nada muda.
 */
import { next, rewrite } from '@vercel/functions';

const SITE_HOST = 'bancadeachadinhos.vercel.app';

export const config = { matcher: ['/', '/sitemap.xml'] };

export default function middleware(request: Request): Response {
  const url = new URL(request.url);
  if (url.hostname !== SITE_HOST) return next();
  url.pathname = url.pathname === '/sitemap.xml' ? '/achados/sitemap.xml' : '/achados/';
  return rewrite(url);
}
