/** Service workers need http(s); a double-clicked file:// page keeps working without one. */
export function shouldRegisterSW(protocol: string): boolean {
  return protocol === 'http:' || protocol === 'https:';
}

export function registerSW(): void {
  if (!shouldRegisterSW(location.protocol) || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline support is a bonus; the editor works without it.
    });
  });
}
