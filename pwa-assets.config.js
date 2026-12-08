import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

/** Fill colour behind the icon when it is padded (maskable and Apple icons): the icon's own blue. */
const ICON_BACKGROUND = '#1d4ed8';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: ICON_BACKGROUND } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: ICON_BACKGROUND } },
  },
  images: ['public/favicon.svg'],
});
