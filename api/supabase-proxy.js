// Vercel serverless proxy for Supabase Auth, PostgREST, Storage and Functions.
export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method || '')) {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const incoming = new URL(req.url || '/', 'https://' + (req.headers.host || 'localhost'));
  const path = incoming.searchParams.get('path') || '';
  const allowed = /^(auth\/v1|rest\/v1|storage\/v1|functions\/v1)(\/|$)/;
  if (!allowed.test(path) || path.includes('..') || path.startsWith('//')) {
    res.status(400).json({ error: 'Invalid Supabase API path' });
    return;
  }

  const base = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://esoekjjwsbtuyjkrbnam.supabase.co').replace(/\/$/, '');
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers || {})) {
    if (value == null || ['host', 'connection', 'content-length', 'transfer-encoding'].includes(key.toLowerCase())) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }

  try {
    const init = { method: req.method, headers, redirect: 'manual' };
    if (!['GET', 'HEAD'].includes(req.method || '')) {
      const chunks = [];
      for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      init.body = Buffer.concat(chunks);
    }

    const upstream = await fetch(base + '/' + path, init);
    res.statusCode = upstream.status;
    upstream.headers.forEach((value, key) => {
      if (!['transfer-encoding', 'connection', 'content-length', 'content-encoding', 'access-control-allow-origin', 'access-control-allow-credentials'].includes(key.toLowerCase())) {
        res.setHeader(key, value);
      }
    });
    res.setHeader('cache-control', 'no-store');
    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }
    res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) {
    console.error('Supabase proxy failure:', error);
    res.status(502).json({
      error: 'Supabase upstream request failed',
      detail: error?.message || 'Network error'
    });
  }
}
