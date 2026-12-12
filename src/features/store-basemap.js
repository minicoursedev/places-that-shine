import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import baseStyle from '../assets/store-map/shortbread-colorful.json';

const HIDDEN_LAND_USES = ['retail', 'commercial', 'military'];
const HIDDEN_PLACE_SYMBOL_SOURCES = new Set(['pois', 'sites', 'public_transport']);

setWorkerUrl(workerUrl);

function withoutIconProperties(properties = {}) {
  return Object.fromEntries(Object.entries(properties).filter(([name]) => !name.startsWith('icon-')));
}

function withoutSprites(layer) {
  // Keep the base fill colour and opacity, without the overlaid texture.
  if (layer.paint?.['fill-pattern']) {
    const { 'fill-pattern': pattern, ...paint } = layer.paint;
    return [{ ...layer, paint }];
  }
  const layout = layer.layout;
  if (layer.type !== 'symbol' || !layout?.['icon-image']) return [layer];
  if (!layout['text-field']) return [];
  const textLayout = withoutIconProperties(layout);
  delete textLayout['text-optional'];
  return [{ ...layer, layout: textLayout, paint: withoutIconProperties(layer.paint) }];
}

export function addStoreBasemap(map, onUnavailable, onLoad) {
  // MapLibre fetches a declared sprite atlas even when no layer uses it.
  const { sprite, layers: baseLayers, ...style } = baseStyle;
  const visibleLandUse = ['!', ['in', ['get', 'kind'], ['literal', HIDDEN_LAND_USES]]];
  const layers = baseLayers
    .filter(layer => layer.type !== 'symbol' || !HIDDEN_PLACE_SYMBOL_SOURCES.has(layer['source-layer']))
    .flatMap(withoutSprites)
    .map(layer => {
      if (layer.type !== 'fill' || layer['source-layer'] !== 'land') return layer;
      return { ...layer, filter: layer.filter ? ['all', layer.filter, visibleLandUse] : visibleLandUse };
    });

  const layer = maplibreGL({ style: { ...style, layers }, prefetchZoomDelta: 0 });
  const removeLayer = layer.onRemove;
  // WebGL can fail before the adapter creates its MapLibre map.
  layer.onRemove = function (leafletMap) {
    if (this.getMaplibreMap()) removeLayer.call(this, leafletMap);
    else this.getContainer()?.remove();
  };

  try {
    layer.addTo(map);
  } catch (error) {
    if (map.hasLayer(layer)) map.removeLayer(layer);
    throw error;
  }

  const timer = setTimeout(onUnavailable, 15000);
  layer.getMaplibreMap().once('load', () => {
    clearTimeout(timer);
    onLoad();
  });
}
