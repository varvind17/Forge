import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// Each build gets an id (its build time). It's compiled into the app and written to version.json,
// which the running app checks to know when a newer version has been published.
const BUILD = new Date().toISOString();
const versionFile = (): Plugin => ({ name: 'forge-version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v: BUILD }) }); } });
export default defineConfig({ plugins: [react(), versionFile()], base: './', define: { __BUILD__: JSON.stringify(BUILD) }, build: { target: 'es2020', chunkSizeWarningLimit: 2000 } });
