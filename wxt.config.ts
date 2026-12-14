import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

const icons = {
  16: 'icon.png',
  48: 'icon.png',
  128: 'icon.png',
};

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: ({ manifestVersion }) => ({
    name: 'ArcherOps',
    version: '1.0.0',
    icons,
    [manifestVersion === 2 ? 'browser_action' : 'action']: {
      default_icon: icons,
      default_title: 'ArcherOps',
    },
    permissions: [
      'storage',
      'cookies',
      'downloads',
      ...(manifestVersion === 2 ? ['https://archershub.dlsu.edu.ph/*'] : []),
    ],
    ...(manifestVersion === 3 && { host_permissions: ['https://archershub.dlsu.edu.ph/*'] }),
  }),
  hooks: {
    'build:publicAssets': (wxt, files) => {
      files.push({ absoluteSrc: resolve(wxt.config.root, 'LICENSE'), relativeDest: 'LICENSE' });
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});
