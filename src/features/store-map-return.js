// Pass the visible map center and zoom only between pages in the same tab.
const key = 'store-map-return-view';

export function takeMapView() {
  try {
    const item = JSON.parse(sessionStorage.getItem(key));
    sessionStorage.removeItem(key);
    if (!item || item.to !== location.pathname || !document.referrer) return null;
    const from = new URL(document.referrer);
    const v = item.view;
    if (from.origin === location.origin && from.pathname === item.from && v &&
      Number.isFinite(v.lat) && Math.abs(v.lat) <= 90 && Number.isFinite(v.lng) &&
      Number.isFinite(v.zoom) && v.zoom >= 0 && v.zoom <= 19) return v;
  } catch { /* Storage can be unavailable in private browsing. */ }
  return null;
}

export function rememberMapViewOnClick(root, selector, getView) {
  root.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const link = event.target.closest?.(selector);
    if (!link || link.origin !== location.origin || (link.target && link.target !== '_self')) return;
    const view = getView(link);
    if (view) {
      try {
        sessionStorage.setItem(key, JSON.stringify({ from: location.pathname, to: link.pathname, view }));
      } catch { /* The link still works without storage. */ }
    }
  });
}
