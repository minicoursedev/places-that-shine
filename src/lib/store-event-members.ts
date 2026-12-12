import { stores } from './oshen-stores';
import { readStores } from './oshen-store-data';
import type { StoreEvent } from './store-events.js';
import { eventMembers, independentFeed } from './store-event-rules.mjs';

// Build only. Do not import the complete catalogues into the browser bundle.
const feeds = import.meta.glob('../../public/data/*-stores.json', { eager: true, import: 'default' });

export function storesForEvent(event: StoreEvent): typeof stores {
  const path = independentFeed(event);
  const data = path && feeds['../../public' + path];
  const independent = data ? readStores(data, import.meta.env.SITE, { independent: true }) : undefined;
  return eventMembers(event, stores, independent);
}
