import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  formatGuardCoordinate,
  parseGuardCoordinates,
  GUARD_MAP_DEFAULT_CENTER,
  type Coordinates,
} from './guardCoordinates';

type GuardCoordinateMapProps = {
  latitude: string;
  longitude: string;
  disabled?: boolean;
  onCoordinatesChange: (latitude: string, longitude: string) => void;
};

const EPSILON = 1e-9;
const MAP_FALLBACK_TEXT =
  'Map unavailable here. Enter latitude and longitude manually below.';

export default function GuardCoordinateMap({
  latitude,
  longitude,
  disabled = false,
  onCoordinatesChange,
}: GuardCoordinateMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const callbackRef = useRef(onCoordinatesChange);
  const disabledRef = useRef(disabled);
  const initialCenterRef = useRef<Coordinates>(
    parseGuardCoordinates(latitude, longitude) ?? GUARD_MAP_DEFAULT_CENTER
  );
  const initialDisabledRef = useRef(disabled);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    callbackRef.current = onCoordinatesChange;
  }, [onCoordinatesChange]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) {
      return;
    }
    try {
      const center = initialCenterRef.current;
      const map = L.map(container, {
        center: [center.lat, center.lng],
        zoom: 13,
        maxZoom: 19,
      });
      mapRef.current = map;
      try {
        map.invalidateSize();
      } catch {
        // Size can be unavailable before layout; the map still works.
      }
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);

      const marker = L.marker([center.lat, center.lng], {
        draggable: !initialDisabledRef.current,
        icon: L.divIcon({
          className: 'guard-map-pin',
          html: '<span class="guard-map-pin-dot"></span>',
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        }),
      });
      marker.addTo(map);
      markerRef.current = marker;

      map.on('click', (event: L.LeafletMouseEvent) => {
        if (disabledRef.current) {
          return;
        }
        try {
          marker.setLatLng(event.latlng);
          callbackRef.current(
            formatGuardCoordinate(event.latlng.lat),
            formatGuardCoordinate(event.latlng.lng)
          );
        } catch {
          // A broken map interaction must never break the form.
        }
      });
      marker.on('dragend', () => {
        if (disabledRef.current) {
          return;
        }
        try {
          const position = marker.getLatLng();
          callbackRef.current(
            formatGuardCoordinate(position.lat),
            formatGuardCoordinate(position.lng)
          );
        } catch {
          // Ignore failures so the form stays usable.
        }
      });
    } catch {
      setFailed(true);
    }

    return () => {
      try {
        mapRef.current?.remove();
      } catch {
        // Cleanup failure leaves the form usable.
      }
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) {
      return;
    }
    if (disabled) {
      marker.dragging?.disable();
    } else {
      marker.dragging?.enable();
    }
  }, [disabled]);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) {
      return;
    }
    const parsed = parseGuardCoordinates(latitude, longitude);
    if (!parsed) {
      return;
    }
    try {
      const current = marker.getLatLng();
      if (
        Math.abs(current.lat - parsed.lat) > EPSILON ||
        Math.abs(current.lng - parsed.lng) > EPSILON
      ) {
        marker.setLatLng([parsed.lat, parsed.lng]);
        map.panTo([parsed.lat, parsed.lng]);
      }
    } catch {
      // Sync failure leaves the typed inputs untouched.
    }
  }, [latitude, longitude]);

  if (failed) {
    return (
      <div
        role="status"
        className="guard-map flex h-64 w-full items-center justify-center overflow-hidden rounded-control border border-c bg-panel px-4 text-center text-xs text-muted"
      >
        {MAP_FALLBACK_TEXT}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="guard-map h-64 w-full overflow-hidden rounded-control border border-c bg-panel isolate"
      aria-label="Check-in location map"
      data-testid="guard-coordinate-map"
    />
  );
}
