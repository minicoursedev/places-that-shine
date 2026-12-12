import { element } from './store-dom.js';
import { storeCategoryIcon } from './store-marker-icons.js';

function localPhotoUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, location.origin);
    return url.origin === location.origin ? url : null;
  } catch {
    return null;
  }
}

export function createStorePin(ClickIcon, shop, largeServiceMarkers, stopNumber, portraitScale) {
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
