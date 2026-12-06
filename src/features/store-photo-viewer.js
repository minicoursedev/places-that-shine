function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function connectPhotoControls(track, previous, next) {
  function move(direction) {
    const first = track.firstElementChild;
    const second = first?.nextElementSibling;
    if (!second) return;
    const step = second.offsetLeft - first.offsetLeft;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    track.scrollBy({ left: step * direction, behavior });
  }

  function sync() {
    previous.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('scroll', sync, { passive: true });
  return sync;
}

export function createStorePhotoViewer(dialog, onOpen, onClose) {
  const track = dialog.querySelector('.store-photo-track');
  const previous = dialog.querySelector('[data-photo-previous]');
  const next = dialog.querySelector('[data-photo-next]');
  const sync = connectPhotoControls(track, previous, next);
  dialog.querySelector('.store-photo-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', onClose);
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    (event.key === 'ArrowLeft' ? previous : next).click();
  });

  return (photos, selected, storeId) => {
    dialog.dataset.clickItem = storeId;
    track.replaceChildren(...photos.map((photo, index) => {
      const slide = element('figure', 'store-photo-slide');
      const image = element('img');
      image.alt = photo.alt;
      image.draggable = false;
      image.loading = index === selected ? 'eager' : 'lazy';
      image.decoding = 'async';
      image.src = photo.url.href;
      slide.append(image, element('figcaption', 'store-photo-caption', photo.caption ?? photo.alt));
      return slide;
    }));
    previous.hidden = next.hidden = photos.length < 2;
    onOpen();
    dialog.showModal();
    track.scrollLeft = selected * track.clientWidth;
    sync();
  };
}
