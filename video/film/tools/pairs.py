"""Real matched records from one capture: QNX traceprinter text vs tiktik-agent NDJSON (video/runs/check-traceevent-*).
Pairs THREAD-class state events in order by (event, pid, tid, prio); writes a window of 28 consecutive matches."""
import gzip, json, re

R = '/home/yuan/tiktik/video/runs/'
tp = []
for line in gzip.open(R + 'check-traceevent-traceprinter.txt.gz', 'rt', errors='replace'):
    m = re.match(r't:(0x[0-9a-f]+) CPU:(\d+) THREAD\s+:(TH\w+)\s+pid:(\d+) tid:(\d+) priority:(\d+)', line)
    if m:
        tp.append((m.group(3), int(m.group(4)), int(m.group(5)), int(m.group(6)), line.rstrip()))
ag = []
for line in gzip.open(R + 'check-traceevent-agent.ndjson.gz', 'rt'):
    d = json.loads(line)
    if d.get('k') == 'ev' and d.get('c') == 'THREAD' and 'prio' in d:
        ag.append((d['e'], d['pid'], d['tid'], d['prio'], line.rstrip()))
print('traceprinter THREAD lines', len(tp), 'agent THREAD events', len(ag))
pairs, j = [], 0
for e in tp:
    while j < len(ag) and ag[j][:4] != e[:4]:
        j += 1
    if j == len(ag):
        break
    pairs.append((e[4], ag[j][4])); j += 1
print('matched', len(pairs))
start = len(pairs) // 2
win = pairs[start:start + 28]
out = [{'tp': re.sub(r'\s+', ' ', a.split(' THREAD ')[1]).replace(': ', ':').strip(), 'tp_t': a.split(' ')[0], 'ag': b} for a, b in win]
json.dump(out, open('/home/yuan/m0work/exp/pairs.json', 'w'), indent=0)
for o in out[:4]:
    print(o)
