// Small fetch helper for the digest's outside sources. Every source is free and
// public; we identify ourselves (the Weather Service asks for this) and give up
// after 15 seconds so one slow site can't hold up the run.
const USER_AGENT = `FamilyHubDigest/1.0 (${process.env.DIGEST_CONTACT || 'private family app'})`;

async function get(url, { accept = '*/*', timeoutMs = 15000 } = {}) {
  const resp = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: accept },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!resp.ok) throw new Error(`${new URL(url).host} answered ${resp.status}`);
  return resp;
}

const getJson = async (url) => (await get(url, { accept: 'application/geo+json, application/json' })).json();
const getText = async (url) => (await get(url, { accept: 'application/rss+xml, application/xml, text/xml' })).text();

module.exports = { getJson, getText };
