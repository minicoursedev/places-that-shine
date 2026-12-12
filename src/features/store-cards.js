import { element } from './store-dom.js';
import { onCardVisible } from './store-profile.js';
import { latestVisitPerStore } from '../lib/store-visit-feed.mjs';
import { appendStoreWorkPreview } from './store-work-preview.js';
import { eventOptions } from '../lib/store-event-rules.mjs';
import { storePath } from '../lib/oshen-store-links.mjs';
import { connectPhotoControls } from './store-photo-viewer.js';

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

export function createLatestVisitsPanel(mapPanel) {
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

export function renderStore(shop, openShare, openPhotos, tag = 'li', onSelect, pageEvent) {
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
