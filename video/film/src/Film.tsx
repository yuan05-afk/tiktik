// Tiktik: the QNX Global Hackathon pitch (2:45, 60 fps, narrated by ElevenLabs Brian on eleven_v4).
//   Hook      Mars Pathfinder, 1997, drawn as three lanes (illustration) -> match cut: the same lanes, now the real
//             kernel trace of the brake-by-wire demo; the brake command leaves 24.60 ms after the pedal, limit 2 ms
//   Reveal    Tiktik -> the contract -> the real report: who made you late, one drawn mark at a time
//   Proof     tiktik run through /dev/tiktik and TraceEvent() -> 19,371 = 19,371 against traceprinter -> 40,428,398
//             dropped vs 0 under a kernel-call storm -> QNX's own network stack starved 2.32 s by a prio-30 loop
//   Agent     one instruction, Tiktik's tools only -> the real tool calls -> 24.36 ms became 594 µs, 5 of 5, 36 s
//   Close     the Mars fix was priority inheritance -> a model explains, rules decide -> open source, codelab -> name
// One flat paper ground (the report's), ink type rising out of masks, lanes in the report's grammar, one vermilion
// mark at a time. Every number comes from a committed file (see NOTE.md). Voice only, no music.
import React from 'react';
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from 'remotion';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import { C, LEFT, MONO, S, SANS } from './theme';
import { keys, land, leave, progress, settle } from './lib/motion';
import { FPS, cue } from './timing';
import { Axis, Count, Lanes, Note, Rect, Ring, Rise, Say, Shot, Term, Under, camAt, io, toks, type Iv, type Lane, type Tok } from './kit';
import brake from './data/brake.json';
import hog from './data/hog.json';
import shotsJson from './data/shots.json';
import captions from './captions.json';
import session from './data/session.json';

const shots = shotsJson as unknown as Parameters<typeof Shot>[0]['shots'];
const R = shots['report-sem-lock'].boxes as Record<string, Rect>;

// ------------------------------------------------------------------------------------------------------------ cues
const T = {
  y1997: cue('1997'),
  resetting: cue('resetting'),
  again1: cue('again', 1),
  again2: cue('again', 2),
  low: cue('low'),
  held: cue('held'),
  high: cue('high'),
  waited: cue('waited', 1),
  middle: cue('middle'),
  kept: cue('kept', 1),
  cpu1: cue('CPU', 1),
  today: cue('Today'),
  demo: cue('demo'),
  command: cue('command', 1),
  two: cue('2', 1),
  leaves: cue('leaves'),
  n24: cue('24', 1),
  nothing: cue('Nothing', 2),
  thisIs: cue('This', 1),
  unit: cue('Unit'),
  you: cue('You', 2),
  contract: cue('contract'),
  reads: cue('reads'),
  late: cue('late'),
  controller: cue('controller'),
  sem1: cue('semaphore', 1),
  logger: cue('logger', 1),
  telemetry: cue('telemetry'),
  sem2: cue('semaphore', 2),
  mars2: cue('Mars', 2),
  every: cue('Every', 1),
  command2: cue('command', 2),
  deploys: cue('deploys'),
  manager: cue('manager'),
  drives: cue('drives'),
  api1: cue('API', 1),
  decodes: cue('decodes'),
  n19: cue('19'),
  different: cue('different'),
  flooded: cue('flooded'),
  plain: cue('plain'),
  n40: cue('40'),
  filtered: cue('filtered'),
  none: cue('none'),
  works: cue('works'),
  pointed: cue('Pointed'),
  network: cue('network'),
  busy: cue('busy'),
  starved: cue('starved'),
  two2: cue('2', 2),
  names: cue('names'),
  drops: cue('drops'),
  pass1: cue('pass', 1),
  then: cue('Then', 1),
  agent: cue('agent'),
  make: cue('Make'),
  shell: cue('shell'),
  only: cue('Only'),
  ran1: cue('ran', 1),
  blame: cue('blame'),
  swapped: cue('swapped'),
  inherits: cue('inherits'),
  rebuilt: cue('rebuilt'),
  redeployed: cue('redeployed'),
  ran2: cue('ran', 2),
  n24b: cue('24', 2),
  became: cue('became'),
  n594: cue('594'),
  four: cue('Four'),
  five: cue('five'),
  n36: cue('36'),
  same2: cue('same', 2),
  uploaded: cue('uploaded'),
  inheritance: cue('inheritance'),
  caught: cue('caught'),
  ground: cue('ground'),
  model: cue('model'),
  explain: cue('explain'),
  decides: cue('decides'),
  api2: cue('API', 2),
  checked: cue('checked'),
  open: cue('open'),
  codelab: cue('codelab'),
  license: cue('license'),
  deadlines: cue('Deadlines', 2),
  tested: cue('Tested'),
};

// Scene edges, inside the measured pauses.
const E = {
  mars: T.cpu1 + 0.5, // the match cut
  brakeOut: T.thisIs - 0.35,
  tiktikOut: T.you - 0.3,
  yamlOut: T.reads - 0.15,
  reportOut: T.every - 0.25,
  termOut: T.decodes - 0.25,
  matchOut: T.flooded - 0.55,
  stormOut: T.works - 0.4,
  svcOut: T.then - 0.4,
  agentOut: T.n24b - 0.3,
  payOut: T.same2 - 0.35,
  marsOut: T.model - 0.3,
  trustOut: T.open - 1.2,
  repoOut: T.deadlines - 1.1,
};

// ------------------------------------------------------------------------------------------------------- lanes
const LANE = { x: LEFT, y: 360, labelW: 560, w: 1080, rowH: 150, barH: 52 };
const BAR0 = LANE.x + LANE.labelW;

