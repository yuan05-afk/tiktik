// v2 look, "Telemetry": a graphite instrument panel. White type, signal lime for Tiktik and for anything on time,
// red only for a missed deadline, amber only for INCONCLUSIVE. Archivo Wide for display, JetBrains Mono for code.
import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/jetbrains-mono';

export const K = {
  bg: '#0E1012',
  bg2: '#15181C',
  panel: '#1A1E23',
  road: '#1C2025',
  line: '#2B3036',
  line2: '#3A4048',
  ink: '#F2F3EF',
  ink2: '#C8CDD2',
  dim: '#8B9299',
  tick: '#C8F53A',
  tickDim: '#5E7319',
  late: '#FF4B3A',
  lateDim: '#6E231C',
  warn: '#F2B33D',
  running: '#E9ECE6',
  idle: '#2A2F35',
};

export const DISPLAY: React.CSSProperties = { fontFamily: '"Archivo Variable"', fontWeight: 850, fontStretch: '125%', letterSpacing: '-0.035em' };
export const SANS = '"Archivo Variable", system-ui, sans-serif';
export const MONO = '"JetBrains Mono Variable", ui-monospace, monospace';

// Type sizes for the whole film at 1080p.
export const Z = { hero: 240, display: 150, figure: 112, title: 64, label: 36, note: 28 };
export const LEFT = 140;
