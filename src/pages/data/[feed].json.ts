import { readStores } from '../../lib/oshen-store-data';
import { indexEntry, detailEntry } from '../../lib/store-public.mjs';

export function getStaticPaths() {
  const files = import.meta.glob('../../../data/*-stores.json', { eager: true, import: 'default' });
  return Object.entries(files).map(([path, data]) => ({
    params: { feed: path.split('/').pop()!.slice(0, -5) }, props: { data },
  }));
}

export function GET({ props, site }) {
  const stores = readStores(props.data, site.href, { independent: true });
  return Response.json({ stores: stores.map(s => ({ ...indexEntry(s), ...detailEntry(s) })) });
}
