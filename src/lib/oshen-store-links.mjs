const CITY_PREFIX = /^(?:\d{3}(?:-?\d{2,3})?\s*)?([\p{Script=Han}]{2}[縣市])/u;
const MAP_HASH_PREFIX = '#map/';
const LOCATE_HASH_PREFIX = '#locate/';

export const STORE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const storeMapCenterParam = 'center';

export function storeCategoryPath(category) {
  return `/stores/categories/${encodeURIComponent(category)}/`;
}

export function storePath(id) {
  return `/stores/${id}/`;
}

export function storeMapPath(id) {
  return `/stores/${MAP_HASH_PREFIX}${id}`;
}

export function storeLocatePath(id) {
  return `/stores/${LOCATE_HASH_PREFIX}${id}`;
}

function idFromHash(hash, prefix) {
  const id = hash.startsWith(prefix) ? hash.slice(prefix.length) : '';
  return STORE_ID.test(id) ? id : null;
}

export const storeMapId = hash => idFromHash(hash, MAP_HASH_PREFIX);
export const storeLocateId = hash => idFromHash(hash, LOCATE_HASH_PREFIX);

export function storeCity(address, store) {
  if (store?.addressRegion) return store.addressRegion.normalize('NFKC').replaceAll('台', '臺').trim();
  if (store?.addressCountry && store.addressCountry !== 'TW') return '';
  return address.normalize('NFKC').replaceAll('台', '臺').trim().match(CITY_PREFIX)?.[1] || '';
}
