// Deduplicação de notícias: id canônico estável (source + url + título normalizado + data).
import { createHash } from 'node:crypto';

function norm(s = '') {
  return String(s).toLowerCase().replace(/\s+/g, ' ').replace(/[^\p{L}\p{N} ]/gu, '').trim();
}
function canonicalUrl(u = '') {
  try {
    const url = new URL(u);
    url.hash = '';
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'].forEach((p) => url.searchParams.delete(p));
    return url.toString().replace(/\/$/, '');
  } catch { return norm(u); }
}
export function newsId(item) {
  const key = `${norm(item.source || item.source_name)}|${canonicalUrl(item.link || item.source_url || '')}|${norm(item.title)}|${(item.published_at || '').slice(0, 10)}`;
  return createHash('sha256').update(key).digest('hex').slice(0, 32);
}
export function dedupeNews(items = []) {
  const seen = new Set(); const out = [];
  for (const it of items) { const id = newsId(it); if (seen.has(id)) continue; seen.add(id); out.push({ ...it, id }); }
  return out;
}
