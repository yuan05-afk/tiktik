"""Real kernel events around the worst brake-latency miss in video/runs/film-sem-lock.ndjson.gz, names resolved
by Tiktik's own model. Writes a list of {t_ms, kind, thread, detail} for the film's event ticker."""
import json, sys
sys.path.insert(0, '/home/yuan/tiktik/host')
from tiktik.model import Model, read_records

R = '/home/yuan/tiktik/video/runs/'
rep = json.load(open(R + 'film-sem-lock.json'))
c = [x for x in rep['contracts'] if x['id'] == 'brake-latency'][0]
v = max(c['violations'], key=lambda x: x['measured_ns'])
t0 = v['t0']
recs = list(read_records(R + 'film-sem-lock.ndjson.gz'))
m = Model.build(recs)
names = {}
want = ('brake_ctrl', 'diag_logger', 'telemetry', 'pedal_sensor')
out = []
for r in recs:
    if r.get('k') != 'ev':
        continue
    t = r['t']
    if t < t0 - 300_000 or t > t0 + 26_000_000:
        continue
    key = (r['pid'], r['tid'])
    nm = m.name(key) if key in m.threads else f"pid{r['pid']}"
    if not nm.startswith(want):
        continue
    detail = ''
    if 'prio' in r:
        detail = f"prio {r['prio']}"
    a = r.get('a') or {}
    if 'obj' in a:
        detail = 'sem ' + str(a['obj'])[-6:]
    if 'name' in a:
        detail = str(a['name'])
    out.append({'t_ms': round((t - t0) / 1e6, 3), 'c': r['c'], 'e': r['e'], 'thread': nm, 'detail': detail})
print(len(out), 'events in window; first', out[:3])
json.dump(out[:400], open('/home/yuan/m0work/exp/stream.json', 'w'), indent=0)
from collections import Counter
print(Counter(o['e'] for o in out).most_common(12))
