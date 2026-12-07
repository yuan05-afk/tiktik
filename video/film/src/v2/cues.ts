// Every picture cue of the v2 film, keyed to the spoken word (src/words.json, transcribed from the v4 master).
// `at(word, after)` is the first time `word` starts at or after `after`; a word that is not spoken throws, so a
// broken cue fails the render instead of drifting.
import words from '../words.json';
import master from '../timeline.generated.json';

type Wd = { word: string; start: number; end: number };
const W = words as Wd[];
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export const FILM = (master as { film: number }).film;

export function at(word: string, after = 0): number {
  const w = W.find((x) => x.start >= after - 0.001 && norm(x.word) === norm(word));
  if (!w) throw new Error(`no cue "${word}" after ${after}`);
  return w.start;
}
export function end(word: string, after = 0): number {
  const w = W.find((x) => x.start >= after - 0.001 && norm(x.word) === norm(word));
  if (!w) throw new Error(`no cue "${word}" after ${after}`);
  return w.end;
}

const y1997 = at('1997');
const resetting = at('resetting');
const again1 = at('again', resetting);
const again2 = at('again', again1 + 0.1);
const nothing1 = at('nothing');
const today = at('today');
const why = at('why');
const tiktik1 = at('tictic', why);
const mars2 = at('mars', tiktik1);
const how = at('how');
const flood = at('flood');
const pointed = at('pointed');
const then = at('then');
const n24b = at('24', then);
const same2 = at('same', n24b);
const model = at('model');
const license = at('license');

export const C = {
  july: at('july'), y1997, spacecraft: at('spacecraft'), resetting, again1, again2, nothing1, broken: at('broken'),
  low: at('low'), held: at('held'), lock: at('lock'), high: at('high'), waited1: at('waited'), middle: at('middle'), kept1: at('kept'), cpu1: at('cpu'), cpu1End: end('cpu'),
  today, qnx1: at('cunyx', today), wrote: at('wrote'), demo: at('demo'), command: at('command'), due: at('due'), two1: at('2', today), ms1: at('milliseconds', today),
  leaves: at('leaves'), n24a: at('24', today), at60: at('60'), almost: at('almost'), feet: at('feet'), begin: at('begin'), nothing2: at('nothing', today), crashes: at('crashes'),
  nothing3: at('nothing', at('crashes')), why, whyEnd: end('why'),
  this1: at('this', why), tiktik1, unit: at('unit'), deadlines1: at('deadlines'), write: at('write'), contract: at('contract'), reads: at('reads'),
  trace1: at('trace', tiktik1), tells: at('tells', tiktik1), who: at('who'), late: at('late', why), controller: at('controller'), semaphore1: at('semaphore'), logger1: at('logger', tiktik1),
  telemetry: at('telemetry'), kept2: at('kept', at('telemetry')), semaphore2: at('semaphore', at('telemetry')), owner: at('owner'), kernel1: at('kernel', at('owner')),
  boost: at('boost'), mars2, again3: at('again', mars2),
  how, see: at('see', how), because: at('because'), microkernel: at('microkernel'), drivers: at('drivers'), network1: at('network', how), app: at('app'),
  process: at('process', how), talking: at('talking'), tiny: at('tiny'), sees: at('sees'), message: at('message'), lock2: at('lock', at('sees')),
  switch: at('switch'), listens: at('listens'), runs: at('runs'), manager: at('manager'), drives: at('drives'), api1: at('api'),
  decoding: at('decoding'), matches: at('matches'), event1: at('event', at('matches')), flood, calls: at('calls'), plain: at('plane'), n40: at('40'), million: at('million'),
  filtered: at('filtered'), none: at('none'), noneEnd: end('none'),
  pointed, network2: at('network', pointed), busy: at('busy'), shows: at('shows'), starved: at('starved'), two3: at('2', pointed), seconds1: at('seconds', pointed),
  names: at('names'), ever: at('ever'), drops3: at('drops', at('ever')), never1: at('never', at('ever')), pass1: at('pass', at('ever')),
  then, agent: at('agent'), instruction: at('instruction'), make: at('make'), contracts2: at('contracts', at('make')), pass2: at('pass', at('make')),
  shell: at('shell'), only: at('only', at('shell')), tools2: at('tools', at('shell')), ran1: at('ran'), blame: at('blame'), swapped: at('swapped'),
  mutex: at('mutex'), inherits: at('inherits'), rebuilt: at('rebuilt'), redeployed: at('redeployed'), ran2: at('ran', at('redeployed')), again4: at('again', at('redeployed')),
  n24b, became: at('became'), n594: at('594'), micro: at('microseconds'), four: at('four'), five: at('five'), n36: at('36'), seconds2: at('seconds', at('36')),
  same2, uploaded: at('uploaded'), mars3: at('mars', same2), inheritance: at('inheritance'), thisTime: at('this', at('inheritance')), caught: at('caught'), ground: at('ground'),
  model, explain: at('explain'), finding: at('finding'), decides: at('decides'), every5: at('every', model), number: at('number', model), api2: at('api', model),
  checked: at('checked'), headers: at('headers'), open: at('open'), codelab: at('codelab'), free: at('free'), license,
  tiktikEnd: at('tictic', license), deadlines2: at('deadlines', license), tested: at('tested'),
};

// The music's act edges (tools/mix.py builds the same from timeline.generated.json).
export const ACT = { blackout: C.whyEnd + 0.15, reveal: C.this1 - 0.05 };
