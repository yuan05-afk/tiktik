"""Final v5 mix: narration master + ElevenLabs score (part A to the payoff, part B from it) ducked under the voice +
self-made sound design keyed to the spoken words. Writes public/audio/mix-v5.wav at -14 LUFS, true peak <= -1.

  python tools/mix_v5.py
Everything synthesized here is generated from sine waves and noise (no samples, no third-party audio)."""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SR = 48000
TL = json.load(open(ROOT / 'src/v5/timeline.json', encoding='utf-8'))
FILM = TL['film']
N = int(round(FILM * SR))
WORDS = TL['words']
rng = np.random.default_rng(7)


def load(path, ch=2):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).copy()


def norm(s):
    return re.sub(r'[^a-z0-9]', '', s.lower())


def at(word, after=0.0, end=False):
    for w in WORDS:
        if w['start'] >= after - 0.001 and norm(w['word']) == norm(word):
            return w['end'] if end else w['start']
    sys.exit(f'no cue {word} after {after}')


def db(x):
    return 10 ** (x / 20)


def lufs(x):
    """Integrated loudness via ffmpeg ebur128."""
    p = ROOT / 'audio' / '_meter.wav'
    write(p, x)
    out = subprocess.run(['ffmpeg', '-nostats', '-i', str(p), '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    p.unlink()
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', out)[-1])


def write(p, x):
    x = np.ascontiguousarray(x, np.float32)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'pcm_s24le', str(p)], input=x.tobytes(), check=True)


# ------------------------------------------------------------------------------------------------ stems
voice = load(ROOT / 'public/audio/vo-v5-master.wav')[:N]
voice = np.pad(voice, ((0, N - len(voice)), (0, 0)))
part_a = load(ROOT / 'music/score-v5a2.mp3')
part_b = load(ROOT / 'music/score-v5b2.mp3')
EDGE = 101.6  # the first five sections of the plan (music/req-v5a2.json): agent -> payoff
e = int(EDGE * SR)
xf = int(0.04 * SR)
score = np.zeros((N, 2), np.float32)
score[:e] = part_a[:e]
ramp = np.linspace(0, 1, xf)[:, None]
score[e - xf:e] = part_a[e - xf:e] * (1 - ramp) + part_b[:xf] * ramp
n_b = min(len(part_b) - xf, N - e)
score[e:e + n_b] = part_b[xf:xf + n_b]

# ----------------------------------------------------------------------------------- duck under the voice
hop = SR // 100
env = np.sqrt(np.convolve((voice[:, 0] ** 2), np.ones(hop * 3) / (hop * 3), mode='same')[::hop] + 1e-12)
active = 20 * np.log10(env) > -42
target = np.where(active, -10.0, -2.0)
# attack fast, release slow, and anticipate the voice by 60 ms
target = np.roll(target, -6)
sm = np.empty_like(target)
cur = -3.0
for i, v in enumerate(target):
    k = 0.35 if v < cur else 0.035
    cur += (v - cur) * k
    sm[i] = cur
duck = np.interp(np.arange(N) / SR, np.arange(len(sm)) * hop / SR, sm)
# score level: bed at -19.5 LUFS before ducking (about 13 dB under the voice while it speaks)
score *= db(-19.5 - lufs(score))
score *= db(duck)[:, None]

# --------------------------------------------------------------------------------------- sound design
fx = np.zeros((N, 2), np.float32)


def place(sig, t, gain_db=0.0, pan=0.0):
    i = int(t * SR)
    if i >= N or i + len(sig) <= 0:
        return
    s = sig[: N - i] * db(gain_db)
    l, r = np.sqrt(0.5 * (1 - pan)), np.sqrt(0.5 * (1 + pan))
    fx[i:i + len(s), 0] += s * l * 1.414
    fx[i:i + len(s), 1] += s * r * 1.414


def tt(d):
    return np.arange(int(d * SR)) / SR


def tick(high=True):
    """A clock tick: a bright click and a short wooden body."""
    t = tt(0.06)
    f = 3400 if high else 2600
    click = np.sin(2 * np.pi * f * t) * np.exp(-t * 900) + 0.5 * np.sin(2 * np.pi * f * 1.9 * t) * np.exp(-t * 1400)
    body = np.sin(2 * np.pi * (1150 if high else 900) * t) * np.exp(-t * 120)
    noise = rng.standard_normal(len(t)) * np.exp(-t * 1800) * 0.4
    return (click * 0.7 + body * 0.35 + noise).astype(np.float32)