// Mars Pathfinder, drawn (not data): high waits on a lock that low holds; medium keeps low off the CPU.
const MARS: Lane[] = [
  { label: 'High priority', sub: 'waits for the lock', iv: [[0, 0.26, 'IDLE'], [0.26, 0.32, 'RUNNING'], [0.32, 1, 'SEM']] },
  { label: 'Low priority', sub: 'holds the lock', iv: [[0, 0.26, 'RUNNING'], [0.26, 1, 'READY']] },
  { label: 'Medium priority', sub: 'runs, and keeps low off the CPU', iv: [[0, 0.36, 'IDLE'], [0.36, 1, 'RUNNING']] },
];
// The same three, with the fix the engineers uploaded: the holder inherits high priority and lets go.
const MARS_FIX: Lane[] = [
  { label: 'High priority', sub: 'gets the lock in time', iv: [[0, 0.26, 'IDLE'], [0.26, 0.32, 'RUNNING'], [0.32, 0.42, 'SEM'], [0.42, 0.62, 'RUNNING'], [0.62, 1, 'IDLE']] },
  { label: 'Low priority', sub: 'inherits high priority, releases the lock', iv: [[0, 0.26, 'RUNNING'], [0.26, 0.32, 'READY'], [0.32, 0.42, 'RUNNING'], [0.42, 0.62, 'READY'], [0.62, 0.72, 'RUNNING'], [0.72, 1, 'IDLE']] },
  { label: 'Medium priority', sub: 'waits its turn', iv: [[0, 0.36, 'IDLE'], [0.36, 0.62, 'READY'], [0.62, 1, 'RUNNING']] },
];

type BL = { thread: string; prio: number; iv: Iv[] };
const BRAKE: Lane[] = (brake.lanes as unknown as BL[]).map((l) => ({
  label: l.thread,
  mono: true,
  sub: `prio ${l.prio} · ${l.thread.startsWith('brake') ? 'the brake controller' : l.thread.startsWith('diag') ? 'a logger' : 'telemetry'}`,
  iv: l.iv,
}));
// Report order: victim, holder, interference (the Mars rows use the same order).
const BRAKE_ORDERED = ['brake_ctrl/ctrl_loop', 'diag_logger/main', 'telemetry/compress'].map((n) => BRAKE.find((l) => l.label === n)!);
const BD: [number, number] = [-1.5, 26.5];
const HOG: Lane[] = (hog.lanes as unknown as BL[]).map((l) => ({
  label: l.thread,
  mono: true,
  sub: l.thread.startsWith('io-sock') ? `prio ${l.prio} · QNX's network stack` : `prio ${l.prio} · our busy loop`,
  iv: l.iv,
}));
const HD: [number, number] = [-0.3, 2.62];

const fmtMs = (v: number) => (v >= 1 ? `${v.toFixed(2)} ms` : `${Math.round(v * 1000)} µs`);

// ------------------------------------------------------------------------------------------------------- film
export const Film: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  return (
    <AbsoluteFill style={{ background: C.paper, fontFamily: SANS, color: C.ink }}>
      <Audio src={staticFile('audio/vo-master-rt.wav')} />
      {t < E.brakeOut + 0.8 && <Hook t={t} />}
      {t > E.brakeOut - 0.2 && t < E.reportOut + 0.8 && <Reveal t={t} />}
      {t > E.reportOut - 0.2 && t < E.stormOut + 0.8 && <Proof t={t} />}
      {t > E.stormOut - 0.2 && t < E.svcOut + 0.8 && <Services t={t} />}
      {t > E.svcOut - 0.2 && t < E.payOut + 0.8 && <AgentFix t={t} />}
      {t > E.payOut - 0.2 && t < E.marsOut + 0.8 && <MarsFix t={t} />}
      {t > E.marsOut - 0.2 && t < E.repoOut + 0.8 && <Trust t={t} />}
      {t > E.repoOut - 0.2 && <End t={t} />}
      <Captions t={t} />
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------------------------------------ 1. the hook
const Hook: React.FC<{ t: number }> = ({ t }) => {
  // Mars: playhead in illustration units, keyed to the narration.
  const play = keys(t, [[T.low - 0.1, 0], [T.held + 0.4, 0.26], [T.waited, 0.31], [T.middle - 0.3, 0.36], [T.cpu1 + 0.1, 1]]);
  const swap = progress(t, E.mars - 0.2, E.mars + 0.5, settle); // Mars rows fade as the real rows draw
  const realPlay = keys(t, [[E.mars, BD[0]], [T.today + 1.2, BD[1]]]);
  const xMs = (v: number) => BAR0 + ((v - BD[0]) / (BD[1] - BD[0])) * LANE.w;
  const lockOn = progress(t, T.held, T.held + 0.3, land) * (1 - swap);
  const bar = progress(t, T.leaves, T.n24 + 0.5, settle);
  const out = E.brakeOut;
  const all = 1 - progress(t, out, out + 0.4, leave);
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: all }}>
      {/* Mars header */}
      <Say t={t} words={toks('Mars Pathfinder, 1997', T.y1997 - 0.1)} x={LEFT} y={110} size={S.title} out={E.mars - 0.4} />
      <Note t={t} at={T.y1997 + 0.9} out={E.mars - 0.4} y={200}>Illustration of what happened on Mars</Note>
      {/* the resets */}
      <Rise t={t} at={T.y1997 + 1.5} out={T.low - 0.4} style={{ left: LEFT, top: 470 }}>
        <div style={{ fontFamily: SANS, fontSize: S.label, fontWeight: 600, color: C.ink, marginBottom: 26 }}>System resets</div>
        <div style={{ display: 'flex', gap: 22 }}>
          {[T.resetting + 0.25, T.again1 + 0.1, T.again2 + 0.1].map((at, i) => {
            const p = progress(t, at, at + 0.35, land);
            return (
              <div key={i} style={{ width: 120, height: 120, boxSizing: 'border-box', border: `3px solid ${C.ruleStrong}`, position: 'relative' }}>
                <div style={{ position: 'absolute', inset: -3, background: C.accent, transform: `scaleY(${p.toFixed(3)})`, transformOrigin: 'bottom' }} />
              </div>
            );
          })}
        </div>
      </Rise>
      <Rise t={t} at={T.again2 + 1.0} out={T.low - 0.4} style={{ left: LEFT, top: 700, fontFamily: SANS, fontSize: S.label, color: C.ink2 }}>
        Nothing was broken.
      </Rise>
      {t < E.mars + 0.6 && (
        <Lanes t={t} id="mars" lanes={MARS} {...LANE} domain={[0, 1]} reveal={play} rowAt={[T.high - 0.15, T.low - 0.15, T.middle - 0.5]} subAt={[T.waited, T.held, T.kept]} opacity={1 - swap} />
      )}
      {lockOn > 0 && (
        <svg style={{ position: 'absolute', left: BAR0 + 0.13 * LANE.w - 15, top: LANE.y + LANE.rowH + 8, opacity: lockOn }} width={30} height={36}>
          <path d="M8,15 v-5 a7,7 0 0 1 14,0 v5" fill="none" stroke={C.paper} strokeWidth={3.4} />
          <rect x={4} y={15} width={22} height={17} rx={2} fill={C.paper} />
        </svg>
      )}
      {/* the same lanes, now the real kernel trace */}
      {t > E.mars - 0.3 && (
        <Lanes t={t} id="brake" lanes={BRAKE_ORDERED} {...LANE} domain={BD} reveal={realPlay} rowAt={[E.mars - 0.1, E.mars + 0.05, E.mars + 0.2]} opacity={swap} />
      )}
      <Say t={t} words={toks('Brake-by-wire on QNX 8.0', T.today)} x={LEFT} y={110} size={S.title} />
      <Note t={t} at={T.today + 2.3} y={200}>Real kernel trace from the QNX 8.0 target, 6 Dec 2026</Note>
      <Axis t={t} at={T.demo + 0.2} x={BAR0} y={LANE.y + 3 * LANE.rowH - 70} w={LANE.w} domain={BD} ticks={[0, 5, 10, 15, 20, 25]} unit="ms" />
      {/* pedal sample, the 2 ms deadline, the brake command */}
      <Marker t={t} at={T.command} x={xMs(0)} label="pedal_sample" />
      <Marker t={t} at={T.two} x={xMs(brake.limit_ms)} label="2 ms deadline" accent top />
      <Marker t={t} at={T.n24 - 0.1} x={xMs(brake.measured_ms)} label="brake_cmd_out" right />
      {bar > 0 && <div style={{ position: 'absolute', left: xMs(0), top: LANE.y - 46, width: (xMs(brake.measured_ms) - xMs(0)) * bar, height: 14, background: C.accent }} />}
      <Count t={t} at={T.n24 - 0.35} dur={0.7} to={brake.measured_ms} x={1760} y={96} align="right" color={C.accent} fmt={fmtMs} />
      <Note t={t} at={T.nothing} align="right" x={160} y={226}>brake-latency, worst of 897 · limit 2 ms</Note>
      <Note t={t} at={T.nothing + 0.6}>QEMU target: durations are indicative</Note>
    </div>
  );
};

