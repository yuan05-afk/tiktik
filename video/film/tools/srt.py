"""YouTube subtitles: the script's exact words (audio tags removed), timed by the master's word timestamps.
Usage: python tools/srt.py captions.txt src/words.json 0 out/tiktik-pitch.en.srt
       python tools/srt.py captions.txt src/words.json 0 src/captions.json   (burned-in: one line of up to 58 characters)"""
import json
import re
import sys

script_path, words_path, lead, out = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4]
BURN = out.endswith('.json')
MAX = 58 if BURN else 84
script = re.sub(r'\[[^\]]*\]', ' ', open(script_path, encoding='utf-8').read()).replace('...', '…').split()
heard = json.load(open(words_path, encoding='utf-8'))
if isinstance(heard, dict):  # a master timeline ({film, words, ...})
    heard = heard['words']
ALIAS = {'tictic': 'tiktik', 'tictics': 'tiktiks', 'cunyx': 'qnx', 'cunyxs': 'qnxs', 'break': 'brake', 'breaks': 'brakes', 'pointed': 'point', 'plane': 'plain'}  # how ASR heard the narrator
norm = lambda w: (lambda n: ALIAS.get(n, n))(re.sub(r'[^a-z0-9]', '', w.lower()))

# Align script words to heard words in order; a script word with no match takes its neighbour's time.
times, j = [], 0
for w in script:
    k = next((k for k in range(j, min(j + 4, len(heard))) if norm(heard[k]['word']) == norm(w) or (norm(w)[:4] and norm(heard[k]['word'])[:4] == norm(w)[:4])), None)
    if k is None:
        times.append(None)
        continue
    times.append((heard[k]['start'], heard[k]['end']))
    j = k + 1
for i, t in enumerate(times):
    if t is None:
        prev = next((times[p] for p in range(i - 1, -1, -1) if times[p]), (0, 0))
        times[i] = (prev[1], prev[1] + 0.3)

# Cues: one sentence per cue when it fits in 84 characters (two lines of 42); a longer sentence splits at the comma,
# else the space, nearest its middle. A cue under 1 s joins its neighbour when the pair still fits.
def text_of(ix):
    return ' '.join(script[k] for k in ix)


def split(ix):
    if len(text_of(ix)) <= MAX:
        return [ix]
    mid = len(text_of(ix)) / 2
    pos, acc = [], 0
    for n, k in enumerate(ix[:-1]):
        acc += len(script[k]) + 1
        pos.append((n, acc, script[k].endswith((',', ':', ';'))))
    best = min(pos, key=lambda p: abs(p[1] - mid) * (0.5 if p[2] else 1.0))
    return split(ix[:best[0] + 1]) + split(ix[best[0] + 1:])


sentences, cur = [], []
for i, w in enumerate(script):
    cur.append(i)
    if w.endswith(('.', '?')) or i == len(script) - 1:
        sentences.append(cur)
        cur = []
cues = [c for snt in sentences for c in split(snt)]
dur = lambda c: times[c[-1]][1] - times[c[0]][0]
merged = True
while merged:
    merged = False
    for n, c in enumerate(cues):
        if dur(c) >= 1.0:
            continue
        opts = [m for m in (n - 1, n + 1) if 0 <= m < len(cues) and len(text_of(sorted(cues[m] + c))) <= MAX]
        if opts:
            m = min(opts, key=lambda m: len(text_of(cues[m])))
            cues[m] = sorted(cues[m] + c)
            del cues[n]
            merged = True
            break


def wrap(text, width=42):
    if len(text) <= width:
        return text
    spaces = [i for i, ch in enumerate(text) if ch == ' ']
    fits = [i for i in spaces if i <= width and len(text) - i - 1 <= width] or spaces
    cut = min(fits, key=lambda i: max(i, len(text) - i - 1) - (10 if text[i - 1] in '.,:;' else 0))
    return text[:cut] + chr(10) + text[cut + 1:]


def ts(s):
    ms = int(round(s * 1000))
    return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}'


if BURN:
    rows = []
    for n, cue in enumerate(cues, 1):
        start = max(times[cue[0]][0], 0.5 if n == 1 else 0) + lead
        end = times[cue[-1]][1] + lead + 0.25
        if n < len(cues):
            end = min(end, times[cues[n][0]][0] + lead - 0.02)
        rows.append([round(start, 3), round(end, 3), text_of(cue)])
    json.dump(rows, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(len(rows), 'burned-in cues')
    sys.exit()
with open(out, 'w', encoding='utf-8') as f:
    for n, cue in enumerate(cues, 1):
        start = max(times[cue[0]][0], 0.5 if n == 1 else 0) + lead  # the transcript stretches the first word over the lead
        end = times[cue[-1]][1] + lead + 0.25
        if n < len(cues):
            end = min(end, times[cues[n][0]][0] + lead - 0.02)
        f.write(f"{n}\n{ts(start)} --> {ts(end)}\n{wrap(' '.join(script[k] for k in cue))}\n\n")
print(len(cues), 'cues')
