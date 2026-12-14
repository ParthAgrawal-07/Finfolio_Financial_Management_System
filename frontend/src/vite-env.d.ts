/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API gateway. Defaults to /api/v1, which Vite proxies in development. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
