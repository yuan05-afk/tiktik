// The film wears Tiktik's own report (host/tiktik/templates/report.html): warm datasheet paper, near-black ink, one
// vermilion accent that means "late / blocked", and the report's pass green. Lane states use the report's grammar:
// running = dark ink, ready = hatched, blocked = vermilion, idle wait = pale sand.
export const C = {
  paper: '#F3EEE4',
  paper2: '#E9E2D4',
  sheet: '#F8F4EC',
  rule: '#D6CCBA',
  ruleStrong: '#B9AD97',
  ink: '#23211D',
  ink2: '#4A463E',
  dim: '#6E675B', // 28 px notes on paper: 4.9:1
  accent: '#C4461C',
  pass: '#2E6A4C',
  warn: '#9A6511',
  term: '#1C1B18',
  termInk: '#E9E2D4',
  termDim: '#9C9483',
  running: '#3B3833',
  idle: '#E3DBCC',
  readyBg: '#EFE8DB',
  readyStripe: '#6B655A',
};

export const SANS = '"IBM Plex Sans", system-ui, sans-serif';
export const MONO = '"IBM Plex Mono", ui-monospace, monospace';

// Five sizes for the whole film (1080p): display, figure, title, label, note. Code uses the label size.
export const S = { display: 220, figure: 120, title: 68, label: 34, note: 28 };

// One shared left edge for titles and ledgers.
export const LEFT = 160;
