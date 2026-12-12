import { onCardVisible } from './store-profile.js';
import { eventOptions, independentFeed, mergeCatalogue } from '../lib/store-event-rules.mjs';
import { readStores } from '../lib/oshen-store-data';
import { latestVisitPerStore } from '../lib/store-visit-feed.mjs';
import { rememberMapViewOnClick, takeMapView } from './store-map-return.js';
import { storeCategoryPath, storeCity, storeLocateId, storeMapCenterParam, storeMapId, storePath } from '../lib/oshen-store-links.mjs';
import { storeEvents, storeEventPath } from '../lib/store-events.js';
import { setFullscreenScroll } from '../../public/js/fullscreen-scroll.js';
import { createStoreCategoryNavigation, storeCategoryFromPath } from './store-category-navigation.js';
import { storeCategoryIcon } from './store-marker-icons.js';
import { createStoreEventFilter } from './store-events.js';
import { createStoreShare } from './store-share.js';
import { appendStoreWorkPreview } from './store-work-preview.js';
import { connectPhotoControls, createStorePhotoViewer } from './store-photo-viewer.js';

const STORE_FEED = '/data/stores.json';
const PAGE_SIZE = 12;
const TAIWAN_BOUNDS = [[21.88, 117.97], [26.42, 122.05]];
const EVENT_AREA_LABEL_OFFSETS = { top: [0, -6], bottom: [0, 10], left: [-4, 0], right: [4, 0] };
const compareText = new Intl.Collator('zh-Hant-TW').compare;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function normalize(text) {
  return text.normalize('NFKC').replaceAll('台', '臺').toLowerCase().trim();
}

function localPhotoUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, location.origin);
    return url.origin === location.origin ? url : null;
  } catch {
    return null;
  }
}

function externalLink(label, url, name) {
  const link = element('a', 'store-link', `${label} ↗`);
  link.href = url.href;
  link.dataset.clickLabel = label;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', `${name}的${label}（在新分頁開啟）`);
  return link;
}

function renderStoreGallery(photos, openPhotos, storeId, label = '店家照片', { inIntroduction = false } = {}) {
  const viewerPhotos = inIntroduction ? photos.map(photo => ({ ...photo, caption: photo.caption ?? '' })) : photos;
  const gallery = element('section', 'store-gallery');
  gallery.setAttribute('aria-label', label);
  const header = element('div', 'store-gallery-heading');
  if (!inIntroduction) header.append(element('h4', '', label));
  const track = element('div', 'store-gallery-track');

  for (const [index, photo] of photos.entries()) {
    const thumb = element('button', 'store-gallery-thumb');
    thumb.type = 'button';
    thumb.dataset.clickLabel = '放大店家照片';
    thumb.setAttribute('aria-label', `放大${photo.alt}`);
    thumb.setAttribute('aria-haspopup', 'dialog');
    thumb.setAttribute('aria-controls', 'store-photo-viewer');
    const image = element('img');
    image.alt = photo.alt;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.draggable = false;
    image.src = photo.url.href;
    const caption = viewerPhotos[index].caption ?? photo.alt;
    thumb.append(image);
    if (caption) thumb.append(element('span', 'store-gallery-caption', caption));
    thumb.addEventListener('click', () => openPhotos(viewerPhotos, index, storeId));
    track.append(thumb);
  }

  if (photos.length > 1) {
    const controls = element('div', 'store-gallery-controls');
    const previous = element('button', 'store-gallery-arrow store-gallery-previous');
    const next = element('button', 'store-gallery-arrow');
    previous.type = next.type = 'button';
    previous.setAttribute('aria-label', '上一張照片');
    next.setAttribute('aria-label', '下一張照片');
    previous.disabled = true;
    connectPhotoControls(track, previous, next);
    controls.append(previous, next);
    header.append(controls);
  }

  if (header.childElementCount) gallery.append(header);
  gallery.append(track);
  return gallery;
}

function renderVisitRecords(records, name, openPhotos, storeId) {
  const details = element('details', 'store-details');
  details.open = true;
  details.append(element('summary', '', `探店紀錄（${records.length}）`));

  for (const { author, source, excerpt, url, photo, photos } of records) {
    const entry = element('div', 'store-visit-entry');
    const text = element('div', 'store-visit-text');
    if (author || source) {
      const byline = element('p', 'store-visit-byline');
      if (author) byline.append(element('strong', '', author));
      if (source) byline.append(author ? ` · ${source}` : source);
      text.append(byline);
    }
    text.append(element('blockquote', 'store-visit-excerpt', excerpt));
    if (url) {
      const link = externalLink(source ? `閱讀 ${source} 原文` : '閱讀原文', url, name);
      link.className = 'store-visit-source';
      text.append(link);
    }
    entry.append(text);
    if (photos.length) {
      entry.append(renderStoreGallery([photo, ...photos].filter(Boolean), openPhotos, storeId, '探店照片'));
    } else if (photo) {
      const image = element('img', 'store-visit-photo');
      image.alt = photo.alt ?? '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.src = photo.url.href;
      entry.append(image);
    }
    details.append(entry);
  }
  return details;
}

function createLatestVisitsPanel(mapPanel) {
  const panel = element('details', 'store-latest-visits');
  panel.open = true;
  const summary = element('summary', '', '最近的探店');
  const list = element('ol');
  panel.append(summary, list);
  let visits = [];
  let distanceOrder;

  function render() {
    if (!visits.length) return;
    // The feed is newest first; stable distance sorting keeps that order for ties.
    const ordered = distanceOrder ? distanceOrder(visits) : visits;
    list.replaceChildren(...ordered.slice(0, 5).map(visit => {
      const item = element('li');
      const link = element('a');
      link.href = `${storePath(visit.storeId)}#store-record-${visit.recordIndex}`;
      const heading = element('span', 'store-latest-visit-heading');
      heading.append(element('strong', '', visit.storeName));
      if (visit.author) heading.append(element('small', '', visit.author));
      link.append(heading, element('span', 'store-latest-visit-excerpt', visit.excerpt));
      item.append(link);
      return item;
    }));
    if (!panel.parentNode) mapPanel.append(panel);
  }

  return {
    async load() {
      try {
        const response = await fetch('/data/store-visits.json', { cache: 'no-cache' });
        if (!response.ok) return;
        const feed = await response.json();
        if (!Array.isArray(feed.visits)) return;
        visits = latestVisitPerStore(feed.visits);
      } catch {
        return; // A failed feed must not block the map.
      }
      render();
    },
    setDistanceOrder(order) {
      if (order === distanceOrder) return;
      distanceOrder = order;
      render();
    },
  };
}

