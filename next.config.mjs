import { validateEnv } from './src/lib/env-schema.mjs';
// Configuration is loaded before the application is compiled.
validateEnv(process.env);
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  // pdf-parse (used by the PDF import route) must load at runtime rather than be
  // bundled, so keep it external on the server.
  serverExternalPackages: ['pdf-parse'],
};