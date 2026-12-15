import { Component, Suspense, lazy, useState, type ReactNode } from 'react';
import { LocateFixed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatGuardCoordinate } from './guardCoordinates';

const GuardCoordinateMap = lazy(() => import('./GuardCoordinateMap'));

const MAP_FALLBACK_TEXT =
  'Map unavailable here. Enter latitude and longitude manually below.';

type GuardCoordinatePickerProps = {
  latitude: string;
  longitude: string;
  disabled?: boolean;
  onCoordinatesChange: (latitude: string, longitude: string) => void;
};

class GuardCoordinateMapBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="status"
          className="guard-map flex h-64 w-full items-center justify-center overflow-hidden rounded-control border border-c bg-panel px-4 text-center text-xs text-muted"
        >
          {MAP_FALLBACK_TEXT}
        </div>
      );
    }
    return this.props.children;
  }
}

function geolocationErrorMessage(code: number): string {
  switch (code) {
    case 1:
      return 'Location permission was denied. Allow location access or enter coordinates manually.';
    case 2:
      return 'Your current location is unavailable. Enter coordinates manually.';
    case 3:
      return 'Timed out waiting for your location. Try again or enter coordinates manually.';
    default:
      return 'Could not determine your location. Enter coordinates manually.';
  }
}

export function GuardCoordinatePicker({
  latitude,
  longitude,
  disabled = false,
  onCoordinatesChange,
}: GuardCoordinatePickerProps) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const handleUseMyLocation = () => {
    if (disabled || locating) {
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !('geolocation' in navigator) ||
      !navigator.geolocation
    ) {
      setGeoError(
        'Geolocation is not supported in this browser. Enter coordinates manually.'
      );
      return;
    }
    setGeoError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onCoordinatesChange(
          formatGuardCoordinate(position.coords.latitude),
          formatGuardCoordinate(position.coords.longitude)
        );
        setGeoError(null);
        setLocating(false);
      },
      (error) => {
        setGeoError(geolocationErrorMessage(error.code));
        setLocating(false);
      },
      { timeout: 10000, maximumAge: 0 }
    );
  };

  return (
    <div className="space-y-2">
      <div>
        <p className="text-xs mono text-muted uppercase tracking-wide">
          Check-in map
        </p>
        <p className="text-xs text-muted">
          Click the map or drag the pin to set coordinates.
        </p>
      </div>
      <GuardCoordinateMapBoundary>
        <Suspense
          fallback={
            <div
              role="status"
              aria-busy="true"
              className="guard-map flex h-64 w-full items-center justify-center overflow-hidden rounded-control border border-c bg-panel text-xs text-muted"
            >
              Loading map…
            </div>
          }
        >
          <GuardCoordinateMap
            latitude={latitude}
            longitude={longitude}
            disabled={disabled}
            onCoordinatesChange={onCoordinatesChange}
          />
        </Suspense>
      </GuardCoordinateMapBoundary>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleUseMyLocation}
          disabled={disabled || locating}
          aria-busy={locating}
        >
          <LocateFixed aria-hidden="true" />
          {locating ? 'Locating…' : 'Use my location'}
        </Button>
      </div>
      {geoError && (
        <p role="alert" className="text-xs text-[var(--error)]">
          {geoError}
        </p>
      )}
    </div>
  );
}