function renderStore(shop, openShare, openPhotos, tag = 'li', onSelect, pageEvent) {
  const { id, name, address, category, serviceType, independent, sourceEpisodes, sourceAddress } = shop;
  const card = element(tag, 'store-card');
  const showEpisodePlayers = eventOptions(pageEvent).video && independent && sourceEpisodes.length > 0;
  if (showEpisodePlayers) card.classList.add('has-episode-players');
  card.dataset.clickItem = id;
  const summary = element('div', 'store-summary');
  const text = element('div', 'store-text');
  const type = category === '洋流服務站' && serviceType
    ? `${category}・${serviceType}`
    : category;
  const heading = element('h3', 'store-name');
  const profile = element(independent && !onSelect ? 'span' : independent ? 'button' : 'a', '', name);
  if (independent && onSelect) profile.type = 'button';
  if (!independent) profile.href = storePath(id);
  profile.dataset.clickLabel = '查看店家';
  if (onSelect) profile.addEventListener('click', onSelect);
  heading.append(profile);
  if (type) text.append(element('p', 'store-category', type));
  text.append(heading);
  text.append(element('p', 'store-address', address || (sourceAddress ? `影片所列地址（待確認）：${sourceAddress}` : '地址待確認')));
  summary.append(text);

  const actions = element('div', 'store-card-actions');
  if ((!independent || pageEvent) && typeof id === 'string' && id) {
    const share = element('button', 'store-action', '分享');
    share.type = 'button';
    share.setAttribute('aria-label', '分享店家');
    share.setAttribute('aria-haspopup', 'dialog');
    share.setAttribute('aria-controls', 'store-share-dialog');
    share.addEventListener('click', () => openShare({ id, name }));
    actions.append(share);
  }
  if (address) {
    const directions = new URL('https://www.google.com/maps/dir/');
    directions.searchParams.set('api', '1');
    directions.searchParams.set('destination', `${address} ${name}`);
    const navigation = externalLink('導航', directions, name);
    navigation.className = 'store-navigation';
    actions.append(navigation);
  }
  card.append(summary, actions);
  function appendDetails(details) {
    const { logo, socialLinks, contactLinks, openingHours, visitNote, visitUrl,
      visitRecords, photos, sourceEpisodeLabels, businessStatusNote } = details;
    if (logo) {
      const img = element('img', 'store-photo');
      img.alt = '';
      img.width = 54;
      img.height = 54;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => img.remove(), { once: true });
      img.src = logo.url.href;
      summary.append(img);
    }

    if (visitUrl) {
      const link = externalLink('探店', visitUrl, name);
      link.className = 'store-action store-visit';
      actions.insertBefore(link, actions.querySelector('.store-navigation'));
    }
    const links = element('div', 'store-links');
    for (const { label, icon: file, url } of socialLinks) {
      const link = externalLink(label, url, name);
      link.title = label;
      const icon = element('img');
      icon.alt = '';
      icon.width = icon.height = 20;
      icon.decoding = 'async';
      icon.loading = 'lazy';
      icon.src = `/designers/assets/buttons/${file}`;
      link.replaceChildren(icon);
      links.append(link);
    }

    for (const { label, url } of contactLinks) {
      const link = url.protocol === 'mailto:' ? element('a', 'store-link', label) : externalLink(label, url, name);
      link.href = url.href;
      link.textContent = label;
      link.dataset.clickLabel = label;
      link.classList.add('store-contact-link');
      links.append(link);
    }

    if (links.childElementCount) card.append(links);
    if (businessStatusNote) card.append(element('p', 'store-visit-note', businessStatusNote));
    if (photos.length || openingHours || visitNote || (independent && sourceEpisodes.length)) {
      const details = element('details', 'store-details store-introduction');
      details.open = true;
      details.append(element('summary', '', '店家簡介'));
      if (photos.length) details.append(renderStoreGallery(photos, openPhotos, id, '店家照片', { inIntroduction: true }));
      if (openingHours) {
        details.append(element('strong', '', openingHours.label), element('p', 'store-hours', openingHours.text));
        if (openingHours.note) details.append(element('p', 'store-visit-note', openingHours.note));
      }
      if (visitNote) details.append(element('p', 'store-visit-note', visitNote));
      if (independent) sourceEpisodes.forEach(url => {
        const episodeLabel = sourceEpisodeLabels?.[url.searchParams.get('v')];
        const label = typeof episodeLabel === 'string' && episodeLabel.trim() ? episodeLabel : '觀看影片';
        if (showEpisodePlayers) {
          const player = element('iframe', 'store-episode-player');
          player.title = label;
          player.loading = 'lazy';
          player.src = `https://www.youtube-nocookie.com/embed/${url.searchParams.get('v')}?playsinline=1`;
          player.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
          player.allowFullscreen = true;
          details.append(player);
        }
        const link = externalLink(label, url, name);
        link.className = 'store-visit-source';
        const paragraph = element('p', 'store-visit-note');
        paragraph.append(link);
        details.append(paragraph);
      });
      card.append(details);
    }
    if (visitRecords.length) card.append(renderVisitRecords(visitRecords, name, openPhotos, id));
    if (!independent && tag === 'article') void appendStoreWorkPreview(card);
  }
  if (independent) appendDetails(shop);
  else onCardVisible(card, id, appendDetails);
  return card;
}

function labelField(label, field) {
  const wrapper = element('label', 'store-field');
  wrapper.append(element('span', 'store-label', label), field);
  return wrapper;
}

