// Act 5: QNX's own network stack starved (real), and the INCONCLUSIVE rule. Act 6: the coding agent (real session).
import React from 'react';
import { C } from './cues';
import { DISPLAY, K, MONO, SANS } from './theme';
import { Lanes, Words, clamp, expo, pop, progress, settle, tk } from './kit';
import { keys, leave } from '../lib/motion';
import { Label, Src, Tag } from './fx';
import { G, HOG, NET, NET_DOMAIN } from './lanes';

export const NET_A = C.pointed - 0.35;
export const NET_OUT = C.then - 0.3;

export const Net: React.FC<{ t: number }> = ({ t }) => {
  if (t < NET_A || t > NET_OUT + 0.05) return null;
  const lanesOut = C.ever - 0.45;
  const lp = progress(t, NET_A, NET_A + 0.45, expo) * (1 - progress(t, lanesOut, lanesOut + 0.3, leave));
  const y0 = 470;
  const reveal = keys(t, [[NET_A + 0.35, NET_DOMAIN[0]], [C.starved, 0.9, (x) => x], [C.seconds1 + 0.3, NET_DOMAIN[1], settle]]);
  const px = (v: number) => G.x + G.labelW + ((v - NET_DOMAIN[0]) / (NET_DOMAIN[1] - NET_DOMAIN[0])) * G.w;
  const span = Math.max(0, Math.min(reveal, HOG.measured_s));
  const sh = HOG.blame.interference[0];
  const ring = progress(t, C.names - 0.1, C.names + 0.3, expo);
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {lp > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: lp }}>
          <Label style={{ left: G.x, top: 200 }}>{'QNX 8.0 network stack · a busy loop at priority 30'}</Label>
          <Lanes t={t} id="net" lanes={NET} x={G.x} y={y0} labelW={G.labelW} w={G.w} rowH={170} barH={64} domain={NET_DOMAIN} reveal={reveal} rowAt={[NET_A + 0.2, NET_A + 0.35]} labelSize={32} />
          {[0, 0.5, 1, 1.5, 2, 2.5].map((v) => (
            <div key={v} style={{ position: 'absolute', left: px(v) - 40, top: y0 + 2 * 170 + 8, width: 80, textAlign: 'center', fontFamily: MONO, fontSize: 22, color: K.dim, opacity: progress(t, C.network2, C.network2 + 0.5) }}>{v} s</div>
          ))}
          {t > C.starved - 0.2 && (
            <div style={{ position: 'absolute', left: px(0), top: y0 + 16, width: px(span) - px(0), borderTop: `4px solid ${K.late}` }}>
              <div style={{ position: 'absolute', left: 0, top: -44, fontFamily: MONO, fontSize: 24, fontWeight: 700, color: K.late, whiteSpace: 'nowrap', opacity: progress(t, C.starved, C.starved + 0.3) }}>ready to run, but off the CPU</div>
            </div>
          )}
          {ring > 0 && (
            <div style={{ position: 'absolute', left: G.x - 18, top: y0 + 170 + 18, width: G.labelW - 20, height: 134, border: `3px solid ${K.ink}`, borderRadius: 12, opacity: ring, transform: `scale(${(1.08 - 0.08 * ring).toFixed(3)})` }} />
          )}
          {ring > 0 && (
            <div style={{ position: 'absolute', left: G.x, top: y0 + 2 * 170 + 70, opacity: ring }}>
              <Tag color={K.ink}>{`named: ${sh.thread} · priority ${sh.prio} · ran ${(sh.ran_ns / 1e9).toFixed(2)} s`}</Tag>
            </div>
          )}
          <div style={{ position: 'absolute', right: 140, top: 160, textAlign: 'right', opacity: progress(t, C.two3 - 0.3, C.two3) }}>
            <div style={{ ...DISPLAY, fontSize: 150, color: K.late, fontVariantNumeric: 'tabular-nums' }}>{`${(HOG.measured_s * progress(t, C.two3 - 0.3, C.two3 + 0.35, settle)).toFixed(2)} s`}</div>
            <div style={{ fontFamily: MONO, fontSize: 24, color: K.dim }}>{'io-sock/clock (0) starved'}</div>
          </div>
          <Src t={t} a={C.network2} y={1000}>QNX 8.0 target, 7 Dec 2026 · samples/qnx-services/hog-high.json</Src>
        </div>
      )}
      <Verdict t={t} a={lanesOut + 0.1} />
    </div>
  );
};

