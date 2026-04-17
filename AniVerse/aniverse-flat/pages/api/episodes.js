// pages/api/episodes.js
// Gets episode list from AnimePahe — works in 2026

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { title } = req.query;
  if (!title) return res.status(400).json({ error: 'title required' });

  const PAHE = 'https://animepahe.ru';
  const H = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'application/json',
    'Referer': PAHE + '/',
  };

  try {
    // Search for the anime
    const sr = await fetch(`${PAHE}/api?m=search&q=${encodeURIComponent(title)}`, {
      headers: H, signal: AbortSignal.timeout(10000),
    });
    if (!sr.ok) throw new Error('Search failed');
    const sd = await sr.json();
    if (!sd?.data?.length) return res.status(404).json({ episodes: [] });

    const anime = sd.data[0];

    // Get all episodes (up to page 3 to avoid timeout)
    const allEps = [];
    for (let page = 1; page <= 3; page++) {
      const er = await fetch(`${PAHE}/api?m=release&id=${anime.session}&sort=episode_asc&page=${page}`, {
        headers: H, signal: AbortSignal.timeout(8000),
      });
      if (!er.ok) break;
      const ed = await er.json();
      if (!ed?.data?.length) break;
      for (const ep of ed.data) {
        allEps.push({
          number: Math.round(ep.episode),
          title: `Episode ${Math.round(ep.episode)}`,
          episodeId: ep.session,
          animeSession: anime.session,
          snapshot: ep.snapshot || '',
        });
      }
      if (!ed.next_page_url) break;
    }

    return res.status(200).json({
      episodes: allEps,
      animeSession: anime.session,
      title: anime.title,
      totalEpisodes: anime.episodes,
    });

  } catch (e) {
    return res.status(503).json({ error: e.message, episodes: [] });
  }
}