def hit(dur=1.6, f0=70):
    """Low impact: a falling sine boom and a noise transient."""
    t = tt(dur)
    f = f0 * (1 + 1.6 * np.exp(-t * 18))
    ph = 2 * np.pi * np.cumsum(f) / SR
    boom = np.sin(ph) * np.exp(-t * 2.6)
    n = rng.standard_normal(len(t)) * np.exp(-t * 40)
    n = np.convolve(n, np.ones(6) / 6, mode='same')
    return np.tanh((boom * 1.0 + n * 0.5) * 1.6).astype(np.float32) * 0.8


def whoosh(dur=0.6, peak=0.6):
    """Filtered noise swelling to `peak` of its length, then gone."""
    t = tt(dur)
    n = rng.standard_normal(len(t))
    shape = np.where(t < dur * peak, (t / (dur * peak)) ** 2, np.exp(-(t - dur * peak) * 14))
    # sweep a one-pole low-pass from dark to bright
    out = np.empty_like(n)
    y = 0.0
    for i, (x, s) in enumerate(zip(n, shape)):
        k = 0.02 + 0.25 * s
        y += (x - y) * k
        out[i] = y
    return (out * shape * 2.2).astype(np.float32)


def glitch(dur=0.22):
    """Digital tear: bit-crushed noise and a square burst."""
    t = tt(dur)
    sq = np.sign(np.sin(2 * np.pi * 180 * t * (1 + 3 * t)))
    n = rng.standard_normal(len(t))
    hold = np.repeat(n[::40], 40)[: len(t)]
    gate = (np.floor(t * 60) % 2).astype(float) * 0.6 + 0.4
    return ((sq * 0.25 + hold * 0.5) * gate * np.linspace(0.6, 1, len(t))).astype(np.float32)


def powerdown(dur=0.5):
    t = tt(dur)
    f = 420 * np.exp(-t * 7)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sign(np.sin(ph)) * 0.25 * np.exp(-t * 5)).astype(np.float32)


def blip(f=880, dur=0.12):
    t = tt(dur)
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 30) * (1 - np.exp(-t * 900))).astype(np.float32)


def key():
    t = tt(0.03)
    return (rng.standard_normal(len(t)) * np.exp(-t * 400) * 0.5 + np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 300) * 0.3).astype(np.float32)


def stamp():
    h = hit(1.2, 55)
    t = tt(0.08)
    thwack = rng.standard_normal(len(t)) * np.exp(-t * 60)
    h[: len(t)] += thwack * 0.8
    return h


# cues (the same words as src/v2/cues.ts)
resetting = at('resetting'); again1 = at('again', resetting); again2 = at('again', again1 + 0.1)
RESETS = [resetting + 0.62, again1 + 0.32, again2 + 0.62]
cpu_end = at('cpu', end=True)
why = at('why'); why_end = at('why', end=True)
this1 = at('this', why); tiktik1 = at('tictic', why)
n24a = at('24', at('today')); feet = at('feet')
microkernel = at('microkernel'); message = at('message'); lock2 = at('lock', at('sees')); switch = at('switch'); listens = at('listens')
never1 = at('never', at('ever'))
then = at('then'); make = at('make'); instruction = at('instruction'); pass2 = at('pass', make)
n24b = at('24', then); became = at('became'); n594 = at('594'); five = at('5', at('594')); n36 = at('36')
uploaded = at('sent'); inheritance = at('inheritance'); caught = at('caught'); ground = at('ground')
api2 = at('api', at('model')); headers = at('headers')
license_ = at('today', at('codelab')); tiktik_end = at('tictic', license_); tested = at('tested')
agent_out = n24b - 0.55
only3 = at('only', ground)
USE_WORDS = [only3, at('robot'), at('pumps'), at('train'), at('drone'), at('relay')]
runs2 = at('runs', at('grid'))

# 1. the clock before the first word, and in the two silences
for k in range(4):
    place(tick(k % 2 == 0), 0.25 + k * 0.5, -6)
for k in range(4):
    place(tick(k % 2 == 0), cpu_end + 0.35 + k * 0.5, -8)
for k in range(3):
    place(tick(k % 2 == 0), why_end + 0.35 + k * 0.5, -6)
# 2. resets: tear, power down, a silence, then the scene redraws with a hit
for r in RESETS:
    place(glitch(), r - 0.22, -10)
    place(powerdown(), r - 0.05, -14)
    place(hit(0.9, 90), r + 0.09, -14)
