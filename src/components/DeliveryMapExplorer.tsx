import {FormEvent, MouseEvent, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  Circle,
  ColorScheme,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  ExternalLink,
  Layers,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {useMapsAvailability} from './MapsProvider';
import {
  ABUJA_QUICK_AREAS,
  buildGoogleMapsSearchLink,
  formatNaira,
  requestBrowserLocation,
  searchAbujaPlaces,
} from '../utils/geo';
import {vibrateTap, vibrateWarning} from '../utils/haptics';

function usePlaceAutocompleteSuggestions(
  inputString: string,
  kitchenLat: number,
  kitchenLng: number
) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = inputString.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    const {AutocompleteSessionToken, AutocompleteSuggestion} = placesLib;
    if (!sessionTokenRef.current) {
      sessionTokenRef.current = new AutocompleteSessionToken();
    }

    let cancelled = false;
    setIsLoading(true);

    const request: google.maps.places.AutocompleteRequest = {
      input: trimmed,
      sessionToken: sessionTokenRef.current,
      includedRegionCodes: ['ng'],
      locationBias: {
        center: {lat: kitchenLat, lng: kitchenLng},
        radius: 20000,
      },
    };

    AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
      .then((res: {suggestions?: google.maps.places.AutocompleteSuggestion[]}) => {
        if (cancelled) return;
        setSuggestions(res?.suggestions ?? []);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSuggestions([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, inputString, kitchenLat, kitchenLng]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
  }, []);

  return {suggestions, isLoading, resetSession};
}

function DeliveryRouteLayer({
  origin,
  destination,
  onRouteInfo,
}: {
  origin: google.maps.LatLngLiteral;
  destination: google.maps.LatLngLiteral;
  onRouteInfo: (durationText: string) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!map || !routesLib) return;
    const sameSpot =
      Math.abs(origin.lat - destination.lat) < 0.0005 &&
      Math.abs(origin.lng - destination.lng) < 0.0005;
    if (sameSpot) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      return;
    }

    let cancelled = false;
    const request = {
      origin,
      destination,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis'],
    };

    const RouteClass = (routesLib as unknown as {
      Route?: {
        computeRoutes?: (req: unknown) => Promise<{
          routes?: Array<{
            createPolylines: () => google.maps.Polyline[];
            durationMillis?: number;
          }>;
        }>;
      };
    }).Route;

    if (!RouteClass?.computeRoutes) return;

    RouteClass.computeRoutes(request)
      .then((res) => {
        if (cancelled) return;
        polylinesRef.current.forEach((p) => p.setMap(null));
        polylinesRef.current = [];
        const primary = res?.routes?.[0];
        if (!primary) return;
        const lines = primary.createPolylines();
        lines.forEach((line) => {
          line.setOptions({
            strokeColor: '#F59E0B',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
          line.setMap(map);
        });
        polylinesRef.current = lines;
        if (primary.durationMillis) {
          const mins = Math.max(1, Math.round(primary.durationMillis / 60000));
          onRouteInfo(`~${mins} min drive`);
        }
      })
      .catch((err: unknown) => {
        const msg = String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, routesLib, origin.lat, origin.lng, destination.lat, destination.lng, onRouteInfo]);

  return null;
}

function MapCameraController({
  destination,
}: {
  destination: google.maps.LatLngLiteral;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    map.panTo(destination);
  }, [map, destination.lat, destination.lng]);

  return null;
}

function LiveGoogleMapFallback() {
  const {settings, deliveryZones, deliveryPin, setDeliveryPinCoords} = useStore();
  const [viewMode, setViewMode] = useState<'live' | 'zones'>('live');
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const maxSpanKm = Math.max(settings.max_radius_km + 2, 14);
  const kmPerDegLat = 110.574;
  const kmPerDegLng =
    111.32 * Math.cos((settings.kitchen_lat * Math.PI) / 180);

  const toPercent = (lat: number, lng: number) => {
    const dxKm = (lng - settings.kitchen_lng) * kmPerDegLng;
    const dyKm = (lat - settings.kitchen_lat) * kmPerDegLat;
    const x = 50 + (dxKm / maxSpanKm) * 44;
    const y = 50 - (dyKm / maxSpanKm) * 44;
    return {
      x: Math.max(4, Math.min(96, x)),
      y: Math.max(6, Math.min(94, y)),
    };
  };

  const handleSurfaceClick = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    const dxKm = ((px - 50) / 44) * maxSpanKm;
    const dyKm = ((50 - py) / 44) * maxSpanKm;
    const lat = settings.kitchen_lat + dyKm / kmPerDegLat;
    const lng = settings.kitchen_lng + dxKm / kmPerDegLng;
    vibrateTap();
    setDeliveryPinCoords(
      lat,
      lng,
      `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`
    );
  };

  const customerPos = toPercent(deliveryPin.lat, deliveryPin.lng);
  const embedSrc = `https://maps.google.com/maps?q=${deliveryPin.lat.toFixed(5)},${deliveryPin.lng.toFixed(5)}&t=m&z=14&output=embed`;

  useEffect(() => {
    setIframeLoaded(false);
  }, [embedSrc]);

  return (
    <div className="absolute inset-0 w-full h-full flex flex-col bg-zinc-950 text-zinc-100 select-none">
      {/* Main Interactive Map Surface */}
      <div className="relative flex-1 overflow-hidden">
        {/* Top Floating Controls */}
        <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center p-1 rounded-xl bg-zinc-950/85 border border-white/15 backdrop-blur-md shadow-lg">
            <button
              type="button"
              onClick={() => {
                vibrateTap();
                setViewMode('live');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                viewMode === 'live'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-200 hover:text-white'
              }`}
            >
              <MapPin className="w-3 h-3" />
              <span>Live Map</span>
            </button>
            <button
              type="button"
              onClick={() => {
                vibrateTap();
                setViewMode('zones');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                viewMode === 'zones'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-200 hover:text-white'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Zone Rings</span>
            </button>
          </div>

          <a
            href={buildGoogleMapsSearchLink(deliveryPin.lat, deliveryPin.lng)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-950/85 border border-white/15 text-amber-400 text-[11px] font-semibold hover:bg-zinc-900 backdrop-blur-md shadow-lg transition-colors"
          >
            <span>Open Google Maps</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {viewMode === 'live' ? (
          <div className="relative w-full h-full bg-zinc-900">
            {!iframeLoaded && (
              <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/90 text-xs text-zinc-400 pointer-events-none z-10">
                Loading live Google Map for {deliveryPin.address}...
              </div>
            )}
            <iframe
              key={embedSrc}
              title={`Live Google Map for ${deliveryPin.address}`}
              src={embedSrc}
              onLoad={() => setIframeLoaded(true)}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>
        ) : (
          <div
            onClick={handleSurfaceClick}
            role="application"
            aria-label="Interactive Abuja delivery zone coverage map. Tap anywhere to move your delivery pin."
            className="relative w-full h-full overflow-hidden cursor-crosshair bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.12)_0%,rgba(10,10,12,0.98)_72%)]"
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
                backgroundSize: '36px 36px',
              }}
            />

            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {deliveryZones.map((zone, idx) => {
                const r = (zone.max_km / maxSpanKm) * 44;
                const isOuter = idx === deliveryZones.length - 1;
                return (
                  <circle
                    key={zone.zone}
                    cx={50}
                    cy={50}
                    r={r}
                    fill="rgba(245, 158, 11, 0.03)"
                    stroke={isOuter ? 'rgba(239, 68, 68, 0.45)' : 'rgba(245, 158, 11, 0.28)'}
                    strokeWidth="0.35"
                    strokeDasharray={isOuter ? '1.2 1' : undefined}
                  />
                );
              })}

              <line
                x1={50}
                y1={50}
                x2={customerPos.x}
                y2={customerPos.y}
                stroke={deliveryPin.withinRadius ? '#F59E0B' : '#EF4444'}
                strokeWidth="0.55"
                strokeDasharray="1.4 1"
              />
            </svg>

            {ABUJA_QUICK_AREAS.map((spot) => {
              const p = toPercent(spot.lat, spot.lng);
              return (
                <button
                  key={spot.label}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    vibrateTap();
                    setDeliveryPinCoords(spot.lat, spot.lng, `${spot.label}, Abuja`);
                  }}
                  style={{left: `${p.x}%`, top: `${p.y}%`}}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-10 group flex flex-col items-center"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-200 border border-zinc-950 group-hover:bg-amber-400 group-hover:scale-125 transition-all" />
                  <span className="mt-1 px-1.5 py-0.5 rounded bg-zinc-900/90 border border-white/10 text-[10px] font-medium text-zinc-200 whitespace-nowrap group-hover:border-amber-400/60">
                    {spot.label}
                  </span>
                </button>
              );
            })}

            <div
              style={{left: '50%', top: '50%'}}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none flex flex-col items-center"
            >
              <span className="w-4 h-4 rounded-full bg-red-500 border-2 border-white shadow-lg" />
              <span className="mt-1 px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold whitespace-nowrap shadow">
                {settings.business_name} Kitchen
              </span>
            </div>

            <div
              style={{left: `${customerPos.x}%`, top: `${customerPos.y}%`}}
              className="absolute -translate-x-1/2 -translate-y-full z-20 pointer-events-none flex flex-col items-center transition-all duration-200"
            >
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shadow-md mb-1 ${
                  deliveryPin.withinRadius
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-red-500 text-white'
                }`}
              >
                Your Pin · {deliveryPin.distanceKm} km
              </span>
              <MapPin
                className={`w-6 h-6 drop-shadow-md ${
                  deliveryPin.withinRadius ? 'text-amber-400' : 'text-red-400'
                }`}
                fill="currentColor"
              />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Live Map Status Bar */}
      <div className="px-3.5 py-2 bg-zinc-900/95 border-t border-white/10 flex items-center justify-between gap-2 text-[11px] text-zinc-300">
        <span className="truncate">
          {viewMode === 'live'
            ? `Live Google Map · ${deliveryPin.address}`
            : 'Tap anywhere on the rings to set a custom pin, then switch to Live Map'}
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-emerald-400 shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>{viewMode === 'live' ? 'LIVE MAP' : 'ZONE RINGS'}</span>
        </span>
      </div>
    </div>
  );
}

