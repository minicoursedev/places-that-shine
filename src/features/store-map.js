import { element } from './store-dom.js';
import { createStorePin } from './store-pin.js';
import { eventOptions } from '../lib/store-event-rules.mjs';

const TAIWAN_BOUNDS = [[21.88, 117.97], [26.42, 122.05]];
const EVENT_AREA_LABEL_OFFSETS = { top: [0, -6], bottom: [0, 10], left: [-4, 0], right: [4, 0] };

function loadAsset(tag, url) {
  const node = element(tag);
  if (tag === 'link') {
    node.rel = 'stylesheet';
    node.href = url;
  } else {
    node.src = url;
  }
  return new Promise((resolve, reject) => {
    node.addEventListener('load', resolve, { once: true });
    node.addEventListener('error', () => {
      node.remove();
      reject(new Error(`無法載入地圖資源 ${url}`));
    }, { once: true });
    document.head.append(node);
  });
}

function storeCoordinates(shop) {
  return shop.latlng ? [shop.latlng.lat, shop.latlng.lng] : null;
}

function createMapLandmarkPicker(directory, areas, onChoose) {
  const trigger = element('button', 'store-action store-map-landmarks', '景點總覽');
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'dialog');
  const dialog = element('dialog', 'store-info-dialog store-map-landmark-dialog');
  dialog.id = 'store-map-landmark-dialog';
  trigger.setAttribute('aria-controls', dialog.id);

  const header = element('div', 'store-map-landmark-header');
  const title = element('h2', '', '景點總覽');
  title.id = 'store-map-landmark-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const close = element('button', 'store-action store-map-landmark-close', '×');
  close.type = 'button';
  close.autofocus = true;
  close.setAttribute('aria-label', '關閉景點總覽');
  close.addEventListener('click', () => dialog.close());
  header.append(title, close);

  function choose(name) {
    dialog.close();
    onChoose(name);
  }

  const overview = element('button', 'store-action store-map-landmark-overview', '回到全圖');
  overview.type = 'button';
  overview.addEventListener('click', () => choose());
  const list = element('ul', 'store-map-landmark-list');
  for (const [name, { point }] of areas) {
    const item = element('li');
    const option = element('button', 'store-map-landmark-option');
    option.type = 'button';
    option.dataset.clickLabel = '選取地圖景區';
    option.dataset.clickItem = name;
    const swatch = element('span', 'store-map-landmark-swatch');
    swatch.style.backgroundColor = point.options.fillColor;
    swatch.setAttribute('aria-hidden', 'true');
    option.append(swatch, element('span', '', name));
    option.addEventListener('click', () => choose(name));
    item.append(option);
    list.append(item);
  }

  dialog.append(header, overview, list);
  directory.append(dialog);
  trigger.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('close', () => trigger.focus({ preventScroll: true }));
  dialog.addEventListener('click', click => {
    if (click.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (click.clientX < left || click.clientX > right || click.clientY < top || click.clientY > bottom) {
      dialog.close();
    }
  });
  return trigger;
}

