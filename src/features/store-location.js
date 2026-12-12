export function createLocationControls({
  locateButton, permissionLabel, locationStatus, locationHelp, latestVisits,
  options, linkedStoreId, hasVisibleMap, showMap, getSortPosition, onPosition,
}) {
  let locating = false;
  let automaticLocation = 'waiting';
  let locationPermission;
  let permissionCheck = 0;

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
    if (automaticLocation !== 'waiting' || locating || !hasVisibleMap() || document.hidden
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
    if (!hasVisibleMap()) void showMap();
    if (!navigator.geolocation) {
      locationStatus.textContent = '此瀏覽器無法定位，請使用支援定位的瀏覽器。';
      return;
    }

    const sortPositionAtRequest = getSortPosition();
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
          onPosition({ latitude, longitude }, automatic, sortPositionAtRequest);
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

  return { cancelAutomaticLocation, maybeLocateAutomatically, refreshLocationPermission, locateMe, setLocationHelpVisible };
}
