// The browsing style is independent of series membership and trip listing.
export function eventOptions(event) {
  const map = event?.type === 'map';
  return {
    searchOnly: map,
    autoLocate: !event || map,
    video: event?.detailMode === 'video',
    walk: event?.detailMode === 'itinerary',
    connect: event?.connectMarkers ?? (event?.type === 'route'),
  };
}

export function independentFeed(event) {
  const path = event?.storeFeed;
  if (!path) return;
  if (typeof path !== 'string' || !/^\/data\/[a-z0-9-]+-stores\.json$/.test(path)) {
    throw new Error('獨立店家資料路徑不正確');
  }
  return path;
}

// Keep the full catalogue available for browser-side filtering.
export function mergeCatalogue(event, main, independent) {
  if (!independentFeed(event)) return main;
  if (!independent) throw new Error('找不到獨立店家資料：' + event.storeFeed);
  const shared = new Set(event.sharedStoreIds);
  for (const shop of independent) shared.delete(shop.id);
  return [...independent, ...main.filter(shop => shared.has(shop.id))];
}

export function eventMembers(event, main, independent) {
  const ids = new Set(event.groups.flatMap(group => group.storeIds));
  return mergeCatalogue(event, main, independent).filter(shop => ids.has(shop.id));
}

/** @param {string} id */
export function storeEventPath(id) {
  return `/stores/events/${encodeURIComponent(id)}/`;
}
