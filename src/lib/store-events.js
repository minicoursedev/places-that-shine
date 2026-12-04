/**
 * @typedef {Object} StoreEvent
 * @property {string} id
 * @property {string} name
 * @property {string} [series]
 * @property {{ title: string, description: string }} [seo]
 * @property {string} [startsAt]
 * @property {string} [endsAt]
 * @property {string} [organizerUrl]
 * @property {string} [sourceUrl]
 * @property {boolean} [connectMarkers]
 * @property {number} [disableClusteringAtZoom] Use 0 to show individual markers at every zoom.
 * @property {boolean} [compactControls] Put the introduction toggle by the groups and the return link in the bottom toolbar.
 * @property {string | (string | { text: string, storeId: string })[]} [introduction]
 * @property {boolean} [introductionOpen]
 * @property {'walk-records'} [itineraryFormat] Display ordered stops with their original walk notes.
 * @property {StoreEventItineraryItem[]} [itinerary]
 * @property {string} [shareImageAlt]
 * @property {[number, number][]} [mapRoute] Road coordinates in latitude, longitude order.
 * @property {{ name: string, coordinates: [number, number], address?: string, label?: string }[]} [mapPlaces]
 * @property {StoreEventMapArea[]} [mapAreas]
 * @property {{ name: string, storeIds: string[], closedLoop?: boolean }[]} groups
 */

/**
 * @typedef {Object} StoreEventItineraryItem
 * @property {string} item
 * @property {string} [time]
 * @property {string} description
 * @property {string} [storeId]
 * @property {{ name: string, address: string, description: string, sourceUrl: string, phone?: string }[]} [places]
 */

/**
 * @typedef {Object} StoreEventMapArea
 * @property {string} name
 * @property {[number, number][]} coordinates Polygon vertices in latitude, longitude order.
 * @property {string} [color]
 * @property {string} [fillColor]
 * @property {'top' | 'bottom' | 'left' | 'right'} [labelDirection]
 * @property {[number, number]} [labelPosition]
 */
const files = import.meta.glob('../../public/data/store-events/*.json', { eager: true, import: 'default' });

/** @type {StoreEvent[]} */
export const storeEvents = Object.values(files);

/** @param {string} id */
export function storeEventPath(id) {
  return `/stores/events/${encodeURIComponent(id)}/`;
}
