import { useEffect } from 'react';
import { startAutoBackup } from './backup';
import { requestPersistence } from './db';
import { ToastProvider, useHashRoute } from './components/ui';
import { TripsScreen } from './screens/TripsScreen';
import { TripScreen } from './screens/TripScreen';
import { ItemFormScreen } from './screens/ItemForm';
import { SummaryScreen } from './screens/SummaryScreen';
import { SettingsScreen } from './screens/SettingsScreen';

function Router() {
  const parts = useHashRoute();
  // #/trip/:id  #/trip/:id/item/new  #/trip/:id/item/:itemId  #/trip/:id/summary  #/settings
  if (parts[0] === 'settings') return <SettingsScreen />;
  if (parts[0] === 'trip' && parts[1]) {
    const tripId = Number(parts[1]);
    if (parts[2] === 'summary') return <SummaryScreen key={tripId} tripId={tripId} />;
    if (parts[2] === 'item') {
      const itemId = parts[3] && parts[3] !== 'new' ? Number(parts[3]) : null;
      return <ItemFormScreen key={parts[3] ?? 'new'} tripId={tripId} itemId={itemId} />;
    }
    return <TripScreen key={tripId} tripId={tripId} />;
  }
  return <TripsScreen />;
}

export default function App() {
  useEffect(() => {
    requestPersistence();
    return startAutoBackup();
  }, []);
  return (
    <ToastProvider>
      <Router />
    </ToastProvider>
  );
}
