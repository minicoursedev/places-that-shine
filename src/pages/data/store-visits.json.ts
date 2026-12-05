import { stores } from '../../lib/oshen-stores';
import { buildStoreVisitFeed } from '../../lib/store-visit-feed.mjs';

export function GET() {
  return Response.json(buildStoreVisitFeed(stores));
}