/** The rule, as written in host/tiktik/contracts.py, and the message it prints. No stamp: the code is the proof. */
const RULE: Array<Array<[string, string]>> = [
  [['elif ', 'kw'], ['model.dropped > 0', 'id'], [':', 'kw']],
  [['    res.status = ', 'id'], ['"INCONCLUSIVE"', 'str']],
];
const MSG = '40428398 trace events were dropped; a pass cannot be trusted';
const Verdict: React.FC<{ t: number; a: number }> = ({ t, a }) => {
  const p = progress(t, a, a + 0.4, expo);
  const q = progress(t, NET_OUT - 0.25, NET_OUT, leave);
  if (p <= 0 || q >= 1) return null;
  const dropped = Math.round(40428398 * progress(t, C.drops3 - 0.1, C.drops3 + 0.6, settle));
  const codeA = C.drops3 + 0.35, codeB = C.never1 + 0.1;
  const total = RULE.reduce((n, l) => n + l.reduce((m, [x]) => m + x.length, 0), 0);
  let left = Math.round(total * progress(t, codeA, codeB, (x) => x));
  const msgP = progress(t, C.never1 + 0.2, C.never1 + 0.55, expo);
  const tint: Record<string, string> = { kw: K.dim, id: K.ink2, str: K.warn };
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: p * (1 - q) }}>
      <div style={{ position: 'absolute', left: 140, top: 200, display: 'flex', alignItems: 'baseline', gap: 28, opacity: progress(t, a, a + 0.3) }}>
        <span style={{ ...DISPLAY, fontSize: 132, color: K.late, fontVariantNumeric: 'tabular-nums' }}>{dropped.toLocaleString('en-US')}</span>
        <span style={{ fontFamily: MONO, fontSize: 40, color: K.ink2 }}>events dropped</span>
      </div>
      <div style={{ position: 'absolute', left: 140, top: 420, width: 1640, opacity: progress(t, codeA - 0.15, codeA + 0.15) }}>
        <Label style={{ position: 'relative' }}>host/tiktik/contracts.py · the rule, as written</Label>
        <div style={{ marginTop: 22, background: K.panel, border: `1px solid ${K.line2}`, borderRadius: 14, padding: '34px 44px', fontFamily: MONO, fontSize: 44, lineHeight: 1.5, whiteSpace: 'pre', minHeight: 132 }}>
          {RULE.map((line, i) => (
            <div key={i}>
              {line.map(([x, k], j) => {
                const n = Math.max(0, Math.min(x.length, left));
                left -= x.length;
                return <span key={j} style={{ color: tint[k] }}>{x.slice(0, n)}</span>;
              })}
            </div>
          ))}
        </div>
      </div>
      {msgP > 0 && (
        <div style={{ position: 'absolute', left: 140, top: 760, fontFamily: MONO, fontSize: 38, color: K.warn, opacity: msgP, transform: `translateY(${((1 - msgP) * 18).toFixed(1)}px)`, whiteSpace: 'nowrap' }}>
          <span style={{ color: K.dim }}>{'? '}</span>{MSG}
        </div>
      )}
      <div style={{ position: 'absolute', left: 140, top: 850, fontFamily: SANS, fontSize: 38, color: K.ink2, opacity: progress(t, C.pass1 - 0.1, C.pass1 + 0.3) }}>{'exit code 2 · never a silent pass'}</div>
    </div>
  );
};

// ------------------------------------------------------------------------------------------------- agent
export const AGENT_A = C.then - 0.3;
export const AGENT_OUT = C.n24b - 0.55;
const PROMPT = 'Use the tiktik MCP tools to run the contracts, find out why they fail, fix the C code, rebuild and redeploy, and run again until every contract passes.';
const TOOLS = ['tiktik_run', 'tiktik_check', 'tiktik_list_violations', 'tiktik_get_blame', 'tiktik_get_timeline', 'tiktik_list_threads', 'tiktik_build_deploy', 'tiktik_doctor'];

type Call = { tool: string; at: number; res: React.ReactNode; code?: boolean };
const CALLS: Call[] = [
  { tool: 'tiktik_run', at: C.ran1, res: <><b style={{ color: K.late }}>4 FAIL</b> · brake-latency 24.36 ms worst</> },
  { tool: 'tiktik_get_blame', at: C.blame - 0.15, res: <>unbounded priority inversion · holder <span style={{ color: K.ink }}>diag_logger/main</span></> },
  { tool: 'Edit common.h', at: C.swapped - 0.1, code: true, res: <><span style={{ color: K.late }}>- sem_wait(&amp;s-&gt;sem);</span>{'   '}<span style={{ color: K.tick }}>+ pthread_mutex_lock(&amp;s-&gt;mtx);</span></> },
  { tool: 'Edit diag_logger.c', at: C.inherits - 0.15, code: true, res: <span style={{ color: K.tick }}>+ pthread_mutexattr_setprotocol(&amp;ma, PTHREAD_PRIO_INHERIT);</span> },
  { tool: 'tiktik_build_deploy', at: C.rebuilt - 0.1, res: <>build and deploy to the target · OK</> },
  { tool: 'tiktik_run', at: C.ran2 - 0.1, res: <span style={{ color: K.dim }}>running the contracts on the target…</span> },
];

