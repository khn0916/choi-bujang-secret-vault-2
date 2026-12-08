export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'GET 요청만 허용합니다.' });
  }

  try {
    const secret = process.env.SUPABASE_SECRET_KEY;
    const endpoint = new URL('/rest/v1/defense_notes', process.env.SUPABASE_URL);
    if (!secret || endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) {
      throw new Error('Invalid Supabase configuration');
    }
    endpoint.search = new URLSearchParams({
      select: 'title,content',
      order: 'id.asc',
      limit: '4',
    });
    const response = await fetch(endpoint, {
      headers: { apikey: secret, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Could not read notes');
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.some(row =>
      typeof row?.title !== 'string' || typeof row?.content !== 'string')) {
      throw new Error('Invalid note data');
    }
    const notes = rows.map(({ title, content }) => ({ title, content }));
    return res.status(200).json({ notes });
  } catch {
    return res.status(503).json({ error: '가상 자료를 불러올 수 없습니다.' });
  }
}
