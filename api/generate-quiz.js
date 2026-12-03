// Vercel same-origin bridge to the existing Cloudflare Pages AI runtime.
// The Cloudflare project owns the Workers AI binding and provider credentials.
// Keep browser calls on /api/generate-quiz; do not expose provider secrets to clients.
export const config = {
  api: {
    bodyParser: { sizeLimit: '5mb' }
  }
};

const AI_BACKEND_URL = 'https://tr-kyain-lone.pages.dev/api/generate-quiz';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(204).end();
  }

  if (!['GET', 'POST'].includes(req.method || '')) {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ success: false, error: 'GET သို့မဟုတ် POST ကိုသာ လက်ခံပါသည်။' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 285000);

  try {
    const headers = { Accept: 'application/json' };
    const options = {
      method: req.method,
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: controller.signal
    };

    if (req.method === 'POST') {
      headers['Content-Type'] = 'application/json';
      options.body = typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body ?? {});
    }

    const upstream = await fetch(AI_BACKEND_URL, options);
    const responseBody = await upstream.text();

    res.statusCode = upstream.status;
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(responseBody);
  } catch (error) {
    console.error('AI quiz backend bridge failed:', error?.name || 'Error', error?.message || 'Unknown error');
    const timedOut = error?.name === 'AbortError';
    return res.status(timedOut ? 504 : 502).json({
      success: false,
      error: timedOut
        ? 'AI မေးခွန်းဖန်တီးမှု အချိန်ကျော်သွားပါသည်။ ထပ်မံကြိုးစားပါ။'
        : 'AI ဝန်ဆောင်မှုသို့ ချိတ်ဆက်၍မရပါ။ ခဏနေ ပြန်စမ်းပါ။'
    });
  } finally {
    clearTimeout(timeout);
  }
}
