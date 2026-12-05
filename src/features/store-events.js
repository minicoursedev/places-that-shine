import { storeEventPath, storeEvents } from '../lib/store-events.js';

const events = storeEvents.map(event => ({
  ...event,
  start: event.startsAt === undefined ? -Infinity : Date.parse(event.startsAt),
  end: event.endsAt === undefined ? Infinity : Date.parse(event.endsAt),
  storeIds: new Set(event.groups.flatMap(group => group.storeIds)),
}));

export function createStoreEventFilter(directory, pageEventId, onChange) {
  const tripList = directory.querySelector('#store-trips-list');
  const emptyTrips = directory.querySelector('#store-trips-empty');
  const groupSelect = directory.querySelector('.store-event-group select');
  let available = [];
  let selected;
  let timer;

  function sync() {
    clearTimeout(timer);
    const now = Date.now();
    const next = events.filter(event => event.start <= now && now < event.end);
    const url = new URL(location.href);
    const legacyId = url.searchParams.get('event');
    const nextSelected = next.find(event => event.id === (pageEventId || legacyId));
    url.searchParams.delete('event');
    if ((nextSelected?.id || '') !== pageEventId) {
      url.pathname = nextSelected ? storeEventPath(nextSelected.id) : '/stores/';
      location.replace(url);
      return;
    }
    if (legacyId !== null) history.replaceState(history.state, '', url);
    selected = nextSelected;
    const listed = next.filter(event => event.showInTrips !== false);
    if (tripList && (listed.length !== available.length || listed.some((event, i) => event !== available[i]))) {
      available = listed;
      tripList.replaceChildren(...available.map(event => {
        const row = document.createElement('li');
        const link = document.createElement('a');
        link.href = storeEventPath(event.id);
        link.dataset.clickLabel = '查看店家行程';
        link.dataset.clickItem = event.id;
        link.textContent = event.name;
        row.append(link);
        return row;
      }));
      tripList.hidden = !available.length;
      emptyTrips.hidden = available.length > 0;
    }
    const boundary = Math.min(...events.flatMap(event => [event.start, event.end]).filter(time => time > now));
    if (Number.isFinite(boundary)) timer = setTimeout(sync, Math.min(boundary - now, 2_147_483_647));
  }

  groupSelect?.addEventListener('change', onChange);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  window.addEventListener('pageshow', sync);
  sync();

  return {
    get selected() { return selected; },
    includes(id) {
      if (!selected) return true;
      const group = selected.groups.find(group => group.name === groupSelect?.value);
      return group ? group.storeIds.includes(id) : selected.storeIds.has(id);
    },
  };
}
