import { element } from './store-dom.js';
import { createLocationControls } from './store-location.js';
import { renderStore, createLatestVisitsPanel } from './store-cards.js';
import { createStoreSheet } from './store-sheet.js';
import { createStoreMap } from './store-map.js';
import { normalize, labelField, setOptions, searchStores } from './store-search.js';
import { eventOptions, independentFeed, mergeCatalogue } from '../lib/store-event-rules.mjs';
import { readStores } from '../lib/oshen-store-data';
import { rememberMapViewOnClick, takeMapView } from './store-map-return.js';
import { storeCategoryPath, storeCity, storeLocateId, storeMapCenterParam, storeMapId } from '../lib/oshen-store-links.mjs';
import { storeEventPath } from '../lib/store-event-rules.mjs';
import { setFullscreenScroll } from '../../public/js/fullscreen-scroll.js';
import { createStoreCategoryNavigation, storeCategoryFromPath } from './store-category-navigation.js';
import { createStoreEventFilter } from './store-events.js';
import { createStoreShare } from './store-share.js';
import { createStorePhotoViewer } from './store-photo-viewer.js';

const STORE_FEED = '/data/stores.json';
const PAGE_SIZE = 12;

export async function mountStores(root) {
  const directory = root.closest('.stores-directory');
  const pageEventId = root.dataset.eventId || '';
  const storeEvents = JSON.parse(directory.querySelector('[data-event-data]').textContent);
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
  setOptions(city, '全部地區', []);
  setOptions(category, '全部店別', []);
  const filterToggle = element('button', 'store-action store-filter-toggle', '篩選');
  filterToggle.type = 'button';
  filterToggle.dataset.clickLabel = '店家篩選';
  filterToggle.setAttribute('aria-controls', 'store-filters');
  filterToggle.setAttribute('aria-expanded', 'false');
  const filters = element('div', 'store-filters');
  filters.id = 'store-filters';
  filters.append(labelField('地區', city), labelField('店別', category));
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
  let pendingLocation = null;
  let sortPosition = null;
  let shown = 0;
  let map = null;
  let mapTask = null;
  let showingMap = true;
  let mapNeedsRefresh = true;
  let preserveMapViewOnRefresh = false;
  let firstMobileStoreSelected = false;
  rememberMapViewOnClick(directory, 'a[href]', link =>
    showingMap && /^\/stores\/[a-z0-9-]+\/$/.test(link.pathname) ? map?.currentView() : null);
  const eventFilter = createStoreEventFilter(directory, pageEventId, storeEvents, () => {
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

  const { cancelAutomaticLocation, maybeLocateAutomatically, refreshLocationPermission, locateMe, setLocationHelpVisible } =
    createLocationControls({
      locateButton, permissionLabel, locationStatus, locationHelp, latestVisits, options, linkedStoreId, showMap,
      hasVisibleMap: () => map && showingMap && !mapElement.hidden,
      getSortPosition: () => sortPosition,
      onPosition(userPosition, automatic, sortPositionAtRequest) {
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
      },
    });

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
    matches = searchStores(stores, search.value, city.value, category.value, eventFilter);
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
      setOptions(city, '全部地區', stores.map(shop => shop.city));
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