export const Agent: React.FC<{ t: number }> = ({ t }) => {
  if (t < AGENT_A || t >= AGENT_OUT) return null;
  const promptOut = C.ran1 - 0.45;
  const pp = progress(t, AGENT_A, AGENT_A + 0.45, expo) * (1 - progress(t, promptOut, promptOut + 0.3, leave));
  const typed = Math.round(PROMPT.length * progress(t, C.then + 0.35, C.pass2 + 0.3, (x) => x));
  const hiA = PROMPT.indexOf('run again');
  const clock = keys(t, [[C.make, 0], [C.ran1, 3], [C.rebuilt, 22], [C.ran2, 27], [AGENT_OUT, 31]]);
  const ledgerP = progress(t, promptOut + 0.1, promptOut + 0.4);
  const allOut = 0;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - allOut }}>
      {pp > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: pp }}>
          <Label style={{ left: 140, top: 170 }}>{'the instruction to an AI coding agent · 6 Dec 2026'}</Label>
          <div style={{ position: 'absolute', left: 140, top: 230, width: 1640, background: K.panel, border: `1px solid ${K.line2}`, borderRadius: 16, padding: '40px 48px', fontFamily: SANS, fontSize: 50, fontWeight: 560, lineHeight: 1.3, color: K.ink2, minHeight: 300 }}>
            <span style={{ color: K.tick, fontFamily: MONO, marginRight: 20 }}>{'>'}</span>
            {PROMPT.slice(0, Math.min(typed, hiA))}
            <span style={{ color: K.ink, background: typed > hiA ? 'rgba(200,245,58,0.16)' : 'transparent' }}>{typed > hiA ? PROMPT.slice(hiA, typed) : ''}</span>
            {typed < PROMPT.length && Math.floor(t * 2.4) % 2 === 0 && <span style={{ display: 'inline-block', width: 22, height: 50, background: K.ink, verticalAlign: 'middle', marginLeft: 4 }} />}
          </div>
          <div style={{ position: 'absolute', left: 140, top: 640, display: 'flex', flexWrap: 'wrap', gap: 16, width: 1640 }}>
            {t > C.shell - 0.15 && (
              <div style={{ opacity: progress(t, C.shell - 0.15, C.shell + 0.15), position: 'relative' }}>
                <Tag color={K.late} size={28}>shell</Tag>
                <div style={{ position: 'absolute', left: -6, right: -6, top: '50%', height: 4, background: K.late, transform: `scaleX(${progress(t, C.shell + 0.05, C.shell + 0.3, expo)})`, transformOrigin: '0 50%' }} />
              </div>
            )}
            {TOOLS.map((tool, i) => {
              const at = C.only + i * 0.11;
              const p = progress(t, at, at + 0.3, pop);
              return p > 0 ? <div key={tool} style={{ transform: `scale(${(0.7 + 0.3 * p).toFixed(3)})`, opacity: clamp(p * 2) }}><Tag color={K.tick} size={28}>{tool}</Tag></div> : null;
            })}
          </div>
          <Src t={t} a={C.only} b={promptOut} y={1000}>docs/agent-loop.md · real prompt (excerpt) · eight Tiktik MCP tools, no shell</Src>
        </div>
      )}
      {ledgerP > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: ledgerP }}>
          <Label style={{ left: 140, top: 140 }}>{'the agent’s tool calls, as recorded'}</Label>
          {CALLS.map((c, i) => {
            const p = progress(t, c.at, c.at + 0.35, expo);
            if (p <= 0) return null;
            return (
              <div key={i} style={{ position: 'absolute', left: 140, top: 210 + i * 118, width: 1640, height: 96, background: K.panel, border: `1px solid ${K.line}`, borderRadius: 12, display: 'flex', alignItems: 'center', padding: '0 32px', gap: 40, opacity: clamp(p * 2), transform: `translateX(${((1 - p) * 140).toFixed(1)}px)` }}>
                <div style={{ width: 380, fontFamily: MONO, fontSize: 28, fontWeight: 700, color: c.tool.startsWith('tiktik') ? K.tick : K.ink }}>{c.tool}</div>
                <div style={{ fontFamily: c.code ? MONO : SANS, fontSize: c.code ? 26 : 32, color: K.ink2, whiteSpace: 'pre' }}>{c.res}</div>
              </div>
            );
          })}
          <div style={{ position: 'absolute', right: 140, top: 80, ...DISPLAY, fontSize: 64, color: K.ink, fontVariantNumeric: 'tabular-nums', opacity: progress(t, promptOut, promptOut + 0.4) }}>{`${Math.floor(clock)} s`}</div>
          <div style={{ position: 'absolute', right: 140, top: 158, fontFamily: MONO, fontSize: 22, color: K.dim, opacity: progress(t, promptOut, promptOut + 0.4) }}>agent clock · sped up</div>
          <Src t={t} a={C.ran1 + 0.4} y={1000}>docs/agent-loop.md · real session, 13 turns, 36 s · clock sped up · QEMU target, durations indicative</Src>
        </div>
      )}
    </div>
  );
};

export { Words, tk };