# the end of the Mars act: one low hit into the dark
place(hit(2.2, 48), cpu_end + 0.05, -8)
# 3. the miss: a low hit on "24"; the measured gap on the road
place(hit(1.4, 60), n24a - 0.1, -10)
place(whoosh(0.5, 0.8), feet - 0.6, -18)
# 4. Tiktik: tik ... tik on the two dots, a hit under the mark
place(whoosh(0.9, 0.9), this1 - 0.85, -16)
place(hit(2.4, 52), this1 - 0.05, -12)
place(tick(True), tiktik1, -2)
place(tick(False), tiktik1 + 0.24, -2)
# 5. the kernel: one blip per thing it sees, a whoosh into the diagram and into the terminal
place(whoosh(0.7, 0.85), microkernel - 0.6, -18)
for i, w in enumerate([message, lock2, switch]):
    place(blip(660 * (1.26 ** i), 0.18), w, -16)
place(blip(1320, 0.25), listens, -14)
place(whoosh(0.5, 0.85), switch + 0.5 - 0.6, -18)  # into the target recording
# 6. wipes and the INCONCLUSIVE stamp
# the rule types itself (no stamp): key clicks, then one soft tick as the message appears
drops3 = at('drops', at('ever'))
for t0 in np.arange(drops3 + 0.35, never1 + 0.1, 1 / 20):
    place(key(), float(t0 + rng.uniform(-0.008, 0.008)), -25 + rng.uniform(-2, 2), pan=rng.uniform(-0.25, 0.25))
place(tick(False), never1 + 0.2, -12)
# 7. the prompt types itself; tool calls land
typing_a, typing_b = instruction - 0.4, pass2 + 0.3
for k, t0 in enumerate(np.arange(typing_a, typing_b, 1 / 18)):
    place(key(), float(t0 + rng.uniform(-0.01, 0.01)), -24 + rng.uniform(-3, 3), pan=rng.uniform(-0.3, 0.3))
for w in ['read', 'blame', 'swapped', 'inherits', 'rebuilt']:
    place(blip(520, 0.1), at(w, then) - 0.12, -20)
# 8. payoff: the bar crosses the limit, five passes rise, the 36 s lands
a, b = became + 0.1, n594 + 0.7
need = (24.36 - 2) / (24.36 - 0.594)
cross = a + (1 - (1 - need) ** (1 / 3)) * (b - a)
# no impact hit: the tick alone marks the deadline being met
place(tick(True), cross + 0.02, -6)
for i in range(5):
    place(blip(523.25 * 2 ** (i * 4 / 12) if i < 3 else 523.25 * 2 ** ((7 + (i - 3) * 5) / 12), 0.22), five - 0.1 + i * 0.13, -14)
place(hit(1.2, 80), n36 - 0.2, -14)
# the steady clock after the fix: ticks on the beat under "same fix ... priority inheritance"
for k in range(10):
    place(tick(k % 2 == 0), uploaded - 1.2 + k * 0.5, -16)
place(whoosh(1.0, 0.9), caught - 0.9, -18)
# 8b. anywhere a deadline matters: the clock's tick on each use case, then tik-tik as the grid settles
for k, w in enumerate(USE_WORDS):
    place(tick(k % 2 == 0), w - 0.25, -12)
place(tick(True), runs2 - 0.3, -8)
place(tick(False), runs2 - 0.06, -8)
# 9. close: the rejected API, the end card
place(hit(0.9, 70), headers - 0.1, -16)
place(whoosh(0.9, 0.9), tiktik_end - 0.85, -16)
place(hit(2.8, 50), tiktik_end - 0.03, -12)
place(tick(True), tiktik_end + 0.02, -3)
place(tick(False), tiktik_end + 0.26, -3)

# ------------------------------------------------------------------------------------------------- mix
fx *= db(-20 - lufs(fx)) if np.abs(fx).max() > 0 else 1
mix = voice + score + fx
# fade the last 1.2 s to silence
mix[-int(1.2 * SR):] *= np.linspace(1, 0, int(1.2 * SR))[:, None] ** 2
raw = ROOT / 'audio' / 'mix-v5-raw.wav'
write(raw, mix)
out = ROOT / 'public' / 'audio' / 'mix-v5.wav'
m = subprocess.run(['ffmpeg', '-nostats', '-i', str(raw), '-af', 'loudnorm=I=-14:TP=-2.0:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
j = json.loads(m[m.rindex('{'):m.rindex('}') + 1])
filt = f"loudnorm=I=-14:TP=-2.0:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true"
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-af', filt, '-ar', str(SR), '-c:a', 'pcm_s24le', str(out)], check=True)
print('wrote', out, 'film', FILM, 'payoff cross at', round(cross, 2))
o = subprocess.run(['ffmpeg', '-nostats', '-i', str(out), '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
print('final', re.findall(r'I:\s+(-?[\d.]+) LUFS', o)[-1], 'LUFS, true peak', re.findall(r'Peak:\s+(-?[\d.]+) dBFS', o)[-1], 'dBFS')
