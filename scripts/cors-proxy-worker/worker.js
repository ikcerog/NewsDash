// Cloudflare Worker: a CORS proxy NewsDash owns and controls, instead of
// depending on third-party free proxies (corsproxy.io, allorigins.win,
// codetabs, thingproxy) that rot/die/change behavior with no warning —
// which is exactly what happened to all 4 of those at once.
//
// Deploy: Cloudflare dashboard -> Workers & Pages -> Create Worker ->
// paste this in -> Deploy. Free tier: 100,000 requests/day, no card needed.
// Usage matches the existing proxy convention this app already uses:
//   https://<your-worker>.workers.dev/?url=<encoded target URL>
//
// Give the resulting *.workers.dev URL to Claude to wire into
// public/app.js's CORS_PROXIES array.

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = url.searchParams.get('url');

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders() });
    }
    if (!target) {
      return new Response('Missing "url" query param', { status: 400, headers: corsHeaders() });
    }

    let targetUrl;
    try {
      targetUrl = new URL(target);
    } catch {
      return new Response('Invalid "url" param', { status: 400, headers: corsHeaders() });
    }
    // Only ever proxy plain web fetches — not a general-purpose open relay.
    if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
      return new Response('Only http(s) URLs are allowed', { status: 400, headers: corsHeaders() });
    }

    try {
      const upstream = await fetch(targetUrl.toString(), {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NewsDashProxy/1.0)' },
        redirect: 'follow',
      });
      const body = await upstream.arrayBuffer();
      return new Response(body, {
        status: upstream.status,
        headers: {
          ...corsHeaders(),
          'Content-Type': upstream.headers.get('Content-Type') || 'text/plain; charset=utf-8',
        },
      });
    } catch (err) {
      return new Response(`Upstream fetch failed: ${err.message}`, { status: 502, headers: corsHeaders() });
    }
  },
};

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': '*',
  };
}
