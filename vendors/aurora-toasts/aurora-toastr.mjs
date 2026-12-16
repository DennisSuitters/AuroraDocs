// ES module entry: run the browser/CommonJS scripts for their globals, then export the same API.
import './aurora-toasts.mjs';
import './aurora-toastr.js';

const facade = (typeof globalThis !== 'undefined' && globalThis.toastr)
  || (typeof window !== 'undefined' && window.toastr);
export const toastr = facade;
export default facade;