/** A vertical marker across the lanes with its label under the axis (or above the lanes). */
const Marker: React.FC<{ t: number; at: number; x: number; label: string; accent?: boolean; top?: boolean; right?: boolean }> = ({ t, at, x, label, accent, top, right }) => {
  const p = progress(t, at, at + 0.45, settle);
  if (p <= 0) return null;
  const y0 = LANE.y - 20;
  const y1 = LANE.y + 3 * LANE.rowH - 74;
  const color = accent ? C.accent : C.ink2;
  return (
    <>
      <div style={{ position: 'absolute', left: x - 1.5, top: y0, width: 3, height: (y1 - y0) * p, background: color, opacity: accent ? 1 : 0.75 }} />
      <div style={{ position: 'absolute', left: right ? x - 400 : x - (top ? 0 : 0), width: 400, textAlign: right ? 'right' : 'left', top: top ? y0 - 92 : y1 + 70, fontFamily: MONO, fontSize: S.note, color, opacity: Math.min(1, p * 1.5), paddingLeft: right ? 0 : 0 }}>
        {label}
      </div>
    </>
  );
};

// ------------------------------------------------------------------------------------- 2. Tiktik and the report
const REPORT_FRAME: Rect = { x: 340, y: 50, w: 1240, h: 860 }; // aspect kept under the sheet's, so the camera never leaves it
const pad = (r: Rect, px: number, py = px): Rect => ({ x: r.x - px, y: r.y - py, w: r.w + 2 * px, h: r.h + 2 * py });

