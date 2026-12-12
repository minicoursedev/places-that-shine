// Only fields needed before opening a card belong in the directory index.
export function indexEntry(shop) {
  const { id, name, address, addressCountry, addressRegion, addressLocality, category,
    serviceType, latlng, verification, hasVisits, mapMarker } = shop;
  const marker = mapMarker && {
    image: mapMarker.image, width: mapMarker.width, height: mapMarker.height,
    artwork: mapMarker.artwork, type: mapMarker.type, portraitScale: mapMarker.portraitScale,
  };
  return { id, name, address, addressCountry, addressRegion, addressLocality, category,
    latlng, serviceType, verification: verification === false ? false : undefined,
    hasVisits: hasVisits || undefined, mapMarker: marker };
}

// Project the parsed model. Never spread a source record into the public feed.
export function detailEntry(shop) {
  const { id, name, address, category, openingHours, businessStatusNote, photos,
    logo, visitNote, visitUrl, visitRecords, socialLinks, contactLinks,
    sourceAddress, sourceEpisodes, sourceEpisodeLabels } = shop;
  const photo = p => p && ({ url: p.url.pathname + p.url.search, alt: p.alt, caption: p.caption });
  return {
    id, name, address, category, businessStatusNote,
    shopPhoto: logo && { ...photo(logo), status: 'verified' },
    productImages: photos.map(photo),
    openingHours,
    visitNote, visitUrl,
    visitRecords: visitRecords.map(v => ({ ...v, photo: photo(v.photo), photos: v.photos.map(photo) })),
    social: Object.fromEntries(socialLinks.map(link => [link.icon.split('.')[0], link.url.href])),
    contact: Object.fromEntries(contactLinks.map(link => link.label === 'Email'
      ? ['email', link.url.pathname] : ['line', link.url.href])),
    sourceAddress: sourceAddress && { text: sourceAddress }, sourceEpisodes, sourceEpisodeLabels,
  };
}
