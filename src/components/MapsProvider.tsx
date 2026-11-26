import React, {createContext, useContext} from 'react';
import {APIProvider} from '@vis.gl/react-google-maps';
import {useStore} from '../context/StoreContext';

interface MapsAvailabilityContextValue {
  hasMapsKey: boolean;
}

const MapsAvailabilityContext = createContext<MapsAvailabilityContextValue>({
  hasMapsKey: false,
});

export function useMapsAvailability() {
  return useContext(MapsAvailabilityContext);
}

export function MapsProvider({children}: {children: React.ReactNode}) {
  const {settings} = useStore();
  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim();
  const adminKey = (settings.google_maps_api_key ?? '').trim();
  const apiKey = envKey || adminKey;

  if (!apiKey) {
    return (
      <MapsAvailabilityContext.Provider value={{hasMapsKey: false}}>
        {children}
      </MapsAvailabilityContext.Provider>
    );
  }

  return (
    <MapsAvailabilityContext.Provider value={{hasMapsKey: true}}>
      <APIProvider
        key={apiKey}
        apiKey={apiKey}
        language="en"
        region="NG"
        libraries={['places', 'marker', 'routes']}
      >
        {children}
      </APIProvider>
    </MapsAvailabilityContext.Provider>
  );
}
