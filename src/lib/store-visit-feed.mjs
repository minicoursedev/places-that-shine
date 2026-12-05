export function buildStoreVisitFeed(stores) {
  const visits = stores.flatMap(store => store.visitRecords.map((record, index) => {
    const { photo } = record;
    return {
      storeId: store.id,
      storeName: store.name,
      latlng: store.latlng,
      recordIndex: index + 1,
      recordedAt: record.recordedAt ?? null,
      excerpt: record.excerpt,
      author: record.author,
      source: record.source,
      url: record.url?.href,
      photo: photo && { ...photo, url: photo.url.pathname + photo.url.search + photo.url.hash },
      photoFirst: record.photoFirst,
    };
  }));
  visits.sort((a, b) => (b.recordedAt ?? '').localeCompare(a.recordedAt ?? ''));
  return { visits };
}

// The generated feed is ordered by recordedAt, newest first.
export function latestVisitPerStore(visits) {
  const seen = new Set();
  return visits.filter(visit => {
    if (!visit.recordedAt || seen.has(visit.storeId)) return false;
    seen.add(visit.storeId);
    return true;
  });
}
