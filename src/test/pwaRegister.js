/**
 * Stand-in for `virtual:pwa-register/react` in tests (`test.alias` in vite.config.js): the plugin's
 * virtual module has no file, and Vitest cannot load such an id on Windows. No update is waiting.
 * @returns {{ needRefresh: [boolean, () => void], updateServiceWorker: () => void }}
 */
export function useRegisterSW() {
  return { needRefresh: [false, () => {}], updateServiceWorker: () => {} };
}