function InteractiveGoogleMapCanvas({
  onRouteInfo,
}: {
  onRouteInfo: (durationText: string) => void;
}) {
  const {settings, deliveryZones, deliveryPin, setDeliveryPinCoords, theme} =
    useStore();
  const loadingStatus = useApiLoadingStatus();
  const [kitchenRef, kitchenMarker] = useAdvancedMarkerRef();
  const [showKitchenInfo, setShowKitchenInfo] = useState(false);
  const [authBlocked, setAuthBlocked] = useState(false);

  useEffect(() => {
    const onQuotaOrAuth = () => {
      if (
        loadingStatus === APILoadingStatus.FAILED ||
        loadingStatus === APILoadingStatus.AUTH_FAILURE
      ) {
        setAuthBlocked(true);
      }
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaOrAuth);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaOrAuth);
  }, [loadingStatus]);

  const kitchenPos = useMemo(
    () => ({lat: settings.kitchen_lat, lng: settings.kitchen_lng}),
    [settings.kitchen_lat, settings.kitchen_lng]
  );

  const destPos = useMemo(
    () => ({lat: deliveryPin.lat, lng: deliveryPin.lng}),
    [deliveryPin.lat, deliveryPin.lng]
  );

  if (
    authBlocked ||
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return <LiveGoogleMapFallback />;
  }

  return (
    <div className="absolute inset-0 w-full h-full">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={kitchenPos}
        defaultZoom={12}
        gestureHandling="greedy"
        colorScheme={theme === 'dark' ? ColorScheme.DARK : ColorScheme.LIGHT}
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{width: '100%', height: '100%'}}
        onClick={(ev) => {
          const latLng = ev.detail.latLng;
          if (!latLng) return;
          setDeliveryPinCoords(
            latLng.lat,
            latLng.lng,
            `Pinned (${latLng.lat.toFixed(4)}, ${latLng.lng.toFixed(4)})`
          );
        }}
      >
        <MapCameraController destination={destPos} />
      {/* Concentric Delivery Zone Circles from Kitchen */}
      {deliveryZones.map((zone, idx) => (
        <Circle
          key={zone.zone}
          center={kitchenPos}
          radius={zone.max_km * 1000}
          clickable={false}
          strokeColor={idx === deliveryZones.length - 1 ? '#EF4444' : '#F59E0B'}
          strokeOpacity={0.35}
          strokeWeight={1.5}
          fillColor="#F59E0B"
          fillOpacity={0.04}
        />
      ))}

      {/* Kitchen Marker */}
      <AdvancedMarker
        ref={kitchenRef}
        position={kitchenPos}
        title="5ive7even Kitchen"
        onClick={() => setShowKitchenInfo((v) => !v)}
      >
        <Pin background="#EF4444" borderColor="#991B1B" glyphColor="#FFFFFF" />
      </AdvancedMarker>

      {showKitchenInfo && kitchenMarker && (
        <InfoWindow
          anchor={kitchenMarker}
          onCloseClick={() => setShowKitchenInfo(false)}
        >
          <div className="text-zinc-900 p-1">
            <p className="font-semibold text-sm">{settings.business_name} Kitchen</p>
            <p className="text-xs text-zinc-600">{settings.service_areas}</p>
          </div>
        </InfoWindow>
      )}

      {/* Draggable Customer Delivery Pin */}
      <AdvancedMarker
        position={destPos}
        draggable
        title="Your Delivery Location"
        onDragEnd={(ev) => {
          const lat = ev.latLng?.lat();
          const lng = ev.latLng?.lng();
          if (typeof lat === 'number' && typeof lng === 'number') {
            setDeliveryPinCoords(lat, lng, `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
          }
        }}
      >
        <Pin background="#F59E0B" borderColor="#B45309" glyphColor="#09090B" />
      </AdvancedMarker>

      <DeliveryRouteLayer
        origin={kitchenPos}
        destination={destPos}
        onRouteInfo={onRouteInfo}
      />
      </GoogleMap>
    </div>
  );
}

function PlacesSearchInput({
  onSelectPlace,
}: {
  onSelectPlace: (lat: number, lng: number, address: string) => void;
}) {
  const {settings} = useStore();
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const {suggestions, resetSession} = usePlaceAutocompleteSuggestions(
    query,
    settings.kitchen_lat,
    settings.kitchen_lng
  );

  if (
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return <LocalAbujaSearchInput onSelectPlace={onSelectPlace} />;
  }

  const handleInput = (e: FormEvent<HTMLInputElement>) => {
    setQuery((e.target as HTMLInputElement).value);
  };

  const handlePick = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      const loc = place.location;
      if (loc) {
        const label =
          place.formattedAddress ||
          place.displayName ||
          suggestion.placePrediction.text.text;
        onSelectPlace(loc.lat(), loc.lng(), label);
        setQuery(label);
      }
      resetSession();
    } catch (err: unknown) {
      const msg = String(err);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }
  };

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
        <input
          type="text"
          value={query}
          onInput={handleInput}
          placeholder="Search street or estate in Dakwa, Dei-Dei, Kubwa, Dutse Alhaji..."
          aria-label="Search delivery address"
          className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl text-sm bg-zinc-100 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
        />
      </div>

      {suggestions.length > 0 && (
        <ul className="absolute z-30 left-0 right-0 mt-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/15 shadow-xl overflow-hidden max-h-60 overflow-y-auto">
          {suggestions.map((s, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => void handlePick(s)}
                className="w-full min-h-[44px] px-4 py-2.5 text-left text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 hover:bg-amber-500/10 border-b last:border-b-0 border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center gap-2.5"
              >
                <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">{s.placePrediction?.text.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LocalAbujaSearchInput({
  onSelectPlace,
}: {
  onSelectPlace: (lat: number, lng: number, address: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const matches = useMemo(() => searchAbujaPlaces(query), [query]);

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          placeholder="Search Dakwa, Dei-Dei, Zuba, Kubwa, Dutse Alhaji..."
          aria-label="Search delivery area or estate"
          className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl text-sm bg-zinc-100 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
        />
      </div>

      {open && matches.length > 0 && (
        <ul className="absolute z-30 left-0 right-0 mt-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/15 shadow-xl overflow-hidden max-h-60 overflow-y-auto">
          {matches.map((place) => (
            <li key={place.label}>
              <button
                type="button"
                onClick={() => {
                  vibrateTap();
                  onSelectPlace(place.lat, place.lng, `${place.label}, Abuja`);
                  setQuery(place.label);
                  setOpen(false);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 text-left text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 hover:bg-amber-500/10 border-b last:border-b-0 border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center gap-2.5"
              >
                <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">{place.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DeliveryMapExplorer({onStartOrder}: {onStartOrder?: () => void}) {
  const {
    deliveryZones,
    settings,
    deliveryPin,
    locationConfirmed,
    setDeliveryPinCoords,
    confirmDeliveryLocation,
    pushToast,
  } = useStore();
  const {hasMapsKey} = useMapsAvailability();
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handleUseGps = async () => {
    vibrateTap();
    setLocating(true);
    setGpsError(null);
    const result = await requestBrowserLocation();
    if (!isMountedRef.current) return;
    setLocating(false);

    if (!result.ok) {
      vibrateWarning();
      setGpsError(result.message);
      pushToast(result.message, 'error');
      return;
    }

    const pin = setDeliveryPinCoords(result.lat, result.lng, result.label);
    if (pin.withinRadius) {
      pushToast(
        `GPS locked: Zone ${pin.zone?.zone ?? 1} (${pin.distanceKm} km)`,
        'success'
      );
    } else {
      vibrateWarning();
      pushToast(
        `GPS pinned ${pin.distanceKm} km away (beyond ${settings.max_radius_km} km delivery range).`,
        'error'
      );
    }
  };

  const handleRouteInfo = useCallback(
    (durationText: string) => {
      setDeliveryPinCoords(
        deliveryPin.lat,
        deliveryPin.lng,
        deliveryPin.address,
        durationText
      );
    },
    [deliveryPin.lat, deliveryPin.lng, deliveryPin.address, setDeliveryPinCoords]
  );

  return (
    <section
      id="zones"
      className="py-8 md:py-14 border-b border-zinc-900/[0.08] dark:border-white/[0.08]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
              Delivery Zones & Live Map
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Pin your drop-off spot on Google Maps to calculate exact distance and delivery fee from our kitchen.
            </p>
          </div>
          <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
            Max radius: {settings.max_radius_km} km
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
          {/* Left Panel: Search, Zone Table, Live Pin Readout */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-5 rounded-2xl p-4 sm:p-6 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08]">
            <div className="space-y-5">
              {hasMapsKey ? (
                <PlacesSearchInput
                  onSelectPlace={(lat, lng, addr) =>
                    setDeliveryPinCoords(lat, lng, addr)
                  }
                />
              ) : (
                <LocalAbujaSearchInput
                  onSelectPlace={(lat, lng, addr) => {
                    setGpsError(null);
                    setDeliveryPinCoords(lat, lng, addr);
                  }}
                />
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleUseGps()}
                  disabled={locating}
                  className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 disabled:opacity-70 transition-colors"
                >
                  <Crosshair className={`w-3.5 h-3.5 ${locating ? 'animate-spin' : ''}`} />
                  <span>{locating ? 'Locating...' : 'Use My GPS'}</span>
                </button>

                {ABUJA_QUICK_AREAS.map((spot) => (
                  <button
                    key={spot.label}
                    type="button"
                    onClick={() => {
                      setGpsError(null);
                      setDeliveryPinCoords(spot.lat, spot.lng, `${spot.label}, Abuja`);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-900/10 dark:border-white/10 hover:border-amber-500/40 transition-colors"
                  >
                    {spot.label}
                  </button>
                ))}
              </div>

              {gpsError && (
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{gpsError}</span>
                </p>
              )}

              {/* Active Pin Readout */}
              <div
                className={`p-4 rounded-xl border space-y-2.5 ${
                  !deliveryPin.withinRadius
                    ? 'bg-red-500/10 border-red-500/30'
                    : locationConfirmed
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-zinc-50 dark:bg-zinc-900/80 border-zinc-900/[0.06] dark:border-white/[0.08]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                      {!deliveryPin.withinRadius ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      ) : locationConfirmed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      )}
                      <span>
                        {!deliveryPin.withinRadius
                          ? 'Outside Delivery Zone'
                          : locationConfirmed
                            ? 'Location Confirmed'
                            : 'Tap GPS, area, or map pin'}
                      </span>
                    </p>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-white truncate mt-0.5">
                      {deliveryPin.address}
                    </p>
                  </div>
                  <a
                    href={buildGoogleMapsSearchLink(deliveryPin.lat, deliveryPin.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    <span>Open Map</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-zinc-900/[0.06] dark:border-white/[0.06]">
                  <div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Distance</p>
                    <p className="font-mono text-sm font-semibold text-zinc-950 dark:text-white tabular-nums">
                      {deliveryPin.distanceKm} km
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Zone</p>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                      {deliveryPin.withinRadius && deliveryPin.zone
                        ? `Zone ${deliveryPin.zone.zone}`
                        : 'Out of Area'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Fee</p>
                    <p className="font-mono text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                      {deliveryPin.withinRadius && deliveryPin.zone
                        ? formatNaira(deliveryPin.zone.fee)
                        : 'Blocked'}
                    </p>
                  </div>
                </div>

                {!deliveryPin.withinRadius && (
                  <p className="text-xs text-red-500 font-medium pt-1">
                    Beyond {settings.max_radius_km} km delivery radius. Move pin closer to {settings.service_areas} or chat on WhatsApp.
                  </p>
                )}
                {deliveryPin.durationText && deliveryPin.withinRadius && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 pt-1">
                    <Navigation className="w-3 h-3 text-amber-500" />
                    <span>Estimated road transit: {deliveryPin.durationText}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Tab 3: Delivery Zones Fee Table */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Delivery Fee Schedule
              </p>
              <div className="divide-y divide-zinc-900/[0.06] dark:divide-white/[0.06] border border-zinc-900/[0.06] dark:border-white/[0.08] rounded-xl overflow-hidden">
                {deliveryZones.map((z) => {
                  const isCurrent = deliveryPin.zone?.zone === z.zone && deliveryPin.withinRadius;
                  return (
                    <div
                      key={z.zone}
                      className={`px-3.5 py-2.5 flex items-center justify-between text-xs ${
                        isCurrent
                          ? 'bg-amber-500/10 text-zinc-950 dark:text-white font-semibold'
                          : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono tabular-nums">
                          {z.min_km}–{z.max_km} km
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{z.label}</span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-zinc-950 dark:text-zinc-100">
                        {formatNaira(z.fee)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {onStartOrder && (
                <button
                  type="button"
                  onClick={() => {
                    if (!deliveryPin.withinRadius) {
                      vibrateWarning();
                      pushToast(
                        `Location is outside our ${settings.max_radius_km} km delivery zone. Move pin closer first.`,
                        'error'
                      );
                      return;
                    }
                    vibrateTap();
                    confirmDeliveryLocation();
                    pushToast('Delivery location confirmed!', 'success');
                    onStartOrder();
                  }}
                  className={`w-full min-h-[44px] mt-2 rounded-xl text-xs font-semibold transition-colors ${
                    deliveryPin.withinRadius
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                      : 'bg-zinc-900 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed'
                  }`}
                >
                  {deliveryPin.withinRadius
                    ? 'Confirm Location & Start Ordering'
                    : 'Move Pin Inside Delivery Zone'}
                </button>
              )}
            </div>
          </div>

          {/* Right Panel: Interactive Google Map (Responsive fixed height across all viewports) */}
          <div className="lg:col-span-7 rounded-2xl overflow-hidden border border-zinc-900/[0.08] dark:border-white/[0.08] bg-zinc-950 h-[320px] sm:h-[440px] lg:h-[540px] relative">
            {hasMapsKey ? (
              <InteractiveGoogleMapCanvas onRouteInfo={handleRouteInfo} />
            ) : (
              <LiveGoogleMapFallback />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