const Reveal: React.FC<{ t: number }> = ({ t }) => {
  const reportIn = io(t, E.yamlOut, E.reportOut, 0.6);
  const cam = camAt(t, [
    [E.yamlOut, pad({ x: R.finding.x, y: R.finding.y - 40, w: R.finding.w, h: R.finding.h + 40 }, 40)],
    [T.late + 0.1, pad({ x: R.finding.x, y: R.finding.y - 40, w: R.finding.w, h: R.finding.h + 40 }, 40)],
    [T.controller - 0.2, pad(R.chain, 40, 120)],
    [T.telemetry + 1.6, pad(R.chain, 40, 120)],
    [T.sem2 - 0.2, pad({ x: R.explain.x, y: R.title.y - 10, w: R.chain.w, h: R.chain.y + R.chain.h - R.title.y + 10 }, 40)],
    [T.mars2 - 0.3, pad({ x: R.finding.x, y: R.finding.y - 40, w: R.finding.w, h: R.finding.h + 40 }, 40)],
  ]);
  const linkGap: Rect = { x: R.victim.x + R.victim.w + 4, y: R.chain.y + 6, w: R.holder.x - (R.victim.x + R.victim.w) - 8, h: R.chain.h - 12 };
  return (
    <>
      <Say t={t} words={[{ w: 'Tiktik', at: T.thisIs + 0.45 }]} x={LEFT} y={250} size={S.display} out={E.tiktikOut} />
      <Say t={t} words={toks('Unit tests for deadlines on QNX.', T.unit, 0.12)} x={LEFT + 8} y={540} size={S.title} weight={500} out={E.tiktikOut} />
      {/* the contract, as written in tiktik.yaml */}
      <Rise t={t} at={T.you + 0.1} out={E.yamlOut} style={{ left: LEFT, top: 250 }}>
        <div style={{ fontFamily: SANS, fontSize: S.label, fontWeight: 600, color: C.ink2, marginBottom: 22 }}>tiktik.yaml</div>
        <div style={{ background: C.sheet, border: `1px solid ${C.rule}`, borderRadius: 6, padding: '34px 44px', fontFamily: MONO, fontSize: 44, lineHeight: 1.5, color: C.ink, whiteSpace: 'pre', width: 1480 }}>
          {'- id: brake-latency\n  type: latency\n  from: {mark: pedal_sample}\n  to: {mark: brake_cmd_out}\n  max: '}
          <span style={{ color: C.accent, fontWeight: 500 }}>2ms</span>
        </div>
      </Rise>
      {reportIn.shown && (
        <div style={{ position: 'absolute', inset: 0, opacity: Math.min(1, reportIn.p * 1.4) * (1 - reportIn.q), transform: `scale(${(0.985 + 0.015 * reportIn.p).toFixed(4)})` }}>
          <Shot shots={shots} name="report-sem-lock" cam={cam} frame={REPORT_FRAME}>
            <Ring t={t} at={T.controller - 0.05} out={T.sem1 - 0.15} {...R.victim} width={4} pad={14} />
            <Ring t={t} at={T.sem1} out={T.logger - 0.15} {...linkGap} width={4} pad={10} />
            <Ring t={t} at={T.logger} out={T.telemetry - 0.15} {...R.holder} width={4} pad={14} />
            <Ring t={t} at={T.telemetry} out={T.sem2 - 0.4} {...R.interferer} width={4} pad={14} />
            <Under t={t} at={T.sem2 + 0.2} out={T.mars2 - 0.5} x={R.explain.x + 44} y={R.explain.y + R.explain.h + 3} w={R.explain.w - 110} width={3.5} />
          </Shot>
        </div>
      )}
      <Note t={t} at={E.yamlOut + 0.8} out={E.reportOut} y={928} x={340}>The Tiktik report for this run, as it renders</Note>
    </>
  );
};

// -------------------------------------------------------------------------------------------- 3. the proof
const Proof: React.FC<{ t: number }> = ({ t }) => {
  return (
    <>
      <Rec t={t} at={E.reportOut + 0.4} out={E.termOut} />
      <Note t={t} at={E.reportOut + 0.9} out={E.termOut} y={904}>Terminal recording of a real run on the QNX 8.0 target, 7 Dec 2026 · played ×2 · numbers vary run to run</Note>

      {/* agent output vs QNX traceprinter, same capture */}
      <Say t={t} words={toks('The same trace, decoded twice', T.decodes - 0.1)} x={LEFT} y={130} size={S.title} out={E.matchOut} />
      <Rule t={t} at={T.decodes + 0.6} out={E.matchOut} y={300} />
      <Col t={t} at={T.decodes + 0.7} out={E.matchOut} x={LEFT} label="QNX traceprinter" />
      <Col t={t} at={T.decodes + 0.9} out={E.matchOut} x={1000} label="Tiktik's agent" />
      <Count t={t} at={T.n19 - 0.3} dur={1.3} to={19371} x={LEFT} y={420} out={E.matchOut} />
      <Count t={t} at={T.n19 - 0.3} dur={1.3} to={19371} x={1000} y={420} out={E.matchOut} />
      <Rise t={t} at={T.different - 0.4} out={E.matchOut} style={{ left: LEFT, top: 640, fontFamily: SANS, fontSize: S.title, fontWeight: 600, color: C.pass }}>
        0 events different, 0 ns time error
      </Rise>
      <Note t={t} at={T.n19 + 0.4} out={E.matchOut}>Capture filtered with TraceEvent() · video/runs/check-traceevent-result.txt</Note>

      {/* the kernel-call storm */}
      <Say t={t} words={toks('A target flooded with kernel calls, 3 s capture', T.flooded - 0.3)} x={LEFT} y={130} size={S.title} out={E.stormOut} />
      <Rule t={t} at={T.flooded + 0.3} out={E.stormOut} y={300} />
      <Row t={t} at={T.plain - 0.2} out={E.stormOut} y={340} label="Plain tracelogger" sub="every event class on" />
      <Count t={t} at={T.n40 - 0.2} dur={1.1} to={40428398} x={1760} y={350} out={E.stormOut} align="right" color={C.accent} />
      <Rise t={t} at={T.n40 + 1.0} out={E.stormOut} style={{ right: 160, top: 490, fontFamily: SANS, fontSize: S.note, color: C.warn, fontWeight: 600 }}>events dropped · result INCONCLUSIVE</Rise>
      <Rule t={t} at={T.filtered - 0.4} out={E.stormOut} y={580} />
      <Row t={t} at={T.filtered - 0.3} out={E.stormOut} y={620} label="Tiktik" sub="kernel filtered with TraceEvent()" />
      <Count t={t} at={T.none - 0.45} dur={0.3} from={0} to={0} x={1760} y={630} out={E.stormOut} align="right" color={C.pass} />
      <Rise t={t} at={T.none + 0.2} out={E.stormOut} style={{ right: 160, top: 770, fontFamily: SANS, fontSize: S.note, color: C.pass, fontWeight: 600 }}>events dropped</Rise>
      <Note t={t} at={T.filtered} out={E.stormOut}>Same storm, same target · docs/m0-findings.md §6</Note>
    </>
  );
};

