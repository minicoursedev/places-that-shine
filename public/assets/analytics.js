(() => {
  if (window.minicourseAnalyticsLoaded) return;
  window.minicourseAnalyticsLoaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  const isOceanMap = /^\/puma_oshen_wave(?:\/|$)/.test(window.location.pathname);
  window.gtag('config', 'G-0NYJ6BX1XJ', {
    content_group: isOceanMap ? '台南洋流' : 'MiniCourse',
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=G-0NYJ6BX1XJ';
  document.head.appendChild(script);

  // One event per activation. A destination is the intended target; GA's
  // subsequent page_view records a real arrival when the next page is ours.
  const controlSelector = [
    'a[href]', 'area[href]', 'button', 'summary', '[role="button"]', '[role="link"]',
    '[role="tab"]', '[role="menuitem"]', '[role="switch"]', 'input[type="submit"]',
    'input[type="button"]', 'input[type="reset"]', 'select', 'input[type="checkbox"]',
    'input[type="radio"]', '[data-click-label]',
  ].join(',');
  const choiceSelector = 'select,input[type="checkbox"],input[type="radio"]';

  function clean(value) {
    return typeof value === 'string' ? Array.from(value.trim().replace(/\s+/g, ' ')).slice(0, 100).join('') : '';
  }

  function pagePath(url) {
    // The list/map modes are real site views. Do not forward arbitrary query
    // parameters (search terms, referral tokens, coordinates or share text).
    const view = url.searchParams.get('view');
    const params = new URLSearchParams();
    if (['walk', 'map', 'list'].includes(view)) params.set('view', view);
    if (/^\/(?:designers|stage)\/halls\//.test(url.pathname)) {
      const aisle = url.searchParams.get('aisle'), booth = url.searchParams.get('booth');
      if (/^[A-Z]{1,4}\d{2,3}$/.test(aisle || '')) params.set('aisle', aisle);
      if (/^[A-Z]{1,4}\d{2,3}-\d{2,3}$/.test(booth || '')) params.set('booth', booth);
    }
    return url.pathname + (params.size ? '?' + params : '');
  }

  function targetInfo(href) {
    if (!href || href === '#') return {};
    let url;
    try { url = new URL(href, document.baseURI); } catch { return {}; }
    if (url.protocol === 'mailto:' || url.protocol === 'tel:') {
      return { kind: 'contact', destination: url.protocol.slice(0, -1) };
    }
    if (!['https:', 'http:'].includes(url.protocol)) return {};
    if (url.origin !== location.origin) return { kind: 'outbound_link', destination: url.hostname };
    const samePage = url.pathname === location.pathname && pagePath(url) === pagePath(new URL(location.href));
    const knownAnchor = ['#explore', '#copyright', '#store-records', '#map-area', '#radical-studio'].includes(url.hash);
    const hash = /^#[a-z][a-z0-9_-]{0,63}$/i.test(url.hash) &&
      (knownAnchor || (samePage && document.getElementById(url.hash.slice(1)))) ? url.hash : '';
    return { kind: samePage && hash ? 'page_anchor' : 'internal_link', destination: pagePath(url) + hash };
  }

  function sectionOf(el) {
    const explicit = el.closest('[data-click-placement]')?.dataset.clickPlacement;
    if (explicit) return explicit;
    if (el.closest('dialog,[role="dialog"]')) return 'dialog';
    if (el.closest('header')) return 'header';
    if (el.closest('footer')) return 'footer';
    if (el.closest('nav')) return 'navigation';
    return el.closest('section[id]')?.id || (el.closest('form') ? 'form' : 'content');
  }

  function labelOf(el, option, kind) {
    if (option?.dataset.clickLabel) return option.dataset.clickLabel;
    if (el.dataset.clickLabel) return el.dataset.clickLabel;
    if (kind === 'contact') return el.protocol === 'tel:' ? '撥打電話' : '寄送電子郵件';
    const named = el.getAttribute('aria-label') || el.getAttribute('title');
    if (named) return named;
    if (el.matches('input,select')) return el.id || el.name || el.type;
    const heading = el.querySelector('h2,h3,h4');
    const image = el.querySelector('img[alt]');
    // Never read a field value, file name, or editable descendant.
    if (el.querySelector('input,textarea,select,[contenteditable]')) return el.id || el.tagName.toLowerCase();
    const text = heading?.textContent || el.textContent.trim() || image?.alt;
    if (/^(?:https?:\/\/|www\.)/i.test(text || '')) return '開啟連結';
    return text || el.id || el.getAttribute('role') || el.tagName.toLowerCase();
  }

  function sendClick({ label, item, placement, kind = 'control', destination }) {
    if (!label) return;
    const source = pagePath(new URL(location.href));
    const params = {
      click_label: clean(label), click_kind: kind, click_placement: clean(placement) || 'content',
      // Keep the full stripped source path in GA4's built-in Page path dimension.
      page_location: location.origin + source, send_to: 'G-0NYJ6BX1XJ',
      transport_type: 'beacon',
    };
    if (item) params.click_item = clean(item);
    if (destination) params.click_destination = clean(destination);
    window.gtag('event', 'site_click', params);
  }

  // For canvas hit tests that identify a particular booth or video without
  // an HTML control. Call only after a tap has been distinguished from a drag.
  window.minicourseTrackAction = ({ label, item, placement, destination }) => {
    const info = targetInfo(destination);
    sendClick({ label, item, placement, kind: info.kind, destination: info.destination });
  };

  function track(event) {
    if (!event.isTrusted || (event.type === 'auxclick' && event.button !== 1)) return;
    const el = event.target.closest?.(controlSelector);
    if (!el || el.matches(':disabled,[aria-disabled="true"]') ||
        el.closest('[contenteditable]:not([contenteditable="false"]),[inert]')) return;
    if ((event.type === 'change') !== el.matches(choiceSelector)) return;
    if (event.type === 'auxclick' && !el.matches('a[href],area[href]')) return;
    const option = el.selectedOptions?.[0];
    // Modified link activations follow the real href even when an ordinary
    // click opens an inline card. An explicit empty destination means stay here.
    const modified = event.type === 'auxclick' || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    const href = modified && el.matches('a[href]') ? el.getAttribute('href')
      : option?.dataset.clickDestination ?? el.dataset.clickDestination ?? el.getAttribute('href');
    const info = targetInfo(href);
    sendClick({
      label: labelOf(el, option, info.kind),
      item: option?.dataset.clickItem || el.closest('[data-click-item]')?.dataset.clickItem,
      placement: sectionOf(el),
      kind: info.kind || (event.type === 'change' ? 'choice' : 'control'),
      destination: info.destination,
    });
  }
  // Capture before the application changes history, removes a card or stops propagation.
  for (const name of ['click', 'auxclick', 'change']) document.addEventListener(name, track, true);

  // Delegation also covers archive cards replaced after fetching current events.
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[data-ga-event]');
    if (!link) return;
    const name = link.dataset.gaEvent;
    if (!['slides_click', 'skill_click', 'registration_click'].includes(name)) return;
    window.gtag('event', name, {
      content_id: link.dataset.contentId,
      placement: link.dataset.placement,
      transport_type: 'beacon',
    });
  });
})();
