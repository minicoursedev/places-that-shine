/**
 * @typedef {Object} StoreEvent
 * @property {'route' | 'map' | 'collection'} type
 * @property {'standard' | 'video' | 'itinerary'} detailMode
 * @property {string[]} [plainTitleStoreIds] Show plain titles in map details for these members.
 * @property {string} id
 * @property {string} name
 * @property {string} [series]
 * @property {{ title: string, description: string }} [seo]
 * @property {string} [startsAt]
 * @property {string} [endsAt]
 * @property {string} [organizerUrl]
 * @property {string} [sourceUrl]
 * @property {boolean} [showInTrips] Whether the event appears in the cultural trips list.
 * @property {string} [tripHeading] Optional heading in the trips list, independent of SEO series.
 * @property {string} [tripLabel] Optional label in the trips list.
 * @property {number} [tripOrder] Optional order within a trips-list heading.
 * @property {string} [storeFeed] Independent same-origin store catalogue under /data/.
 * @property {string} [gameUrl] Optional game for this event.
 * @property {string[]} [sharedStoreIds] Existing directory stores included alongside an independent catalogue.
 * @property {{ name: string, links: { label: string, href: string }[] }} [person]
 * @property {{ storeId: string, scale: number }[]} [standaloneMarkers] Store pins that remain outside clusters.
 * @property {{ storeId: string, scale: number }[]} [portraitMarkers] Store pins with a scaled portrait that can participate in clusters.
 * @property {boolean} [connectMarkers]
 * @property {number} [disableClusteringAtZoom] Use 0 to show individual markers at every zoom.
 * @property {boolean} [compactControls] Put the introduction toggle by the groups and the return link in the bottom toolbar.
 * @property {string | (string | { text: string, storeId: string })[]} [introduction]
 * @property {{ label: string, href: string }[]} [introductionLinks]
 * @property {boolean} [introductionOpen]
 * @property {'walk-records'} [itineraryFormat] Display ordered stops with their original walk notes.
 * @property {StoreEventItineraryItem[]} [itinerary]
 * @property {string} [shareImageAlt]
 * @property {boolean} [generatedShareImage]
 * @property {string} [shareImageHeader]
 * @property {string} [shareImageCaption]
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