// The device shot: a real terminal session against the target, recorded byte for byte with `script --log-timing`
// (m0work/rec/demo.sh, copied to video/runs/rec-session.*) and played back at twice its speed with a running clock.
type Seg = [string, string];
const REC = session as unknown as { duration: number; frames: Array<[number, Seg[][]]> };
const SPEED = 2;
const ROWS = 19;
const sgrColor = (sgr: string) =>
  sgr === '31' ? '#E8774E' : sgr === '32' ? '#86C29A' : sgr === '2' || sgr === '38;5;245' ? C.termDim : C.termInk;
const Rec: React.FC<{ t: number; at: number; out: number }> = ({ t, at, out }) => {
  const a = io(t, at - 0.3, out, 0.4);
  if (!a.shown) return null;
  const local = Math.max(0, Math.min(REC.duration, (t - at) * SPEED));
  let k = -1;
  for (let i = 0; i < REC.frames.length; i++) if (REC.frames[i][0] <= local) k = i;
  const lines = k < 0 ? [] : REC.frames[k][1];
  const shown = lines.slice(Math.max(0, lines.length - ROWS));
  const marks: Array<[string, number]> = [['QNX resource manager', T.manager - 0.2], ['via /dev/tiktik', T.api1 - 0.2], ['TraceEvent()', T.api1 + 0.4]];
  const paint = (text: string, color: string, key: string) => {
    for (const [m, when] of marks) {
      const j = text.indexOf(m);
      if (j >= 0 && t >= when) {
        return (
          <span key={key}>
            <span style={{ color }}>{text.slice(0, j)}</span>
            <span style={{ color: '#F08A5D', fontWeight: 500 }}>{m}</span>
            <span style={{ color }}>{text.slice(j + m.length)}</span>
          </span>
        );
      }
    }
    return <span key={key} style={{ color }}>{text}</span>;
  };
  const sec = Math.floor(local);
  return (
    <div style={{ position: 'absolute', left: LEFT, top: 96, width: 1600, height: 790, background: C.term, borderRadius: 10, overflow: 'hidden', opacity: Math.min(1, a.p * 1.5) * (1 - a.q), transform: `translateY(${((1 - a.p) * 24 - a.q * 16).toFixed(2)}px)` }}>
      <div style={{ height: 58, borderBottom: '1px solid #34322D', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 28px', fontFamily: SANS, fontSize: S.note, color: C.termDim }}>
        <span>Host terminal · QNX 8.0 target over ssh</span>
        <span style={{ fontFamily: MONO, color: C.termInk, fontVariantNumeric: 'tabular-nums' }}>{`0:${String(sec).padStart(2, '0')}  ×${SPEED}`}</span>
      </div>
      <div style={{ padding: '20px 30px', fontFamily: MONO, fontSize: 24, lineHeight: 1.45, whiteSpace: 'pre' }}>
        {shown.map((segs, i) => (
          <div key={i} style={{ height: 34.8 }}>
            {segs.map(([text, sgr], j) => paint(text, sgrColor(sgr), `${i}-${j}`))}
            {i === shown.length - 1 && local < REC.duration && Math.floor((t - at) * 2.2) % 2 === 0 && <span style={{ background: C.termInk, color: C.term }}> </span>}
          </div>
        ))}
      </div>
    </div>
  );
};

const Rule: React.FC<{ t: number; at: number; out: number; y: number; x?: number; w?: number }> = ({ t, at, out, y, x = LEFT, w = 1600 }) => {
  const p = progress(t, at, at + 0.6, settle);
  const q = progress(t, out, out + 0.3, leave);
  if (p <= 0 || q >= 1) return null;
  return <div style={{ position: 'absolute', left: x, top: y, width: w * p, height: 2, background: C.ink, opacity: 1 - q }} />;
};
const Col: React.FC<{ t: number; at: number; out: number; x: number; label: string }> = ({ t, at, out, x, label }) => (
  <Rise t={t} at={at} out={out} style={{ left: x, top: 340, fontFamily: SANS, fontSize: S.label, fontWeight: 600, color: C.ink2 }}>{label}</Rise>
);
const Row: React.FC<{ t: number; at: number; out: number; y: number; label: string; sub: string }> = ({ t, at, out, y, label, sub }) => (
  <Rise t={t} at={at} out={out} style={{ left: LEFT, top: y }}>
    <div style={{ fontFamily: SANS, fontSize: S.title, fontWeight: 600, color: C.ink }}>{label}</div>
    <div style={{ fontFamily: SANS, fontSize: S.note, color: C.dim, marginTop: 8 }}>{sub}</div>
  </Rise>
);

// ----------------------------------------------------------------------------------- 4. QNX's own network stack
const Services: React.FC<{ t: number }> = ({ t }) => {
  const lanesAt = T.busy - 0.4;
  const play = keys(t, [[lanesAt + 0.2, HD[0]], [T.starved + 0.2, HD[1]]]);
  const L2 = { ...LANE, y: 420 };
  const xs = (v: number) => BAR0 + ((v - HD[0]) / (HD[1] - HD[0])) * LANE.w;
  const span = progress(t, T.starved, T.two2 + 0.4, settle);
  const out = T.drops - 0.35;
  const shown = t > lanesAt - 0.3 && t < out + 0.5;
  const lanesOp = Math.min(1, progress(t, lanesAt - 0.2, lanesAt + 0.3)) * (1 - progress(t, out, out + 0.3, leave));
  const ioSock = (hog.lanes as unknown as BL[])[0];
  const readyEnd = hog.measured_s;
  return (
    <>
      <Say t={t} words={toks('QNX’s own network stack', T.network - 0.55, 0.12)} x={LEFT} y={110} size={S.title} out={out} />
      <Rise t={t} at={T.pointed - 0.1} out={lanesAt - 0.3} style={{ left: LEFT, top: 300 }}>
        <div style={{ fontFamily: SANS, fontSize: S.label, fontWeight: 600, color: C.ink2, marginBottom: 22 }}>examples/qnx-services/tiktik.yaml</div>
        <div style={{ background: C.sheet, border: `1px solid ${C.rule}`, borderRadius: 6, padding: '34px 44px', fontFamily: MONO, fontSize: 44, lineHeight: 1.5, color: C.ink, whiteSpace: 'pre', width: 1480 }}>
          {'- id: net-stack-cpu-wait\n  type: max_blocked\n  thread: '}
          <span style={{ color: C.accent, fontWeight: 500 }}>"io-sock/*"</span>
          {'\n  states: [READY]\n  max: 2ms'}
        </div>
      </Rise>
      {shown && <Lanes t={t} id="hog" lanes={HOG} {...L2} domain={HD} reveal={play} rowAt={[lanesAt, lanesAt + 0.15]} opacity={lanesOp} />}
      {shown && <Axis t={t} at={lanesAt + 0.2} out={out} x={BAR0} y={L2.y + 2 * L2.rowH - 70} w={LANE.w} domain={HD} ticks={[0, 0.5, 1, 1.5, 2, 2.5]} unit="s" />}
      {span > 0 && t < out + 0.4 && (
        <div style={{ position: 'absolute', left: xs(0), top: L2.y - 46, width: (xs(readyEnd) - xs(0)) * span, height: 14, background: C.accent, opacity: 1 - progress(t, out, out + 0.3, leave) }} />
      )}
      <Count t={t} at={T.two2 - 0.3} dur={0.6} to={hog.measured_s} x={1760} y={96} align="right" color={C.accent} out={out} fmt={(v) => `${v.toFixed(2)} s`} />
      <Note t={t} at={T.two2 + 0.4} out={out} align="right" x={160} y={226}>{ioSock.thread} ready, but off the CPU</Note>
      {shown && <Ring t={t} at={T.names} out={out - 0.1} x={LANE.x - 6} y={L2.y + L2.rowH - 6} w={250} h={80} width={5} pad={16} />}
      <Note t={t} at={lanesAt + 0.5} out={out}>QNX 8.0 target, 7 Dec 2026 · samples/qnx-services/hog-high.json</Note>

      {/* dropped events are never a pass */}
      <Rise t={t} at={T.drops} out={E.svcOut} style={{ left: LEFT, top: 400, width: 1600 }}>
        <div style={{ borderTop: `2px solid ${C.ink}`, borderBottom: `1px solid ${C.rule}`, padding: '34px 0', display: 'flex', gap: 48, alignItems: 'baseline' }}>
          <div style={{ fontFamily: MONO, fontSize: 40, fontWeight: 500, color: C.warn, letterSpacing: 1 }}>INCONCLUSIVE</div>
          <div style={{ fontFamily: MONO, fontSize: S.label, color: C.ink, lineHeight: 1.35 }}>40428398 trace events were dropped;<br />a pass cannot be trusted</div>
        </div>
      </Rise>
      <Under t={t} at={T.pass1 - 0.6} out={E.svcOut - 0.3} x={LEFT + 395} y={560} w={410} />
      <Note t={t} at={T.drops + 0.5} out={E.svcOut}>The plain-tracelogger storm run above · exit code 2</Note>
    </>
  );
};

// ------------------------------------------------------------------------------------------ 5. the coding agent
const CALLS: Array<{ tool: string; at: number; res: React.ReactNode }> = [
  { tool: 'tiktik_run', at: T.ran1, res: <><b style={{ color: C.accent, fontWeight: 600 }}>4 fail</b> · brake-latency 24.36 ms</> },
  { tool: 'tiktik_get_blame', at: T.blame - 0.2, res: <>unbounded priority inversion · held by <span style={{ fontFamily: MONO }}>diag_logger/main</span></> },
  { tool: 'edit common.h', at: T.swapped - 0.1, res: <><s style={{ color: C.dim }}>sem_wait(&s-&gt;sem)</s>  →  pthread_mutex_lock(&s-&gt;mtx)</> },
  { tool: 'edit diag_logger.c', at: T.inherits - 0.2, res: <>pthread_mutexattr_setprotocol(…, PTHREAD_PRIO_INHERIT)</> },
  { tool: 'tiktik_build_deploy', at: T.rebuilt, res: <>BUILD AND DEPLOY OK</> },
  { tool: 'tiktik_run', at: T.ran2, res: <span style={{ color: C.dim }}>running on the target…</span> },
];

const AgentFix: React.FC<{ t: number }> = ({ t }) => {
  const quoteOut = T.ran1 - 0.45;
  const clockOn = t > T.make - 0.3 && t < E.payOut + 0.4;
  const clock = keys(t, [[T.make, 0], [T.ran1, 3], [T.rebuilt, 22], [T.n24b, 29], [T.n36, 36]]);
  const ledgerOut = E.agentOut;
  return (
    <>
      <Rise t={t} at={T.agent - 0.4} out={quoteOut} style={{ left: LEFT, top: 190, fontFamily: SANS, fontSize: S.label, fontWeight: 600, color: C.ink2 }}>The one instruction to the coding agent</Rise>
      <Say t={t} words={toks('“Make the timing contracts pass.”', T.make - 0.05, 0.22)} x={LEFT} y={270} size={S.figure} width={1600} out={quoteOut} />
      <Rise t={t} at={T.shell - 0.2} out={quoteOut} style={{ left: LEFT, top: 640, fontFamily: SANS, fontSize: S.label, color: C.ink }}>
        No shell. Only Tiktik’s tools over MCP, and a file editor.
      </Rise>
      <Rise t={t} at={T.only + 0.2} out={quoteOut} style={{ left: LEFT, top: 710, fontFamily: MONO, fontSize: S.note, color: C.dim, lineHeight: 1.6 }}>
        tiktik_run · tiktik_list_violations · tiktik_get_blame · tiktik_get_timeline · tiktik_list_threads · tiktik_build_deploy · …
      </Rise>
      {/* the session's real tool calls */}
      {t > quoteOut && <Rule t={t} at={quoteOut + 0.1} out={ledgerOut} y={300} />}
      {CALLS.map((c, i) => (
        <Rise key={i} t={t} at={c.at} out={ledgerOut} style={{ left: LEFT, top: 330 + i * 96, width: 1600, display: 'flex', alignItems: 'baseline', borderBottom: `1px solid ${C.rule}`, paddingBottom: 22 }}>
          <div style={{ width: 520, fontFamily: MONO, fontSize: S.label, fontWeight: 500, color: C.ink }}>{c.tool}</div>
          <div style={{ fontFamily: SANS, fontSize: S.label, color: C.ink, whiteSpace: 'nowrap' }}>{c.res}</div>
        </Rise>
      ))}
      {clockOn && (
        <>
          <Rise t={t} at={T.make} out={E.payOut} style={{ right: 160, top: 96, fontFamily: MONO, fontWeight: 500, fontSize: S.figure, color: C.ink, letterSpacing: -3, fontVariantNumeric: 'tabular-nums' }}>
            {`${Math.floor(clock)} s`}
          </Rise>
          <Note t={t} at={T.make + 0.3} out={E.payOut} align="right" x={160} y={226}>agent session, 6 Dec 2026 · sped up</Note>
        </>
      )}
      {t > ledgerOut - 0.3 && <Payoff t={t} />}
    </>
  );
};

const CONTRACTS: Array<[string, string, string]> = [
  ['brake-latency', '24.36 ms worst', '594 µs worst'],
  ['sensor-period', '30.13 ms worst gap', '5.36 ms worst gap'],
  ['no-inversion', '23.66 ms worst', '0 ns worst'],
  ['ctrl-blocked', '24.01 ms worst', '238 µs worst'],
  ['telemetry-budget', '27 %', '28 %'],
];

const Payoff: React.FC<{ t: number }> = ({ t }) => {
  const W0 = LEFT;
  const PX = 1600 / 26; // px per ms
  const v = 24.36 + (0.594 - 24.36) * progress(t, T.became, T.n594 + 0.5, settle);
  const a = io(t, E.agentOut, E.payOut, 0.5);
  if (!a.shown) return null;
  const late = v > 2;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: Math.min(1, a.p * 1.4) * (1 - a.q) }}>
      <div style={{ position: 'absolute', left: W0, top: 190, fontFamily: SANS, fontSize: S.label, fontWeight: 600, color: C.ink2 }}>brake-latency, worst case</div>
      <div style={{ position: 'absolute', left: W0, top: 262, width: v * PX, height: 56, background: late ? C.accent : C.pass }} />
      <div style={{ position: 'absolute', left: W0 + 2 * PX - 1.5, top: 244, width: 3, height: 92, background: C.ink }} />
      <div style={{ position: 'absolute', left: W0 + 2 * PX + 12, top: 340, fontFamily: MONO, fontSize: S.note, color: C.ink }}>2 ms limit</div>
      <div style={{ position: 'absolute', left: Math.max(W0 + 2 * PX + 220, W0 + v * PX + 30), top: 250, fontFamily: MONO, fontWeight: 500, fontSize: 72, color: late ? C.accent : C.pass, letterSpacing: -2, transform: v * PX > 1250 ? 'translateX(-100%) translateX(-60px)' : undefined }}>
        {fmtMs(v)}
      </div>
      {/* the five contracts, before and after */}
      {CONTRACTS.map(([id, before, after], i) => {
        const appear = T.four + i * 0.12;
        const flip = progress(t, T.five + i * 0.14, T.five + i * 0.14 + 0.3, land);
        const passed = flip > 0.5 || id === 'telemetry-budget';
        return (
          <Rise key={id} t={t} at={appear} style={{ left: W0, top: 470 + i * 84, width: 1600, display: 'flex', alignItems: 'baseline', borderBottom: `1px solid ${C.rule}`, paddingBottom: 18 }}>
            <div style={{ width: 170, fontFamily: MONO, fontSize: S.label, fontWeight: 500, color: passed ? C.pass : C.accent }}>{passed ? 'PASS' : 'FAIL'}</div>
            <div style={{ width: 560, fontFamily: MONO, fontSize: S.label, color: C.ink }}>{id}</div>
            <div style={{ fontFamily: MONO, fontSize: S.label, color: C.ink }}>{flip > 0.5 ? after : before}</div>
          </Rise>
        );
      })}
      <Note t={t} at={T.five + 0.8}>docs/agent-loop.md · 13 turns · QEMU target, durations indicative</Note>
    </div>
  );
};

