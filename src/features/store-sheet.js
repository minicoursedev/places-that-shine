import { element } from './store-dom.js';

export function createStoreSheet(panel, container, renderStoreDetails, mobile, onClose) {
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
