const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();

// Default to '' (same-origin /api/*) so production bundles never embed localhost URLs
// and local dev/preview proxy seamlessly through Vite. Set VITE_API_BASE_URL at build
// time when hosting frontend and backend on separate origins.
export const API_BASE_URL = configuredBaseUrl
  ? configuredBaseUrl.replace(/\/+$/, '')
  : '';