export async function createStoreMap(container, layout, message, sortCenterButton, sheet, mobile, onSelectMobileStore, event, walkStops) {
  const [{ default: L }] = await Promise.all([
    import('leaflet'),
    loadAsset('link', '/vendor/leaflet/leaflet.css?v=20261123-webp'),
    loadAsset('link', '/vendor/leaflet-markercluster/MarkerCluster.css'),
  ]);
  globalThis.L = L;
  await loadAsset('script', '/vendor/leaflet-markercluster/leaflet.markercluster.js');
  const map = L.map(container, {
    scrollWheelZoom: false, maxZoom: 19, zoomSnap: event?.mapAreas?.length ? .25 : 1,
  });
  let userMarker;
  let pendingFocus;
  let viewBeforeSheet;

  map.on('movestart', () => {
    if (container.classList.contains('has-store-sheet')) viewBeforeSheet = null;
  });

  function overlayPadding() {
    const controls = layout.getBoundingClientRect();
    const viewport = container.getBoundingClientRect();
    return mobile.matches
      ? L.point(0, Math.min(controls.top - viewport.top, viewport.height / 2))
      : L.point(controls.right - viewport.left, 0);
  }

  function centerView(position, zoom, avoidVisitPanel = false) {
    const padding = overlayPadding();
    if (avoidVisitPanel) {
      const view = container.getBoundingClientRect();
      const panel = layout.querySelector('.store-latest-visits')?.getBoundingClientRect();
      const x = view.left + (view.width + padding.x) / 2;
      const y = view.top + (view.height + padding.y) / 2;
      // Leave the pin, including its icon above the point, clear of the visit list.
      if (panel?.height && x >= panel.left - 20 && x <= panel.right + 20 &&
          y >= panel.top - 12 && y <= panel.bottom + 40) padding.y -= view.bottom - panel.top;
    }
    const center = map.project(position, zoom).subtract(padding.divideBy(2));
    map.setView(map.unproject(center, zoom), zoom, { animate: false });
  }

  function fitMapBounds(bounds, maxZoom, nearbyView = false) {
    const topLeft = overlayPadding().add([28, 28]);
    const bottomRight = L.point(28, 28);
    if (nearbyView) {
      const viewport = container.getBoundingClientRect();
      const visits = layout.querySelector('.store-latest-visits')?.getBoundingClientRect();
      if (visits?.height) {
        // Leave room for pins above the visit panel without consuming a short viewport.
        const available = Math.max(0, viewport.height - topLeft.y);
        bottomRight.y = Math.max(28, Math.min(viewport.bottom - visits.top + 28, available * .65));
      }
    }
    map.fitBounds(bounds, {
      animate: false,
      paddingTopLeft: topLeft,
      paddingBottomRight: bottomRight,
      maxZoom,
    });
  }

  function closeDetails() {
    pendingFocus = null;
    sheet.close();
  }
  map.on('click', () => {
    if (!mobile.matches) closeDetails();
  });
  function positionZoomControl() {
    map.zoomControl.setPosition(mobile.matches ? 'bottomleft' : 'topright');
    const zoom = map.zoomControl.getContainer();
    zoom.querySelector('.leaflet-control-zoom-in').setAttribute('aria-label', '放大地圖');
    zoom.querySelector('.leaflet-control-zoom-out').setAttribute('aria-label', '縮小地圖');
  }
  positionZoomControl();
  mobile.addEventListener('change', positionZoomControl);

  function basemapUnavailable() {
    message.textContent = '底圖目前無法載入，仍可選取標記查看店家，或切換回清單。';
    message.hidden = false;
  }
  map.whenReady(async () => {
    try {
      const { addStoreBasemap } = await import('./store-basemap.js');
      addStoreBasemap(map, basemapUnavailable, () => {
        message.hidden = true;
      });
    } catch {
      basemapUnavailable();
    }
  });
  // Leaflet can recreate or reuse the outer, keyboard-focusable marker element.
  class ClickIcon extends L.DivIcon {
    createIcon(oldIcon) {
      const icon = super.createIcon(oldIcon);
      icon.dataset.clickLabel = this.options.clickLabel;
      if (this.options.clickItem) icon.dataset.clickItem = this.options.clickItem;
      else delete icon.dataset.clickItem;
      return icon;
    }
  }
  const mapRoute = event?.mapRoute ?? [];
  const hasMapRoute = mapRoute.length > 1;
  const connectedGroups = !hasMapRoute && eventOptions(event).connect ? event.groups : [];
  const connections = hasMapRoute || connectedGroups.length ? L.polyline(mapRoute, {
    color: '#9a451e', weight: 4, opacity: .95, dashArray: hasMapRoute ? undefined : '7 6',
    interactive: false,
    className: hasMapRoute ? 'store-event-connections store-event-route' : 'store-event-connections',
    attribution: hasMapRoute ? '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' : undefined,
  }).addTo(map) : null;

  const areaBounds = L.latLngBounds();
  const areas = new Map();
  for (const place of event?.mapPlaces ?? []) {
    if (!Array.isArray(place.coordinates) || place.coordinates.length !== 2
      || !place.coordinates.every(Number.isFinite)) continue;
    const pinLabel = element('span', '', place.label || '景');
    const marker = L.marker(place.coordinates, {
      title: place.name,
      alt: place.name,
      icon: new ClickIcon({ clickLabel: '選取景點標記', clickItem: place.name, className: 'store-event-place-marker', html: pinLabel, iconSize: [34, 34], iconAnchor: [17, 17] }),
    }).addTo(map);
    const popup = element('div', 'store-event-place-popup');
    popup.dataset.clickItem = place.name;
    popup.append(element('strong', '', place.name));
    if (place.address) {
      popup.append(element('p', '', place.address));
      const directions = element('a', '', '開啟導航');
      directions.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.address)}`;
      directions.target = '_blank';
      directions.rel = 'noopener noreferrer';
      popup.append(directions);
    }
    marker.bindPopup(popup);
    marker.bindTooltip(place.name, { direction: 'top', offset: [0, -12] });
    areaBounds.extend(place.coordinates);
  }
  for (const {
    name, coordinates, color = '#74419c', fillColor = color, labelDirection = 'top', labelPosition,
  } of event?.mapAreas ?? []) {
    const area = L.polygon(coordinates, {
      color, weight: 2, fillColor, fillOpacity: .42,
      smoothFactor: 0, interactive: false, className: 'store-event-area',
    }).addTo(map);
    area.on('tooltipopen', ({ tooltip }) => {
      tooltip.getElement().style.setProperty('--store-event-area-color', color);
      if (labelPosition) tooltip.setLatLng(labelPosition);
    });
    area.bindTooltip(element('span', '', name), {
      permanent: true, direction: labelDirection, offset: EVENT_AREA_LABEL_OFFSETS[labelDirection],
      className: 'store-event-area-label',
    });
    const bounds = area.getBounds();
    const point = L.circleMarker(bounds.getCenter(), {
      radius: 3, stroke: false, fillColor: color, fillOpacity: 0,
      interactive: false, className: 'store-event-area-point',
    }).addTo(map);
    const directions = [labelDirection, ...Object.keys(EVENT_AREA_LABEL_OFFSETS).filter(direction => direction !== labelDirection)];
    areas.set(name, { bounds, point, tooltip: area.getTooltip(), directions });
    areaBounds.extend(bounds);
  }

  let focusedArea;
  let overviewBounds;
  let labelFrame;
  function layoutAreaLabels() {
    const viewport = container.getBoundingClientRect();
    const padding = overlayPadding();
    const occupied = [...container.querySelectorAll('.store-marker, .store-map-actions, .leaflet-control-zoom')]
      .map(marker => marker.getBoundingClientRect());
    const order = [...areas.values()];
    if (focusedArea) {
      order.splice(order.indexOf(focusedArea), 1);
      order.unshift(focusedArea);
    }

    for (const { bounds, point, tooltip, directions } of order) {
      const size = map.project(bounds.getNorthEast()).subtract(map.project(bounds.getSouthWest()));
      // Keep small footprints identifiable in the route overview.
      point.setStyle({ fillOpacity: Math.max(size.x, -size.y) < 4 ? 1 : 0 });

      const label = tooltip.getElement();
      const visible = directions.some(direction => {
        if (tooltip.options.direction !== direction) {
          L.setOptions(tooltip, { direction, offset: EVENT_AREA_LABEL_OFFSETS[direction] });
          tooltip.update();
        }
        const rect = label.getBoundingClientRect();
        const fits = rect.left >= viewport.left + padding.x && rect.right <= viewport.right
          && rect.top >= viewport.top + padding.y && rect.bottom <= viewport.bottom
          && !occupied.some(other => rect.left < other.right + 4 && rect.right > other.left - 4
            && rect.top < other.bottom + 4 && rect.bottom > other.top - 4);
        if (fits) occupied.push(rect);
        return fits;
      });
      label.style.visibility = visible ? '' : 'hidden';
    }
  }
  function scheduleAreaLabels() {
    cancelAnimationFrame(labelFrame);
    labelFrame = requestAnimationFrame(layoutAreaLabels);
  }

  const actions = L.control({ position: 'bottomright' });
  actions.onAdd = () => {
    if (!areas.size) {
      L.DomEvent.disableClickPropagation(sortCenterButton);
      return sortCenterButton;
    }
    const group = element('div', 'store-map-actions');
    const picker = createMapLandmarkPicker(container.closest('.stores-directory'), areas, name => {
      focusedArea = areas.get(name);
      const bounds = focusedArea?.bounds ?? overviewBounds;
      if (!bounds) return;
      closeDetails();
      fitMapBounds(bounds, focusedArea ? 18 : 19);
      scheduleAreaLabels();
    });
    group.append(picker, sortCenterButton);
    L.DomEvent.disableClickPropagation(group);
    return group;
  };
  actions.addTo(map);
  if (areas.size) map.on('moveend resize', scheduleAreaLabels);

  // Keep service-office pins and clusters below ordinary store markers.
  const serviceMarkerPane = 'store-service-marker-pane';
  map.createPane(serviceMarkerPane).style.zIndex = '590';
  const createMarkerCluster = (labelText, className, clusterPane = 'markerPane') => L.markerClusterGroup({
    maxClusterRadius: 45,
    clusterPane,
    disableClusteringAtZoom: event?.disableClusteringAtZoom ?? (connections ? 17 : null),
    removeOutsideVisibleBounds: event?.disableClusteringAtZoom !== 0,
    showCoverageOnHover: false,
    spiderfyDistanceMultiplier: 1.8,
    iconCreateFunction(cluster) {
      const count = cluster.getChildCount();
      const label = element('span', '', String(count));
      label.setAttribute('aria-label', `${count} ${labelText}，點擊展開`);
      label.title = `${count} ${labelText}，點擊展開`;
      return new ClickIcon({
        clickLabel: `展開${labelText}群組`,
        className: `store-cluster ${className}`,
        html: label,
        iconSize: [44, 44],
      });
    },
  }).addTo(map);
  const unvisitedMarkers = createMarkerCluster('未探店店家', 'store-cluster-unvisited');
  const visitedMarkers = createMarkerCluster('已探店店家', 'store-cluster-visited');
  // Service-office portraits share a separate cluster, never with store pins.
  const serviceMarkers = createMarkerCluster('服務處', 'store-cluster-service', serviceMarkerPane);
  const clusterGroups = [serviceMarkers, unvisitedMarkers, visitedMarkers];
  const standaloneMarkers = L.featureGroup().addTo(map);
  const standaloneOptions = new Map((event?.standaloneMarkers ?? []).map(({ storeId, scale }) => [storeId, scale]));
  const portraitOptions = new Map((event?.portraitMarkers ?? []).map(({ storeId, scale }) => [storeId, scale]));

  return {
    closeDetails,
    currentView() {
      if (!Number.isFinite(map.getZoom())) return null;
      const { lat, lng } = map.getCenter();
      return { lat, lng, zoom: map.getZoom() };
    },
    finishSheetClose(focusTarget) {
      const previousView = viewBeforeSheet;
      viewBeforeSheet = null;
      const isMobile = mobile.matches;
      if (isMobile) map.invalidateSize({ pan: false });
      if (focusTarget) {
        // Returning focus to a marker outside the viewport would pan the map back to it.
        const target = isMobile && !previousView && container.contains(focusTarget) ? container : focusTarget;
        target.focus({ preventScroll: true });
      }
      if (isMobile && previousView) {
        map.setView(previousView.center, previousView.zoom, { animate: false, reset: true });
      }
    },
    centerPosition() {
      const center = map.getSize().add(overlayPadding()).divideBy(2);
      const { lat, lng } = map.containerPointToLatLng(center);
      return { latitude: lat, longitude: lng };
    },
    locate({ latitude, longitude }, nearby, keepView) {
      const position = [latitude, longitude];
      if (!keepView) closeDetails();
      map.invalidateSize({ pan: false });
      if (userMarker) userMarker.setLatLng(position);
      else {
        userMarker = L.circleMarker(position, {
          radius: 8, color: '#fff', weight: 3, fillColor: '#009a50', fillOpacity: 1,
          className: 'store-user-location',
        }).addTo(map).bindTooltip('我的位置');
      }
      if (keepView) return;
      if (nearby?.length) {
        fitMapBounds(L.latLngBounds([position, ...nearby.map(storeCoordinates)]), 16, true);
      } else {
        centerView(position, 16);
      }
    },
    sortByDistance(stores, { latitude, longitude }) {
      const origin = L.latLng(latitude, longitude);
      return stores.map(shop => {
        const position = storeCoordinates(shop);
        return { shop, distance: position ? origin.distanceTo(L.latLng(position)) : Number.MAX_VALUE };
      }).sort((a, b) => a.distance - b.distance).map(({ shop }) => shop);
    },
    resize() {
      map.invalidateSize({ pan: false });
      if (areas.size) scheduleAreaLabels();
    },
    focusStore(id, trigger, { centerOnly = false, visitsReady } = {}) {
      const marker = [...clusterGroups.flatMap(group => group.getLayers()), ...standaloneMarkers.getLayers()].find(pin => pin.options.storeId === id);
      if (!marker) return false;
      const center = marker.getLatLng();
      if (centerOnly) {
        closeDetails();
        map.invalidateSize({ pan: false });
        centerView(center, 16, true);
        if (visitsReady && !layout.querySelector('.store-latest-visits')) {
          const initialCenter = map.getCenter();
          void visitsReady.then(() => {
            if (container.offsetWidth && !container.classList.contains('has-store-sheet') &&
                (clusterGroups.some(group => group.hasLayer(marker)) || standaloneMarkers.hasLayer(marker)) && map.getZoom() === 16 && map.getCenter().equals(initialCenter)) {
              centerView(center, 16, true);
            }
          });
        }
        return true;
      }
      const selection = pendingFocus = { marker };
      centerView(center, 16);
      if (standaloneMarkers.hasLayer(marker)) {
        pendingFocus = null;
        if (container.offsetWidth) marker.fire('click', { trigger, center });
        return true;
      }
      const clusterGroup = clusterGroups.find(group => group.hasLayer(marker));
      if (!clusterGroup) return false;
      clusterGroup.zoomToShowLayer(marker, () => {
        if (pendingFocus !== selection) return;
        pendingFocus = null;
        if (container.offsetWidth && clusterGroup.hasLayer(marker)) marker.fire('click', { trigger, center });
      });
      return true;
    },
    refresh(stores, category, focusId, preserveView = false, returnView = null) {
      const previousView = preserveView && !focusId && !returnView && Number.isFinite(map.getZoom())
        ? { center: map.getCenter(), zoom: map.getZoom() }
        : null;
      map.invalidateSize({ pan: false });
      for (const group of clusterGroups) {
        map.removeLayer(group);
        group.clearLayers();
      }
      standaloneMarkers.clearLayers();
      const pins = [];
      const unvisitedPins = [];
      const visitedPins = [];
      const servicePins = [];
      let center;
      for (const shop of stores) {
        const position = storeCoordinates(shop);
        if (!position) continue;
        const stopNumber = walkStops?.get(shop.id)?.number;
        const label = stopNumber ? `第 ${stopNumber} 站・${shop.name}` : shop.name;
        const standaloneScale = standaloneOptions.get(shop.id);
        const portraitScale = standaloneScale ?? portraitOptions.get(shop.id) ?? (!event ? shop.mapMarker?.portraitScale : undefined);
        const { badge, icon } = createStorePin(ClickIcon, shop, category === '洋流服務站', stopNumber, portraitScale);
        const marker = L.marker(position, {
          title: label, alt: label, icon, storeId: shop.id,
          pane: portraitScale && !standaloneScale ? serviceMarkerPane : 'markerPane',
          zIndexOffset: standaloneScale ? 1000 : 0,
        });
        if (shop.id === focusId) center = marker.getLatLng();
        marker.on('add', () => {
          const button = marker.getElement();
          button.setAttribute('aria-label', label);
          button.onkeydown = event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            // The DOM click below is synthetic; record the user's keyboard activation once.
            if (event.isTrusted) window.minicourseTrackAction?.({
              label: button.dataset.clickLabel, item: shop.id, placement: 'store_map',
            });
            button.click();
          };
        });
        marker.on('click', ({ trigger, center }) => {
          pendingFocus = null;
          const isMobile = mobile.matches;
          if (!isMobile && badge.classList.contains('is-selected')) return;
          const previousView = isMobile && !container.classList.contains('has-store-sheet')
            ? { center: map.getCenter(), zoom: map.getZoom() }
            : viewBeforeSheet;
          if (isMobile) onSelectMobileStore();
          sheet.open(shop, marker, badge, trigger);
          map.invalidateSize({ pan: false });
          if (center) centerView(center, map.getZoom());
          else map.panInside(marker.getLatLng(), {
            paddingTopLeft: overlayPadding().add([35, 35]),
            paddingBottomRight: [35, 35],
            animate: false,
          });
          // Keep the saved view through the pan used to reveal the selected marker.
          viewBeforeSheet = previousView;
        });
        pins.push(marker);
        if (standaloneScale) standaloneMarkers.addLayer(marker);
        else if (portraitScale) servicePins.push(marker);
        else if (shop.hasVisits) visitedPins.push(marker);
        else unvisitedPins.push(marker);
      }
      if (connections && !hasMapRoute) {
        const positions = new Map(pins.map(pin => [pin.options.storeId, pin.getLatLng()]));
        const lines = connectedGroups.map(group => {
          const points = group.storeIds.map(id => positions.get(id)).filter(Boolean);
          if (group.closedLoop && points.length > 2) points.push(points[0]);
          return points;
        });
        connections.setLatLngs(lines.filter(points => points.length > 1));
      }
      const bounds = L.latLngBounds(pins.map(pin => pin.getLatLng())).extend(areaBounds);
      if (hasMapRoute && connections) bounds.extend(connections.getBounds());
      overviewBounds = bounds.isValid() ? bounds : TAIWAN_BOUNDS;
      if (center) centerView(center, 16);
      else if (returnView) map.setView([returnView.lat, returnView.lng], returnView.zoom, { animate: false });
      else if (!previousView) fitMapBounds(overviewBounds, connections ? 19 : 15);
      unvisitedMarkers.addLayers(unvisitedPins);
      unvisitedMarkers.addTo(map);
      visitedMarkers.addLayers(visitedPins);
      visitedMarkers.addTo(map);
      serviceMarkers.addLayers(servicePins);
      serviceMarkers.addTo(map);
      if (previousView) map.setView(previousView.center, previousView.zoom, { animate: false });
    },
  };
}
