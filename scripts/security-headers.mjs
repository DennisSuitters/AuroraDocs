// Security headers shared by the dev server and the CMS example. scripts/serve.php repeats the
// same values for PHP; test/demo-flags.mjs asserts that all three send identical headers.
export const SITE_CSP = "default-src 'self' data: blob: https:; script-src 'self' 'unsafe-inline' blob: https:; "
  + "style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; "
  + "media-src 'self' data: blob: https:; font-src 'self' data: https:; "
  + "connect-src 'self' data: blob: https: ws: wss:; frame-src 'self' data: blob: https:; "
  + "object-src 'none'; base-uri 'self'; form-action 'self' http: https:";
export const SECURITY_HEADERS = {
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'X-Content-Type-Options': 'nosniff'
};
/** The policy for JSON, API and other non-document responses. */
export const JSON_CSP = "default-src 'none'";
export function securityHeaders(extension) {
  return {
    ...SECURITY_HEADERS,
    'Content-Security-Policy': extension === '.svg' || extension === 'svg' ? 'sandbox' : SITE_CSP
  };
}
