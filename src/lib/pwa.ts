import { toast } from '../store/uiStore';
import { saveNow } from '../store/gameStore';

/** Register the service worker and offer a reload when a new version is waiting. */
export const registerServiceWorker = (): void => {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  let reloading = false;
  const hadController = navigator.serviceWorker.controller !== null;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // The first install also claims the page. Only an update should reload it.
    if (reloading || !hadController) return;
    reloading = true;
    window.location.reload();
  });

  const offer = (worker: ServiceWorker): void =>
    toast('A new version of FoundryOS is ready.', 'info', {
      label: 'Update',
      run: () => {
        saveNow();
        worker.postMessage('SKIP_WAITING');
      },
    }, true);

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
          });
        });
        // Home-screen apps stay open for days, so look for updates when they return.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') registration.update().catch(() => undefined);
        });
      })
      .catch((error: unknown) => console.warn('Offline mode is unavailable.', error));
  });
};
