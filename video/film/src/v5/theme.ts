// v5 look, "Keynote": pure black, white type and white for Tiktik and for anything on time, red only for a missed
// deadline, orange only for INCONCLUSIVE. Archivo at normal width for display, JetBrains Mono for code.
import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/jetbrains-mono';

export const K = {
  bg: '#000000',
  bg2: '#0B0B0C',
  panel: '#1C1C1E',
  road: '#161618',
  line: '#2C2C2E',
  line2: '#3A3A3C',
  ink: '#F5F5F7',
  ink2: '#C7C7CC',
  dim: '#8E8E93',
  tick: '#FFFFFF',
  tickDim: '#636366',
  late: '#FF453A',
  lateDim: '#5C1F1A',
  warn: '#FF9F0A',
  running: '#E5E5EA',
  idle: '#2C2C2E',
};

export const DISPLAY: React.CSSProperties = { fontFamily: '"Archivo Variable"', fontWeight: 700, fontStretch: '100%', letterSpacing: '-0.045em' };
export const SANS = '"Archivo Variable", system-ui, sans-serif';
export const MONO = '"JetBrains Mono Variable", ui-monospace, monospace';

// Type sizes for the whole film at 1080p.
export const Z = { hero: 240, display: 150, figure: 112, title: 64, label: 36, note: 28 };
export const LEFT = 140;
