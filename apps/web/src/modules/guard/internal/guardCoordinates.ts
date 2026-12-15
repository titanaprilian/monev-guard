export type Coordinates = { lat: number; lng: number };

export const GUARD_MAP_DEFAULT_CENTER: Coordinates = {
  lat: -6.2088,
  lng: 106.8456,
};

export function parseGuardCoordinates(
  latitude: string,
  longitude: string
): Coordinates | null {
  const trimmedLatitude = latitude.trim();
  const trimmedLongitude = longitude.trim();
  if (!trimmedLatitude || !trimmedLongitude) {
    return null;
  }
  const lat = Number(trimmedLatitude);
  const lng = Number(trimmedLongitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }
  return { lat, lng };
}

export function formatGuardCoordinate(value: number): string {
  if (!Number.isFinite(value)) {
    return '';
  }
  const trimmed = value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
  return trimmed === '-0' ? '0' : trimmed;
}
