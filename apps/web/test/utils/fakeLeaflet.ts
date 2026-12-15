type LatLng = { lat: number; lng: number };
type LatLngExpression = LatLng | [number, number];
type Handler = (event: never) => void;

function toLatLng(value: LatLngExpression): LatLng {
  return Array.isArray(value)
    ? { lat: value[0], lng: value[1] }
    : { lat: value.lat, lng: value.lng };
}

export class FakeMarker {
  latlng: LatLng;
  options: Record<string, unknown>;
  handlers = new Map<string, Handler>();
  setLatLngCalls: LatLng[] = [];

  constructor(latlng: LatLngExpression, options: Record<string, unknown>) {
    this.latlng = toLatLng(latlng);
    this.options = options;
  }

  addTo() {
    return this;
  }

  setLatLng(latlng: LatLngExpression) {
    this.latlng = toLatLng(latlng);
    this.setLatLngCalls.push(this.latlng);
    return this;
  }

  getLatLng() {
    return this.latlng;
  }

  on(event: string, handler: Handler) {
    this.handlers.set(event, handler);
    return this;
  }
}

export class FakeMap {
  element: unknown;
  options: Record<string, unknown>;
  center: LatLng | null = null;
  zoom: number | undefined;
  panToCalls: LatLng[] = [];
  handlers = new Map<string, Handler>();
  removed = false;

  constructor(element: unknown, options: Record<string, unknown>) {
    this.element = element;
    this.options = options;
    if (options.center !== undefined) {
      this.center = toLatLng(options.center as LatLngExpression);
    }
    if (typeof options.zoom === 'number') {
      this.zoom = options.zoom;
    }
  }

  setView(center: LatLngExpression, zoom?: number) {
    this.center = toLatLng(center);
    this.zoom = zoom;
    return this;
  }

  panTo(latlng: LatLngExpression) {
    const parsed = toLatLng(latlng);
    this.panToCalls.push(parsed);
    this.center = parsed;
    return this;
  }

  on(event: string, handler: Handler) {
    this.handlers.set(event, handler);
    return this;
  }

  remove() {
    this.removed = true;
  }

  invalidateSize() {
    return this;
  }
}

export const fakeLeafletState = {
  maps: [] as FakeMap[],
  markers: [] as FakeMarker[],
  tileLayers: [] as { url: string; options: Record<string, unknown> }[],
  failOnInit: false,
};

export function resetFakeLeaflet() {
  fakeLeafletState.maps.length = 0;
  fakeLeafletState.markers.length = 0;
  fakeLeafletState.tileLayers.length = 0;
  fakeLeafletState.failOnInit = false;
}

const fakeLeafletBase = {
  map(element: unknown, options: Record<string, unknown> = {}) {
    if (fakeLeafletState.failOnInit) {
      throw new Error('fake leaflet init failure');
    }
    const map = new FakeMap(element, options);
    fakeLeafletState.maps.push(map);
    return map;
  },
  tileLayer(url: string, options: Record<string, unknown> = {}) {
    fakeLeafletState.tileLayers.push({ url, options });
    return {
      addTo() {
        return this;
      },
    };
  },
  marker(latlng: LatLngExpression, options: Record<string, unknown> = {}) {
    const marker = new FakeMarker(latlng, options);
    fakeLeafletState.markers.push(marker);
    return marker;
  },
  divIcon(options: Record<string, unknown>) {
    return options;
  },
};

export const fakeLeaflet = {
  ...fakeLeafletBase,
  default: fakeLeafletBase,
};