function setOptions(select, allLabel, values, destinationFor) {
  const options = ['', ...[...new Set(values)].filter(Boolean).sort(compareText)].map(value => {
    const option = new Option(value || allLabel, value);
    option.dataset.clickItem = value || allLabel;
    if (destinationFor) option.dataset.clickDestination = destinationFor(value);
    return option;
  });
  select.replaceChildren(...options);
}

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

function createStorePin(ClickIcon, shop, largeServiceMarkers, stopNumber, portraitScale) {
  const artwork = shop.mapMarker;
  const photo = (largeServiceMarkers || portraitScale) && !stopNumber && !shop.hasVisits ? localPhotoUrl(artwork?.image) : null;
  const isArtwork = Boolean(photo && artwork.artwork);
  const badgeClass = photo ? (isArtwork && !portraitScale ? 'store-artwork-pin' : 'store-portrait-pin') : 'store-category-pin';
  const badge = element('div', badgeClass);
  badge.classList.toggle('is-unverified', shop.verification === false);
  badge.classList.toggle('has-visit-records', shop.hasVisits);

  const width = portraitScale ? 34 * portraitScale : photo ? artwork.width : 34;
  const height = portraitScale ? width : photo ? artwork.height : 40;
  const scale = isArtwork && !portraitScale ? .56 : 1;
  const size = [width * scale, height * scale];
  badge.style.width = `${size[0]}px`;
  badge.style.height = `${size[1]}px`;

  if (photo) {
    const img = element('img');
    img.src = photo.href;
    img.alt = '';
    badge.append(img);
    if (isArtwork && artwork.type) {
      const role = element('span', 'store-artwork-type', artwork.type);
      role.style.fontSize = `${Math.min(size[0] * .14, size[0] * .74 / [...artwork.type].length)}px`;
      if (artwork.blankTypeFooter) role.style.background = 'transparent';
      badge.append(role);
    }
  } else {
    const pin = storeCategoryIcon(shop.category, shop.verification);
    if (stopNumber) {
      const number = document.createElementNS(pin.namespaceURI, 'text');
      number.setAttribute('x', '17');
      number.setAttribute('y', '24');
      number.setAttribute('text-anchor', 'middle');
      number.setAttribute('font-size', '20');
      number.setAttribute('font-weight', '700');
      number.textContent = String(stopNumber);
      pin.querySelector('.store-category-symbol').replaceWith(number);
    }
    badge.append(pin);
  }
  return {
    badge,
    icon: new ClickIcon({ clickLabel: '選取店家標記', clickItem: shop.id, html: badge, className: 'store-marker', iconSize: size, iconAnchor: [size[0] / 2, size[1]] }),
  };
}

function createStoreSheet(panel, container, renderStoreDetails, mobile, onClose) {
  const sheet = element('section', 'store-sheet');
  sheet.dataset.clickPlacement = 'store_sheet';
  sheet.hidden = true;
  sheet.setAttribute('aria-labelledby', 'store-sheet-title');
  const toolbar = element('div', 'store-sheet-toolbar');
  const handle = element('button', 'store-sheet-handle');
  handle.type = 'button';
  handle.setAttribute('aria-controls', 'store-sheet-content');
  const closeButton = element('button', 'store-sheet-close', '×');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', '關閉店家資訊');
  const backButton = element('button', 'store-action store-sheet-back', '返回店家清單');
  backButton.type = 'button';
  const content = element('div', 'store-sheet-content');
  content.id = 'store-sheet-content';
  toolbar.append(backButton, handle, closeButton);
  sheet.append(toolbar, content);
  panel.append(sheet);
  let selected;
  let expanded = false;
  let drag;
  let dragged = false;
  const blocked = [];

  function setExpanded(value) {
    expanded = value;
    sheet.classList.toggle('is-expanded', value);
    handle.setAttribute('aria-expanded', String(value));
    handle.setAttribute('aria-label', value ? '縮回店家資訊' : '全螢幕觀看店家資訊');
    if (value) {
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      // The full-height sheet covers its ancestors' sibling content.
      for (let node = sheet; node !== document.body; node = node.parentElement) {
        for (const sibling of node.parentElement.children) {
          if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert && !(sibling instanceof HTMLDialogElement)) {
            sibling.inert = true;
            blocked.push(sibling);
          }
        }
      }
    } else {
      sheet.removeAttribute('role');
      sheet.removeAttribute('aria-modal');
      for (const sibling of blocked.splice(0)) sibling.inert = false;
    }
  }

  function finishDrag() {
    drag = null;
    sheet.classList.remove('is-dragging');
    sheet.style.removeProperty('--store-sheet-drag-height');
  }

  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    dragged = false;
    drag = { id: event.pointerId, start: event.clientY, height: sheet.getBoundingClientRect().height };
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const distance = drag.start - event.clientY;
    if (!dragged && Math.abs(distance) < 8) return;
    dragged = true;
    sheet.classList.add('is-dragging');
    sheet.style.setProperty('--store-sheet-drag-height', `${drag.height + distance}px`);
  });
  handle.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const distance = drag.start - event.clientY;
    finishDrag();
    if (Math.abs(distance) >= 40) {
      dragged = true;
      setExpanded(distance > 0);
    }
  });
  handle.addEventListener('lostpointercapture', finishDrag);
  handle.addEventListener('click', event => {
    if (event.detail === 0 || !dragged) setExpanded(!expanded);
  });
  setExpanded(false);

  function close(restoreFocus = false) {
    if (!selected) return;
    selected.badge?.classList.remove('is-selected');
    sheet.hidden = true;
    finishDrag();
    setExpanded(false);
    container.classList.remove('has-store-sheet');
    content.replaceChildren();
    const focusTarget = restoreFocus ? selected.trigger || selected.marker?.getElement() || container : null;
    selected = null;
    onClose(focusTarget);
  }

  closeButton.addEventListener('click', () => close(true));
  backButton.addEventListener('click', () => close(true));
  sheet.addEventListener('keydown', event => {
    if (event.key === 'Escape') close(true);
  });

  return {
    open(shop, marker, badge, trigger) {
      selected?.badge?.classList.remove('is-selected');
      selected = { marker, badge, trigger };
      sheet.dataset.clickItem = shop.id;
      badge?.classList.add('is-selected');
      const card = renderStoreDetails(shop);
      card.querySelector('.store-name').id = 'store-sheet-title';
      content.replaceChildren(card);
      content.scrollTop = 0;
      sheet.hidden = false;
      container.classList.add('has-store-sheet');
      (mobile.matches ? closeButton : backButton).focus({ preventScroll: true });
    },
    close,
  };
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

