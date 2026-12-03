/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly METRON_API_TOKEN: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
