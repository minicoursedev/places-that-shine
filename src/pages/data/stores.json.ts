import source from '../../../data/stores.json';
import { stores } from '../../lib/oshen-stores';
import { indexEntry } from '../../lib/store-public.mjs';

export function GET() {
  return Response.json({ copyright: source.copyright, stores: stores.map(indexEntry) });
}