// -------------------------------------------------------------------------------------------- 6. back to Mars
const MarsFix: React.FC<{ t: number }> = ({ t }) => {
  const at = E.payOut + 0.1;
  const play = keys(t, [[at + 0.3, 0], [T.inheritance + 1.4, 1]]);
  const out = E.marsOut;
  const op = 1 - progress(t, out, out + 0.35, leave);
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: op }}>
      <Say t={t} words={toks('Mars Pathfinder, 1997', at)} x={LEFT} y={110} size={S.title} />
      <Note t={t} at={at + 0.3} y={200}>Illustration: the fix uploaded to the spacecraft</Note>
      <Lanes t={t} id="marsfix" lanes={MARS_FIX} {...LANE} domain={[0, 1]} reveal={play} rowAt={[at, at + 0.08, at + 0.16]} subAt={[T.inheritance, T.inheritance - 0.3, T.inheritance + 0.3]} />
      <Say t={t} words={toks('Priority inheritance.', T.inheritance - 0.15, 0.2)} x={1100} y={110} size={S.title} width={700} />
      <Say t={t} words={[{ w: 'This', at: T.caught - 0.9 }, { w: 'time,', at: T.caught - 0.65 }, { w: 'caught', at: T.caught }, { w: 'on', at: T.ground - 0.4 }, { w: 'the', at: T.ground - 0.2 }, { w: 'ground.', at: T.ground, c: C.accent }]} x={LEFT} y={860} size={S.title} />
    </div>
  );
};

