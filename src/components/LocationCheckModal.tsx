import {FormEvent, useCallback, useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  APILoadingStatus,
  useApiLoadingStatus,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  MapPin,
  MessageCircle,
  Search,
  X,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {useMapsAvailability} from './MapsProvider';
import {
  ABUJA_QUICK_AREAS,
  formatNaira,
  requestBrowserLocation,
  searchAbujaPlaces,
} from '../utils/geo';
import {vibrateTap, vibrateWarning} from '../utils/haptics';
import {buildWhatsAppQuickOrderUrl} from '../utils/whatsapp';

interface LocationCheckModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmed: () => void;
  onOpenFullMap: () => void;
}

function PlacesGateSearch({
  onSelectPlace,
}: {
  onSelectPlace: (lat: number, lng: number, address: string) => void;
}) {
  const {settings} = useStore();
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    const {AutocompleteSessionToken, AutocompleteSuggestion} = placesLib;
    if (!sessionTokenRef.current) {
      sessionTokenRef.current = new AutocompleteSessionToken();
    }

    let cancelled = false;
    AutocompleteSuggestion.fetchAutocompleteSuggestions({
      input: trimmed,
      sessionToken: sessionTokenRef.current,
      includedRegionCodes: ['ng'],
      locationBias: {
        center: {lat: settings.kitchen_lat, lng: settings.kitchen_lng},
        radius: 25000,
      },
    })
      .then((res: {suggestions?: google.maps.places.AutocompleteSuggestion[]}) => {
        if (!cancelled) setSuggestions(res?.suggestions ?? []);
      })
      .catch(() => {
        if (!cancelled) setSuggestions([]);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, query, settings.kitchen_lat, settings.kitchen_lng]);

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
      sessionTokenRef.current = null;
      setSuggestions([]);
    } catch {
      setSuggestions([]);
    }
  };

  if (
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return <LocalAbujaGateSearch onSelectPlace={onSelectPlace} />;
  }

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
        <input
          type="text"
          value={query}
          onInput={(e: FormEvent<HTMLInputElement>) =>
            setQuery((e.target as HTMLInputElement).value)
          }
          placeholder="Search street, estate, or area in Abuja..."
          aria-label="Search delivery street or estate"
          className="w-full min-h-[44px] pl-10 pr-4 rounded-xl text-sm bg-white dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
        />
      </div>

      {suggestions.length > 0 && (
        <ul className="absolute z-30 left-0 right-0 mt-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/15 shadow-xl overflow-hidden max-h-52 overflow-y-auto">
          {suggestions.map((s, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => void handlePick(s)}
                className="w-full min-h-[42px] px-3.5 py-2 text-left text-xs text-zinc-800 dark:text-zinc-200 hover:bg-amber-500/10 border-b last:border-b-0 border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center gap-2"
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

function LocalAbujaGateSearch({
  onSelectPlace,
}: {
  onSelectPlace: (lat: number, lng: number, address: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const matches = searchAbujaPlaces(query);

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
          placeholder="Search Kubwa, Gwarinpa, Arab Rd, Dawaki..."
          aria-label="Search delivery street or estate"
          className="w-full min-h-[44px] pl-10 pr-4 rounded-xl text-sm bg-white dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
        />
      </div>

      {open && matches.length > 0 && (
        <ul className="absolute z-30 left-0 right-0 mt-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/15 shadow-xl overflow-hidden max-h-52 overflow-y-auto">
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
                className="w-full min-h-[42px] px-3.5 py-2 text-left text-xs text-zinc-800 dark:text-zinc-200 hover:bg-amber-500/10 border-b last:border-b-0 border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center gap-2"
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

export function LocationCheckModal({
  open,
  onClose,
  onConfirmed,
  onOpenFullMap,
}: LocationCheckModalProps) {
  const {
    settings,
    deliveryPin,
    locationConfirmed,
    setDeliveryPinCoords,
    confirmDeliveryLocation,
    pushToast,
  } = useStore();
  const {hasMapsKey} = useMapsAvailability();
  const [locating, setLocating] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<{
    tone: 'error' | 'success';
    text: string;
  } | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setLocating(false);
      setGpsNotice(null);
    }
  }, [open]);

  const handleUseGps = useCallback(async () => {
    vibrateTap();
    setLocating(true);
    setGpsNotice(null);
    const result = await requestBrowserLocation();
    if (!isMountedRef.current) return;
    setLocating(false);

    if (!result.ok) {
      vibrateWarning();
      setGpsNotice({tone: 'error', text: result.message});
      pushToast(result.message, 'error');
      return;
    }

    const pin = setDeliveryPinCoords(result.lat, result.lng, result.label);
    const accText =
      result.accuracyMeters > 0 ? ` · ~${result.accuracyMeters} m accuracy` : '';
    if (pin.withinRadius) {
      setGpsNotice({
        tone: 'success',
        text: `GPS locked: Zone ${pin.zone?.zone ?? 1} (${pin.distanceKm} km${accText})`,
      });
      pushToast(
        `Confirmed! You are in Zone ${pin.zone?.zone ?? 1} (${pin.distanceKm} km)`,
        'success'
      );
    } else {
      vibrateWarning();
      setGpsNotice({
        tone: 'error',
        text: `GPS detected ${pin.distanceKm} km from kitchen (outside ${settings.max_radius_km} km delivery range).`,
      });
      pushToast(
        `Outside our ${settings.max_radius_km} km delivery zone (${pin.distanceKm} km).`,
        'error'
      );
    }
  }, [setDeliveryPinCoords, pushToast, settings.max_radius_km]);

  const handleSelectQuickArea = (area: (typeof ABUJA_QUICK_AREAS)[number]) => {
    vibrateTap();
    setGpsNotice(null);
    setDeliveryPinCoords(area.lat, area.lng, `${area.label}, Abuja`);
  };

  const handleProceed = () => {
    if (!deliveryPin.withinRadius) {
      vibrateWarning();
      pushToast(
        `Sorry, ${deliveryPin.distanceKm} km is outside our ${settings.max_radius_km} km delivery zone.`,
        'error'
      );
      return;
    }
    vibrateTap();
    confirmDeliveryLocation();
    onConfirmed();
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-gate-title"
        >
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{opacity: 0, y: 18, scale: 0.97}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: 12, scale: 0.97}}
            transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-[#FAF9F7] dark:bg-[#131316] border border-zinc-900/10 dark:border-white/10 shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" />
                </span>
                <div>
                  <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Step 1 · Confirm Delivery Range
                  </p>
                  <h2
                    id="location-gate-title"
                    className="font-display text-lg font-bold text-zinc-950 dark:text-white"
                  >
                    Where are we delivering to?
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close location check"
                className="min-w-[36px] min-h-[36px] -mr-1 -mt-1 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Before you order, track your location or pick your area so we can confirm we deliver there and lock in your delivery fee.
            </p>

            {/* Primary 1-Tap GPS Tracker */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void handleUseGps()}
                disabled={locating}
                className="w-full min-h-[46px] px-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold text-sm hover:opacity-90 active:scale-[0.98] disabled:opacity-70 transition-all flex items-center justify-center gap-2"
              >
                <Crosshair className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
                <span>
                  {locating ? 'Tracking Your Location...' : 'Track My Live GPS Location'}
                </span>
              </button>

              {gpsNotice && (
                <div
                  role="status"
                  className={`px-3 py-2 rounded-xl text-[11px] font-medium border flex items-start gap-2 ${
                    gpsNotice.tone === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {gpsNotice.tone === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  )}
                  <span>{gpsNotice.text}</span>
                </div>
              )}
            </div>

            {/* Address Search */}
            {hasMapsKey ? (
              <PlacesGateSearch
                onSelectPlace={(lat, lng, addr) => {
                  setGpsNotice(null);
                  setDeliveryPinCoords(lat, lng, addr);
                }}
              />
            ) : (
              <LocalAbujaGateSearch
                onSelectPlace={(lat, lng, addr) => {
                  setGpsNotice(null);
                  setDeliveryPinCoords(lat, lng, addr);
                }}
              />
            )}

            {/* Quick Abuja Area Buttons */}
            <div className="space-y-2">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Or tap your Abuja area:
              </p>
              <div className="flex flex-wrap gap-2">
                {ABUJA_QUICK_AREAS.map((area) => {
                  const active =
                    locationConfirmed &&
                    deliveryPin.address
                      .toLowerCase()
                      .includes(area.label.toLowerCase());
                  return (
                    <button
                      key={area.label}
                      type="button"
                      onClick={() => handleSelectQuickArea(area)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                          : 'bg-white dark:bg-[#17171B] border-zinc-900/10 dark:border-white/10 text-zinc-700 dark:text-zinc-300 hover:border-amber-500/40'
                      }`}
                    >
                      {area.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Delivery Range Result Box */}
            <div
              className={`p-4 rounded-xl border space-y-2 ${
                !deliveryPin.withinRadius
                  ? 'bg-red-500/10 border-red-500/35'
                  : locationConfirmed
                    ? 'bg-emerald-500/10 border-emerald-500/35'
                    : 'bg-white dark:bg-[#17171B] border-zinc-900/10 dark:border-white/10'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  {deliveryPin.withinRadius ? (
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        locationConfirmed ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-zinc-950 dark:text-white truncate">
                      {deliveryPin.address}
                    </p>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5">
                      {deliveryPin.withinRadius && deliveryPin.zone
                        ? `Inside Delivery Area · Zone ${deliveryPin.zone.zone} (${deliveryPin.distanceKm} km) · ${formatNaira(deliveryPin.zone.fee)} delivery`
                        : `Outside Delivery Zone (${deliveryPin.distanceKm} km > ${settings.max_radius_km} km max)`}
                    </p>
                  </div>
                </div>
              </div>

              {!deliveryPin.withinRadius && (
                <p className="text-[11px] text-red-600 dark:text-red-300 leading-relaxed pt-1">
                  We currently deliver within {settings.max_radius_km} km of our Kubwa kitchen (Kubwa, Gwarinpa, Dakwa &amp; nearby). Pick a closer spot or message us on WhatsApp for special requests.
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2">
              {deliveryPin.withinRadius ? (
                <button
                  type="button"
                  onClick={handleProceed}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                >
                  <span>
                    {locationConfirmed
                      ? 'Continue with This Location'
                      : 'Confirm Location & Start Ordering'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <a
                  href={buildWhatsAppQuickOrderUrl(
                    settings.whatsapp,
                    settings.business_name
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => vibrateTap()}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-sm hover:bg-emerald-400 transition-colors flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Outside Zone — Ask Us on WhatsApp</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullMap();
                }}
                className="w-full min-h-[40px] px-3 rounded-xl border border-zinc-900/10 dark:border-white/10 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-amber-500/40 transition-colors"
              >
                Drop Pin Manually on Full Delivery Map
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
