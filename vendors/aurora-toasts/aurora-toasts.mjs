// ES module entry: run the browser/CommonJS script for its global, then export the same API.
import './aurora-toasts.js';

const api = (typeof globalThis !== 'undefined' && globalThis.AuroraToasts)
  || (typeof window !== 'undefined' && window.AuroraToasts);
export const AuroraToasts = api;
export default api;