// -------------------------------------------------------------------------------- 7. trust, and open source
const Trust: React.FC<{ t: number }> = ({ t }) => {
  const out = E.trustOut;
  const node = (label: string, sub?: string, accent?: boolean) => (
    <div style={{ border: `2px solid ${accent ? C.accent : C.ink}`, background: C.sheet, borderRadius: 6, padding: '18px 28px', minWidth: 260 }}>
      <div style={{ fontFamily: SANS, fontSize: S.label, fontWeight: 600, color: accent ? C.accent : C.ink }}>{label}</div>
      {sub && <div style={{ fontFamily: SANS, fontSize: S.note, color: C.dim, marginTop: 4 }}>{sub}</div>}
    </div>
  );
  const arrow = <div style={{ fontFamily: SANS, fontSize: 48, color: C.ink2, margin: '0 26px' }}>→</div>;
  const repoIn = io(t, out + 0.2, T.codelab - 0.4, 0.6);
  const labIn = io(t, T.codelab - 0.5, E.repoOut, 0.6);
  const repoCam = camAt(t, [[out + 0.6, { x: 180, y: 180, w: 1280, h: 688 }], [T.open + 0.3, { x: 180, y: 180, w: 1280, h: 688 }], [T.codelab - 0.7, { x: 1090, y: 250, w: 560, h: 301 }]]);
  const labCam = camAt(t, [[T.codelab - 0.5, { x: 440, y: 470, w: 1060, h: 570 }], [E.repoOut, { x: 440, y: 482, w: 940, h: 505 }]]);
  return (
    <>
      <Say t={t} words={toks('Rules decide. A model only explains.', T.model - 0.2, 0.1)} x={LEFT} y={110} size={S.title} out={out} />
      <Rise t={t} at={T.model} out={out} style={{ left: LEFT, top: 290, display: 'flex', alignItems: 'center' }}>
        {node('Kernel trace')}
        {arrow}
        {node('Fixed rules', 'blame.py, contracts.py')}
        {arrow}
        {node('Verdict', 'PASS · FAIL · INCONCLUSIVE')}
      </Rise>
      <Under t={t} at={T.decides - 0.2} out={out - 0.2} x={978} y={398} w={362} />
      <Rise t={t} at={T.explain} out={out} style={{ left: LEFT, top: 520, display: 'flex', alignItems: 'center' }}>
        {node('Model', 'optional, any provider')}
        {arrow}
        {node('Explanation')}
        {arrow}
        {progress(t, T.checked - 0.2, T.checked + 0.2) > 0 ? node('Checked', 'against the trace and the SDP 8.0 headers', true) : <div style={{ minWidth: 260 }} />}
      </Rise>
      <Rise t={t} at={T.api2} out={out} style={{ left: LEFT, top: 740, width: 1600, borderTop: `1px solid ${C.rule}`, paddingTop: 26, display: 'flex', gap: 40, alignItems: 'baseline' }}>
        <div style={{ fontFamily: MONO, fontSize: S.label, fontWeight: 500, color: C.accent, textDecoration: 'line-through' }}>MutexCreate()</div>
        <div style={{ fontFamily: SANS, fontSize: S.label, color: C.ink }}>a real model answer, rejected: QNX 8.0 has no such call</div>
      </Rise>
      {repoIn.shown && (
        <div style={{ position: 'absolute', inset: 0, opacity: Math.min(1, repoIn.p * 1.4) * (1 - repoIn.q) }}>
          <Shot shots={shots} name="github-repo" cam={repoCam} frame={{ x: LEFT, y: 84, w: 1600, h: 830 }} />
        </div>
      )}
      {labIn.shown && (
        <div style={{ position: 'absolute', inset: 0, opacity: Math.min(1, labIn.p * 1.4) * (1 - labIn.q) }}>
          <Shot shots={shots} name="codelab" cam={labCam} frame={{ x: LEFT, y: 84, w: 1600, h: 830 }} />
        </div>
      )}
      <Note t={t} at={out + 0.4} out={E.repoOut} y={934}>Apache-2.0 · the codelab runs on the free QNX licence</Note>
    </>
  );
};