async function createStoreMap(container, layout, message, sortCenterButton, sheet, mobile, onSelectMobileStore, event, walkStops) {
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

export async function mountStores(root) {
  const directory = root.closest('.stores-directory');
  const pageEventId = root.dataset.eventId || '';
  const pageEvent = storeEvents.find(event => event.id === pageEventId);
  const options = eventOptions(pageEvent);
  const navigateCategoryPage = createStoreCategoryNavigation(root);
  const initialCategory = root.dataset.category || '';
  let activeCategory = initialCategory;
  const mobile = window.matchMedia('(max-width: 560px)');
  const shareDialog = document.getElementById('store-share-dialog');
  const openShare = createStoreShare(shareDialog);
  const shareStore = ({ id, name }) => openShare(
    { id, name }, pageEventId ? `${storeEventPath(pageEventId)}#map/${id}` : '', '店家',
  );
  let photoScroll = null;
  const openPhotos = createStorePhotoViewer(document.getElementById('store-photo-viewer'), () => {
    photoScroll = window.scrollY;
    syncFullscreenScroll();
  }, () => {
    const previousScroll = photoScroll;
    photoScroll = null;
    if (!syncFullscreenScroll() && previousScroll !== null) {
      window.scrollTo({ top: previousScroll, behavior: 'instant' });
    }
  });
  function linkedStoreId() {
    return storeLocateId(location.hash) || new URLSearchParams(location.search).get(storeMapCenterParam) || storeMapId(location.hash);
  }
  let pendingStoreId = linkedStoreId();
  const returnView = !pendingStoreId && location.pathname === '/stores/' ? takeMapView() : null;
  let pendingReturnView = returnView;

  function addWalkRecord(card, shop, open) {
    const stop = walkStops?.get(shop.id);
    if (stop) {
      const record = element('details', 'store-details');
      record.open = open;
      record.append(
        element('summary', '', `第 ${stop.number} 站・散步紀錄`),
        element('blockquote', 'store-visit-excerpt', stop.description),
      );
      card.querySelector('.store-summary').after(record);
    }
    return card;
  }

  function renderStoreDetails(shop) {
    const card = addWalkRecord(renderStore(shop, shareStore, openPhotos, 'article', undefined, pageEvent), shop, true);
    if (pageEvent?.plainTitleStoreIds?.includes(shop.id)) {
      card.querySelector('.store-name').textContent = shop.name;
    }
    return card;
  }

  const controls = element('div', 'store-controls');
  const search = element('input', 'store-input');
  search.type = 'search';
  search.placeholder = '輸入店名或地址';
  search.autocomplete = 'off';
  const city = element('select', 'store-input');
  city.dataset.clickLabel = '篩選縣市';
  const category = element('select', 'store-input');
  category.dataset.clickLabel = '篩選店別';
  setOptions(city, '全部縣市', []);
  setOptions(category, '全部店別', []);
  const filterToggle = element('button', 'store-action store-filter-toggle', '篩選');
  filterToggle.type = 'button';
  filterToggle.dataset.clickLabel = '店家篩選';
  filterToggle.setAttribute('aria-controls', 'store-filters');
  filterToggle.setAttribute('aria-expanded', 'false');
  const filters = element('div', 'store-filters');
  filters.id = 'store-filters';
  filters.append(labelField('縣市', city), labelField('店別', category));
  controls.append(labelField('搜尋', search));
  if (options.searchOnly) {
    controls.classList.add('is-search-only');
    directory.querySelector('.store-category-directory')?.remove();
  } else {
    controls.append(filterToggle, filters);
  }

  const feedback = element('p', 'store-feedback');
  feedback.setAttribute('role', 'status');
  const modes = element('div', 'store-modes');
  modes.setAttribute('role', 'group');
  modes.setAttribute('aria-label', '店家瀏覽方式');
  const listMode = element('button', 'store-action', '店家清單');
  const mapMode = element('button', 'store-action', '店家地圖');
  listMode.type = mapMode.type = 'button';
  listMode.setAttribute('aria-pressed', 'false');
  mapMode.setAttribute('aria-pressed', 'true');
  modes.append(listMode, mapMode);
  const tools = element('div', 'store-tools');
  tools.id = 'store-tools';
  tools.dataset.clickPlacement = 'store_tools';
  tools.append(controls, modes);
  tools.append(...directory.querySelectorAll('.store-static-directory, .store-category-directory'));

  const toolbar = element('div', 'store-toolbar');
  toolbar.dataset.clickPlacement = 'store_toolbar';
  toolbar.classList.toggle('is-event-toolbar', Boolean(pageEventId));
  toolbar.setAttribute('role', 'group');
  toolbar.setAttribute('aria-label', pageEventId ? '活動功能' : '店家功能');
  const returnToStores = root.hasAttribute('data-return-to-stores');
  const backLink = element('a', '', returnToStores ? '上一頁' : '首頁');
  backLink.href = returnToStores ? '/stores/' : '/';
  toolbar.append(backLink);
  const tripsDialog = directory.querySelector('#store-trips-dialog');
  if (tripsDialog) {
    const tripsButton = element('button', 'store-toolbar-trip', '文創之旅');
    tripsButton.type = 'button';
    tripsButton.setAttribute('aria-haspopup', 'dialog');
    tripsButton.setAttribute('aria-controls', tripsDialog.id);
    tripsButton.addEventListener('click', () => tripsDialog.showModal());
    tripsDialog.addEventListener('close', () => tripsButton.focus({ preventScroll: true }));
    toolbar.append(tripsButton);
  }
  const aboutDialog = document.getElementById('store-about-dialog');
  const pageAction = element('button', '', pageEventId ? '分享' : '關於');
  pageAction.setAttribute('aria-haspopup', 'dialog');
  pageAction.setAttribute('aria-controls', pageEventId ? shareDialog.id : aboutDialog.id);
  const locateButton = element('button', 'store-toolbar-locate');
  locateButton.dataset.clickLabel = '定位';
  const locateLabel = element('span', 'store-location-label', '定位');
  const locateIcon = element('span', 'store-locate-icon');
  locateIcon.setAttribute('aria-hidden', 'true');
  locateLabel.prepend(locateIcon);
  const permissionLabel = element('span', 'store-location-permission', '待確認');
  const locationHelp = document.getElementById('store-location-help');
  locateButton.append(locateLabel, permissionLabel);
  locateButton.setAttribute('aria-controls', locationHelp.id);
  locateButton.setAttribute('aria-expanded', 'false');
  locateButton.disabled = true;
  const toolsToggle = pageEventId ? null : element('button', '', '工具');
  pageAction.type = locateButton.type = 'button';
  toolbar.append(pageAction, locateButton, locationHelp);
  if (toolsToggle) {
    toolsToggle.type = 'button';
    toolsToggle.setAttribute('aria-controls', tools.id);
    toolbar.append(toolsToggle);
  }
  root.after(toolbar);

  const retry = element('button', 'store-action', '重新載入');
  const more = element('button', 'store-action store-more', '顯示更多店家');
  retry.type = more.type = 'button';
  retry.hidden = more.hidden = true;
  const list = element('ul', 'store-results');
  list.setAttribute('role', 'list');
  const listPanel = element('div', 'store-list-panel');
  listPanel.dataset.clickPlacement = 'store_list';
  listPanel.append(list, more);
  const mapPanel = element('div', 'store-map-panel');
  const latestVisits = pageEventId ? null : createLatestVisitsPanel(mapPanel);
  const sortCenterButton = element('button', 'store-action store-sort-center', '依地圖中心排序');
  sortCenterButton.type = 'button';
  sortCenterButton.disabled = true;
  const locationStatus = element('p', 'store-location-status');
  locationStatus.setAttribute('role', 'status');
  const mapElement = element('div', 'store-map');
  mapElement.dataset.clickPlacement = 'store_map';
  mapElement.setAttribute('aria-label', '店家位置');
  const mapMessage = element('p', 'store-map-status');
  mapMessage.setAttribute('role', 'status');
  mapPanel.hidden = mapElement.hidden = mapMessage.hidden = true;
  const mapLayout = element('div', 'store-map-layout is-showing-map');
  const mapStatus = element('div');
  mapStatus.append(locationStatus, mapMessage);
  mapPanel.append(mapElement);
  mapLayout.append(listPanel);
  const storeSheet = createStoreSheet(mapLayout, mapElement, renderStoreDetails, mobile, focusTarget => {
    if (map) map.finishSheetClose(focusTarget);
    else focusTarget?.focus({ preventScroll: true });
  });
  mapLayout.append(mapPanel);
  root.replaceChildren(tools, feedback, retry, mapStatus, mapLayout);
  const visitsReady = latestVisits?.load();

  let stores = [];
  let matches = [];
  let listMatches = [];
  let userPosition = null;
  let pendingLocation = null;
  let sortPosition = null;
  let shown = 0;
  let map = null;
  let mapTask = null;
  let showingMap = true;
  let mapNeedsRefresh = true;
  let preserveMapViewOnRefresh = false;
  let locating = false;
  let automaticLocation = 'waiting';
  let locationPermission;
  let permissionCheck = 0;
  let firstMobileStoreSelected = false;
  rememberMapViewOnClick(directory, 'a[href]', link =>
    showingMap && /^\/stores\/[a-z0-9-]+\/$/.test(link.pathname) ? map?.currentView() : null);
  const eventFilter = createStoreEventFilter(directory, pageEventId, () => {
    cancelAutomaticLocation();
    if (!search.disabled) filterStores();
  });
  const walk = eventFilter.selected;
  const independentMode = walk?.storeFeed ? element('button', 'store-independent-mode-toggle', '店家清單') : null;
  if (independentMode) {
    independentMode.type = 'button';
    independentMode.disabled = true;
    toolbar.classList.add('has-independent-store-feed');
    toolbar.append(independentMode);
  }
  const walkStops = options.walk && walk?.itinerary?.length
    ? new Map(walk.itinerary.map(({ storeId, description }, index) => [storeId, { number: index + 1, description }]))
    : null;
  sortCenterButton.hidden = Boolean(walkStops);

  function syncFullscreenScroll() {
    // Store sheets and tools scroll inside the fullscreen layout.
    const fitsViewport = mobile.matches && showingMap && mapElement.offsetHeight > 0
      && document.body.scrollHeight <= document.documentElement.clientHeight;
    const fullscreen = photoScroll !== null || fitsViewport;
    setFullscreenScroll(fullscreen);
    return fullscreen;
  }

  function setToolsExpanded(expanded) {
    tools.classList.toggle('is-collapsed', !expanded);
    toolsToggle?.setAttribute('aria-expanded', String(expanded));
    updateMap();
  }

  function collapseOnFirstSelection() {
    if (firstMobileStoreSelected) return;
    firstMobileStoreSelected = true;
    setToolsExpanded(false);
  }

  function updateMap() {
    if (!map || !showingMap || !mapElement.offsetWidth) return;
    if (mapNeedsRefresh) {
      map.refresh(matches, category.value, pendingStoreId, preserveMapViewOnRefresh, pendingReturnView);
      pendingReturnView = null;
      mapNeedsRefresh = false;
      preserveMapViewOnRefresh = false;
    } else {
      map.resize();
    }
    if (pendingLocation) {
      map.locate(pendingLocation.position, pendingLocation.nearby, pendingLocation.keepView);
      pendingLocation = null;
    }
    if (pendingStoreId) {
      const id = pendingStoreId;
      pendingStoreId = null;
      const focused = map.focusStore(id, undefined, { centerOnly: storeLocateId(location.hash) === id, visitsReady });
      if (!focused && pageEventId && storeMapId(location.hash) === id) {
        const shop = matches.find(store => store.id === id && !store.latlng);
        if (shop) {
          if (mobile.matches) collapseOnFirstSelection();
          storeSheet.open(shop);
        }
      }
    }
  }

  async function showMap() {
    showingMap = true;
    if (independentMode) {
      independentMode.textContent = '店家清單';
      if (mobile.matches) setToolsExpanded(false);
    }
    listMode.setAttribute('aria-pressed', 'false');
    mapMode.setAttribute('aria-pressed', 'true');
    mapLayout.classList.add('is-showing-map');
    mapPanel.hidden = mapStatus.hidden = false;
    if (!mapTask) {
      mapMessage.textContent = '正在載入地圖…';
      mapMessage.hidden = false;
      mapTask = createStoreMap(mapElement, mapLayout, mapMessage, sortCenterButton, storeSheet, mobile,
        collapseOnFirstSelection, eventFilter.selected, walkStops);
    }
    try {
      if (!map) {
        map = await mapTask;
        mapMessage.hidden = true;
      }
      if (!showingMap) return;
      mapElement.hidden = false;
      updateMap();
      syncFullscreenScroll();
      sortCenterButton.disabled = false;
      locateButton.disabled = false;
      maybeLocateAutomatically();
    } catch {
      mapTask = null;
      const retryMap = element('button', 'store-action', '重新載入地圖');
      retryMap.type = 'button';
      retryMap.addEventListener('click', showMap);
      mapMessage.replaceChildren('地圖暫時無法載入。 ', retryMap);
      mapMessage.hidden = false;
    }
  }

  function showPermissionState(state) {
    const labels = { granted: '已允許', denied: '已封鎖', prompt: '待確認', unavailable: '不支援' };
    locateButton.dataset.permission = state;
    permissionLabel.textContent = labels[state];
    if (state !== 'granted') latestVisits?.setDistanceOrder(undefined);
  }

  function updatePermissionState() {
    showPermissionState(locationPermission.state);
    maybeLocateAutomatically();
  }

  async function refreshLocationPermission() {
    if (!navigator.geolocation) {
      showPermissionState('unavailable');
      return;
    }
    const check = ++permissionCheck;
    try {
      const status = await navigator.permissions?.query({ name: 'geolocation' });
      if (!status || check !== permissionCheck) return;
      if (status !== locationPermission) {
        locationPermission?.removeEventListener('change', updatePermissionState);
        locationPermission = status;
        locationPermission.addEventListener('change', updatePermissionState);
      }
      updatePermissionState();
    } catch {
      // Browsers can provide location without exposing its permission state.
    }
  }

  function setLocationHelpVisible(visible) {
    locateButton.setAttribute('aria-expanded', String(visible));
    if (!visible && locationHelp.contains(document.activeElement)) locateButton.focus({ preventScroll: true });
    locationHelp.hidden = !visible;
  }

  function cancelAutomaticLocation() {
    automaticLocation = 'done';
  }

  function maybeLocateAutomatically() {
    if (automaticLocation !== 'waiting' || locating || !map || !showingMap || mapElement.hidden || document.hidden
      || !options.autoLocate || linkedStoreId() || locationPermission?.state !== 'granted') return;
    automaticLocation = 'pending';
    locateMe(true);
  }

  function locateMe(automatic = false) {
    if (locating) return;
    if (locationPermission?.state === 'denied') {
      setLocationHelpVisible(locationHelp.hidden);
      void refreshLocationPermission();
      return;
    }
    if (!automatic && locationPermission?.state === 'granted') cancelAutomaticLocation();
    if (!showingMap) void showMap();
    if (!navigator.geolocation) {
      locationStatus.textContent = '此瀏覽器無法定位，請使用支援定位的瀏覽器。';
      return;
    }

    const sortPositionAtRequest = sortPosition;
    locating = true;
    locateButton.setAttribute('aria-busy', 'true');
    locateButton.setAttribute('aria-disabled', 'true');
    locationStatus.textContent = '正在取得你的位置…';
    let finished = false;
    function finish(message = '') {
      if (finished) return;
      finished = true;
      if (automatic) cancelAutomaticLocation();
      clearTimeout(watchdog);
      locationStatus.textContent = message;
      locating = false;
      locateButton.removeAttribute('aria-busy');
      locateButton.removeAttribute('aria-disabled');
    }

    const watchdog = setTimeout(() => {
      finish('定位等待逾時，請稍後再試。');
    }, 20000);
    try {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        if (finished) return;
        if (automatic && (automaticLocation !== 'pending' || locationPermission?.state !== 'granted' || linkedStoreId())) {
          finish();
          return;
        }
        permissionCheck++;
        showPermissionState('granted');
        setLocationHelpVisible(false);
        try {
          const { latitude, longitude } = coords;
          userPosition = { latitude, longitude };
          latestVisits?.setDistanceOrder(visits => map.sortByDistance(visits, userPosition));
          const nearbyHome = !activeCategory && !pageEventId && !linkedStoreId();
          if (!automatic) cancelAutomaticLocation();
          if (!automatic || nearbyHome) {
            if (sortPosition === sortPositionAtRequest) sortPosition = userPosition;
            renderList();
          }
          pendingLocation = {
            position: userPosition,
            keepView: automatic && Boolean(returnView),
            nearby: automatic && nearbyHome ? nearestStores() : undefined,
          };
          updateMap();
          finish();
        } catch {
          finish('定位結果無法顯示，請再試一次。');
        }
      }, ({ code }) => {
        if (finished) return;
        if (automatic && automaticLocation !== 'pending') {
          finish();
          return;
        }
        if (code === 1) {
          showPermissionState(locationPermission?.state === 'granted' ? 'granted' : 'denied');
          finish();
          setLocationHelpVisible(true);
          void refreshLocationPermission();
          return;
        }
        const messages = {
          2: '暫時無法取得位置，請確認手機定位服務已開啟後再試。',
          3: '定位逾時，請移到訊號較佳的位置後再試。',
        };
        finish(messages[code] || '定位失敗，請稍後再試。');
      }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
    } catch {
      finish('此瀏覽器無法啟動定位，請確認位置權限後再試。');
    }
  }

  function showList() {
    cancelAutomaticLocation();
    showingMap = false;
    if (independentMode) {
      independentMode.textContent = '店家地圖';
      if (mobile.matches) setToolsExpanded(true);
    }
    map?.closeDetails();
    listMode.setAttribute('aria-pressed', 'true');
    mapMode.setAttribute('aria-pressed', 'false');
    mapPanel.hidden = mapStatus.hidden = true;
    mapLayout.classList.remove('is-showing-map');
    syncFullscreenScroll();
  }

  function syncListDestination(profile) {
    if (!profile) return;
    if (mobile.matches) delete profile.dataset.clickDestination;
    else profile.dataset.clickDestination = ''; // A normal desktop click opens the sheet in place.
  }

  function showMore() {
    const batch = listMatches.slice(shown, shown + PAGE_SIZE).map(shop => {
      const card = renderStore(shop, shareStore, openPhotos, 'li', event => {
        if ((!shop.independent && mobile.matches) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        cancelAutomaticLocation();
        const trigger = event.currentTarget;
        if (shop.independent && !showingMap) {
          void showMap().then(() => {
            if (!map?.focusStore(shop.id, trigger)) storeSheet.open(shop, undefined, undefined, trigger);
          });
          return;
        }
        if (!map?.focusStore(shop.id, trigger)) storeSheet.open(shop, undefined, undefined, trigger);
      }, pageEvent);
      syncListDestination(card.querySelector('.store-name a'));
      return addWalkRecord(card, shop, false);
    });

    list.append(...batch);
    shown += batch.length;
    more.hidden = shown >= matches.length;
    return batch;
  }

  function nearestStores() {
    return listMatches.slice(0, 3).filter(shop => shop.latlng);
  }

  function renderList() {
    if (walkStops) {
      const order = shop => walkStops.get(shop.id)?.number ?? Infinity;
      listMatches = [...matches].sort((a, b) => order(a) - order(b));
    } else {
      listMatches = sortPosition ? map.sortByDistance(matches, sortPosition) : matches;
    }
    list.replaceChildren();
    listPanel.scrollTop = 0;
    shown = 0;
    showMore();
  }

  function filterStores({ preserveMapView = false } = {}) {
    storeSheet.close();
    const activeFilters = Number(Boolean(city.value)) + Number(Boolean(category.value));
    filterToggle.textContent = activeFilters ? `篩選（${activeFilters}）` : '篩選';
    const terms = normalize(search.value).split(/\s+/).filter(Boolean);
    matches = stores.filter(shop => (
      eventFilter.includes(shop.id)
      && (!city.value || shop.city === city.value)
      && (!category.value || shop.category === category.value)
      && terms.every(term => shop.searchText.includes(term))
    ));
    feedback.textContent = matches.length ? '' : options.searchOnly
      ? '找不到符合條件的店家。試試其他店名或地址。'
      : '找不到符合條件的店家。試試其他店名、地址或篩選條件。';
    renderList();
    mapNeedsRefresh = true;
    preserveMapViewOnRefresh = preserveMapView;
    updateMap();
  }

  async function changeCategory(nextCategory, { history = true } = {}) {
    cancelAutomaticLocation();
    try {
      if (!await navigateCategoryPage(nextCategory, { history })) return;
      activeCategory = category.value = nextCategory;
      pendingStoreId = null;
      filterStores({ preserveMapView: true });
    } catch {
      category.value = activeCategory;
      if (!history) {
        window.history.replaceState(window.history.state, '', activeCategory ? storeCategoryPath(activeCategory) : '/stores/');
      }
      feedback.textContent = '目前無法載入這個分類。請稍後重試。';
    }
  }

  async function loadStores() {
    search.disabled = city.disabled = category.disabled = listMode.disabled = mapMode.disabled = true;
    if (independentMode) independentMode.disabled = true;
    filterToggle.disabled = true;
    retry.hidden = true;
    feedback.textContent = '正在載入店家資料…';
    try {
      const feed = independentFeed(pageEvent);
      const independent = Boolean(feed);
      const response = await fetch(independent ? feed : STORE_FEED, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`店家資料回傳 ${response.status}`);
      const catalogueStores = readStores(await response.json(), location.origin, { independent });
      let main = catalogueStores;
      if (independent && pageEvent.sharedStoreIds?.length) {
        const sharedResponse = await fetch(STORE_FEED, { cache: 'no-cache' });
        if (!sharedResponse.ok) throw new Error(`店家資料回傳 ${sharedResponse.status}`);
        main = readStores(await sharedResponse.json(), location.origin);
      }
      stores = mergeCatalogue(pageEvent, main, catalogueStores).map(shop => {
        const address = normalize(shop.address);
        return {
          ...shop,
          city: storeCity(shop.address, shop),
          searchText: `${normalize(shop.name)} ${address}`,
        };
      });
      for (const link of introduction?.querySelectorAll('a[data-event-store]') ?? []) {
        if (stores.some(shop => shop.id === link.dataset.eventStore)) link.dataset.clickDestination = '';
        else delete link.dataset.clickDestination;
      }
      setOptions(city, '全部縣市', stores.map(shop => shop.city));
      setOptions(category, '全部店別', stores.map(shop => shop.category),
        pageEventId ? undefined : value => value ? storeCategoryPath(value) : '/stores/');
      category.value = activeCategory;
      search.disabled = city.disabled = category.disabled = listMode.disabled = mapMode.disabled = false;
      if (independentMode) independentMode.disabled = false;
      filterToggle.disabled = false;
      filterStores();
      if (showingMap) await showMap();
    } catch {
      feedback.textContent = '目前無法載入店家資料。請稍後重試。';
      retry.hidden = false;
    }
  }

  function toggleTools() {
    const expanded = tools.classList.contains('is-collapsed');
    if (expanded && mobile.matches) storeSheet.close();
    setToolsExpanded(expanded);
    if (expanded && !showingMap) tools.scrollIntoView({ block: 'nearest' });
  }

  pageAction.addEventListener('click', () => {
    if (pageEventId) {
      const name = directory.querySelector('h1').textContent;
      void openShare({ id: pageEventId, name }, storeEventPath(pageEventId));
    } else {
      aboutDialog.showModal();
    }
  });
  toolsToggle?.addEventListener('click', toggleTools);
  filterToggle.addEventListener('click', () => {
    const expanded = filterToggle.getAttribute('aria-expanded') === 'true';
    filterToggle.setAttribute('aria-expanded', String(!expanded));
    updateMap();
  });
  search.addEventListener('input', filterStores);
  city.addEventListener('change', filterStores);
  category.addEventListener('change', () => {
    if (eventFilter.selected) filterStores();
    else void changeCategory(category.value);
  });
  const introduction = directory.querySelector('.store-event-intro');
  const introductionToggle = directory.querySelector('.store-event-intro-toggle');
  if (introduction && introductionToggle) {
    function syncIntroductionToggle() {
      introductionToggle.textContent = introduction.open ? '收合活動資訊' : '展開活動資訊';
      introductionToggle.setAttribute('aria-expanded', String(introduction.open));
    }
    introductionToggle.addEventListener('click', () => { introduction.open = !introduction.open; });
    introduction.addEventListener('toggle', syncIntroductionToggle);
    syncIntroductionToggle();
    introductionToggle.hidden = false;
  }
  introduction?.addEventListener('click', event => {
    const placeButton = event.target.closest?.('.store-event-itinerary button[aria-controls]');
    if (placeButton) {
      const dialog = document.getElementById(placeButton.getAttribute('aria-controls'));
      dialog.addEventListener('close', () => placeButton.focus({ preventScroll: true }), { once: true });
      dialog.showModal();
      return;
    }
    const link = event.target.closest?.('a[data-event-store]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey) return;
    const shop = stores.find(store => store.id === link.dataset.eventStore);
    if (!shop) return;
    event.preventDefault();
    cancelAutomaticLocation();
    storeSheet.open(shop, undefined, undefined, link);
  });
  directory.addEventListener('click', event => {
    const link = event.target.closest?.('.store-category-directory a');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const url = new URL(link.href);
    const nextCategory = storeCategoryFromPath(url.pathname);
    if (url.origin !== location.origin || nextCategory === null) return;
    event.preventDefault();
    category.value = nextCategory;
    void changeCategory(nextCategory);
  });
  window.addEventListener('popstate', () => {
    const restoredCategory = storeCategoryFromPath(location.pathname);
    if (restoredCategory !== null && restoredCategory !== activeCategory) {
      void changeCategory(restoredCategory, { history: false });
    }
  });
  controls.addEventListener('input', cancelAutomaticLocation, { capture: true, once: true });
  mapElement.addEventListener('pointerdown', cancelAutomaticLocation, { capture: true, once: true });
  mapElement.addEventListener('keydown', cancelAutomaticLocation, { capture: true, once: true });
  mobile.addEventListener('change', () => {
    list.querySelectorAll('.store-name a').forEach(syncListDestination);
    storeSheet.close();
    syncFullscreenScroll();
    if (!mobile.matches && !showingMap) void showMap();
  });
  window.addEventListener('hashchange', () => {
    pendingStoreId = linkedStoreId();
    if (pendingStoreId) {
      cancelAutomaticLocation();
      if (!mapMode.disabled) {
        if (pageEventId && storeMapId(location.hash) && eventFilter.selected?.storeIds.has(pendingStoreId)) {
          search.value = city.value = category.value = '';
          const group = directory.querySelector('.store-event-group select');
          if (group) group.value = '';
          filterStores();
        }
        void showMap();
      }
    }
  });
  listMode.addEventListener('click', showList);
  mapMode.addEventListener('click', showMap);
  independentMode?.addEventListener('click', () => {
    if (showingMap) showList();
    else void showMap();
  });
  sortCenterButton.addEventListener('click', () => {
    cancelAutomaticLocation();
    sortPosition = map.centerPosition();
    map.closeDetails();
    renderList();
  });
  locateButton.addEventListener('click', () => locateMe());
  locationHelp.querySelector('button').addEventListener('click', () => setLocationHelpVisible(false));
  toolbar.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (event.target === locateButton || locationHelp.contains(event.target))) {
      setLocationHelpVisible(false);
    }
  });
  window.addEventListener('focus', refreshLocationPermission);
  window.addEventListener('pageshow', event => {
    if (event.persisted) void refreshLocationPermission();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void refreshLocationPermission();
  });
  new ResizeObserver(updateMap).observe(mapElement);
  let fullscreenLayoutFrame = 0;
  const layoutObserver = new ResizeObserver(() => {
    if (fullscreenLayoutFrame) return;
    fullscreenLayoutFrame = requestAnimationFrame(() => {
      fullscreenLayoutFrame = 0;
      syncFullscreenScroll();
    });
  });
  layoutObserver.observe(directory);
  const footer = document.querySelector('body > .site-footer');
  if (footer) layoutObserver.observe(footer);
  window.addEventListener('resize', syncFullscreenScroll);
  more.addEventListener('click', () => {
    const [first] = showMore();
    first?.querySelector('a')?.focus();
  });
  retry.addEventListener('click', async () => {
    await loadStores();
    if (!retry.hidden) retry.focus();
    else if (toolsToggle?.getAttribute('aria-expanded') === 'true') search.focus();
    else (toolsToggle ?? pageAction).focus();
  });

  setToolsExpanded(false);
  void refreshLocationPermission();
  await loadStores();
}
