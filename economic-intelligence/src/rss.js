// Minimal RSS/Atom parser (sem dependências; só o necessário, sem scraping).
function decode(s = '') {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/<[^>]+>/g, '').trim();
}
function tag(block, name) {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : '';
}
function attr(block, name, attrName) {
  const m = block.match(new RegExp(`<${name}[^>]*${attrName}=["']([^"']+)["']`, 'i'));
  return m ? decode(m[1]) : '';
}

export function parseRss(xml = '', { source, sourceName } = {}) {
  const items = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) || xml.match(/<entry[\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks) {
    const title = tag(b, 'title');
    if (!title) continue;
    const link = tag(b, 'link') || attr(b, 'link', 'href') || '';
    const pubDate = tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date') || null;
    const summary = tag(b, 'description') || tag(b, 'summary') || tag(b, 'content') || '';
    const parsedDate = pubDate ? new Date(pubDate) : null;
    const publishedAt = parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate.toISOString() : null;
    items.push({
      title,
      link: link.trim(),
      published_at: publishedAt,
      summary: summary.slice(0, 600),
      source,
      source_name: sourceName,
    });
  }
  return items;
}
