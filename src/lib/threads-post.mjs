const hosts = new Set(['threads.com', 'www.threads.com', 'threads.net', 'www.threads.net']);

export function threadsPostPermalink(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !hosts.has(url.hostname) || url.port || url.username || url.password) return null;
    const match = /^\/(?:@[\w.]+\/post|t)\/([A-Za-z0-9_-]+)\/?$/.exec(url.pathname);
    return match ? `https://www.threads.com/t/${match[1]}` : null;
  } catch {
    return null;
  }
}