// ------------------------------------------------------------------------------------------------- 8. the end
const End: React.FC<{ t: number }> = ({ t }) => {
  const at = E.repoOut + 0.15;
  const words: Tok[] = [{ w: 'Deadlines,', at: T.deadlines - 0.05 }, { w: 'tested.', at: T.tested - 0.05, c: C.accent }];
  return (
    <>
      <Say t={t} words={[{ w: 'Tiktik', at }]} x={LEFT} y={250} size={S.display} />
      <Say t={t} words={words} x={LEFT + 8} y={520} size={S.title} weight={500} />
      <Rise t={t} at={T.tested + 0.6} style={{ left: LEFT + 8, top: 700, fontFamily: MONO, fontSize: S.label, color: C.ink }}>github.com/yuan05-afk/tiktik</Rise>
      <Rise t={t} at={T.tested + 0.9} style={{ left: LEFT + 8, top: 770, fontFamily: SANS, fontSize: S.note, color: C.dim }}>Yuan Andrei C. Mariano · QNX Global Hackathon 2026 · narration: synthetic voice</Rise>
    </>
  );
};


// --------------------------------------------------------------------------------------------- captions
// Burned-in English captions (PRD 13.1): the script's words, one line, timed by the master (tools/srt.py). They sit on
// their own line under the picture; every scene keeps its content above y = 970.
const CAPS = captions as Array<[number, number, string]>;
const Captions: React.FC<{ t: number }> = ({ t }) => {
  const c = CAPS.find(([a, z]) => t >= a && t < z);
  if (!c) return null;
  const op = Math.min(1, (t - c[0]) / 0.08, (c[1] - t) / 0.08);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 986, textAlign: 'center', fontFamily: SANS, fontSize: S.label, fontWeight: 500, color: C.ink, opacity: op, whiteSpace: 'nowrap' }}>
      {c[2]}
    </div>
  );
};
