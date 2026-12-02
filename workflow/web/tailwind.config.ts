import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Config } from 'tailwindcss';

const here = path.dirname(fileURLToPath(import.meta.url));

export default {
  content: [path.join(here, 'index.html'), path.join(here, 'src/**/*.{ts,tsx}')],
  theme: {
    extend: {
      fontFamily: {
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        sans: ['-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        paper: { DEFAULT: '#f7f4ee', raised: '#fdfbf7', sunk: '#efebe3', selected: '#ebe5da' },
        line: { DEFAULT: '#e3ddd2', strong: '#d3ccbf' },
        ink: { DEFAULT: '#2b2925', soft: '#5f5a52', faint: '#706a60' },
        // Live-status accent and review-loop chip, both 4.5:1+ on the paper backgrounds.
        ember: '#a8552c',
        loop: { DEFAULT: '#7a5c1d', soft: '#fbf6ea' },
        accent: { DEFAULT: '#3d6fa8', soft: '#e8f0fa' },
      },
    },
  },
} satisfies Config;
