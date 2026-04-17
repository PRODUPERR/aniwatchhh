// pages/api/stream.js
// Uses AnimePahe — the main working anime source in April 2026
// Server-side fetch bypasses CORS completely

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { title, episode = '1' } = req.query;
  if (!title) return res.status(400).json({ error: 'title required' });

  const epNum = parseInt(episode) || 1;
  const PAHE = 'https://animepahe.ru';
  const H = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Referer': PAHE + '/',
    'Origin': PAHE,
  };

  try {
    // 1. Search for anime
    const sr = await fetch(`${PAHE}/api?m=search&q=${encodeURIComponent(title)}`, {
      headers: H, signal: AbortSignal.timeout(12000),
    });
    if (!sr.ok) throw new Error('AnimePahe search failed: ' + sr.status);
    const sd = await sr.json();
    if (!sd?.data?.length) return res.status(404).json({ error: 'Not found on AnimePahe', sources: [] });

    const anime = sd.data[0];

    // 2. Get episode list (paginate if needed)
    let page = 1;
    let targetEp = null;
    while (!targetEp) {
      const er = await fetch(`${PAHE}/api?m=release&id=${anime.session}&sort=episode_asc&page=${page}`, {
        headers: H, signal: AbortSignal.timeout(10000),
      });
      if (!er.ok) break;
      const ed = await er.json();
      if (!ed?.data?.length) break;
      targetEp = ed.data.find(e => Math.round(e.episode) === epNum);
      if (!targetEp && ed.next_page_url) { page++; } else break;
    }
    if (!targetEp) return res.status(404).json({ error: `Episode ${epNum} not found`, sources: [] });

    // 3. Get Kwik embed links
    const lr = await fetch(`${PAHE}/api?m=links&id=${anime.session}&session=${targetEp.session}&p=kwik`, {
      headers: H, signal: AbortSignal.timeout(10000),
    });
    if (!lr.ok) throw new Error('Links fetch failed: ' + lr.status);
    const ld = await lr.json();
    if (!ld?.data) return res.status(404).json({ error: 'No stream links', sources: [] });

    // Build sources array from quality map
    const sources = [];
    for (const qualityObj of ld.data) {
      for (const [quality, links] of Object.entries(qualityObj)) {
        if (links.kwik) {
          sources.push({ url: links.kwik, quality: quality + 'p', isEmbed: true, provider: 'AnimePahe' });
        }
      }
    }
    sources.sort((a, b) => parseInt(b.quality) - parseInt(a.quality));

    return res.status(200).json({ sources, title: anime.title, episode: targetEp.episode });

  } catch (e) {
    return res.status(503).json({ error: e.message, sources: [] });
  }
}
