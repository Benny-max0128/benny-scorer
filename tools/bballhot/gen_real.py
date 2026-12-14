"""Turn bballhot's play-by-play (pbp_all.txt, newest first, as shown on the site) into a BallVerse import file.

Every entry is kept as recorded (including the scorer's slips), so stats, quarter scores and minutes
come out the same as bballhot's own box score."""
import json, math, sys, collections

CFG = json.load(open(sys.argv[2], encoding='utf8')) if len(sys.argv) > 2 else None
ROW = [l.split() for l in open(CFG['pbp'] if CFG else 'pbp_all.txt', encoding='utf8') if l.strip()][::-1]  # chronological
def sec(t):
    m, s = t.split(':'); return round(int(m) * 60 + float(s), 1)

K = {'2進': ('2m', {}), '2不進': ('2x', {}), '3進': ('3m', {}), '3不進': ('3x', {}), '罰進': ('1m', {}), '罰不進': ('1x', {}),
     '進攻籃板': ('reb', {'r': 'o'}), '防守籃板': ('reb', {'r': 'd'}), '抄截': ('stl', {}), '助攻': ('ast', {}), '火鍋': ('blk', {}),
     '失誤': ('tov', {}), '犯規': ('foul', {'b': 'P', 'ft': 0, 'c': False}), '違運動道德犯規': ('foul', {'b': 'FL', 'ft': 0, 'c': False})}

rows = [dict(q=int(q), t=sec(t), s=s, p=p, a=a) for q, t, s, p, a in ROW]
# each period opens with a 上場 line for everyone on the floor, at that period's first clock reading
t0 = {}
for r in rows:
    t0[r['q']] = max(t0.get(r['q'], 0), r['t'])
QLEN = lambda q: 600 if q <= 4 else 300  # BallVerse: overtime is 5 minutes
declared = collections.defaultdict(lambda: {'H': [], 'A': []})
for r in rows:
    if r['a'] == '上場' and r['t'] == t0[r['q']]:
        declared[r['q']][r['s']].append(r['p'])

ev, on, curq = [], {'H': set(), 'A': set()}, 0
i = 0
while i < len(rows):
    r = rows[i]
    if r['q'] != curq:  # new quarter: put the declared five on the floor
        curq = r['q']
        if curq > 1 and t0[curq] < QLEN(curq):  # period whose clock starts late (bballhot overtime of 2:00): empty floor until then, both sides first
            for s in 'HA':
                if on[s]:
                    ev.append(dict(q=curq, t=QLEN(curq), s=s, k='sub', out=sorted(on[s]), **{'in': []}))
                on[s] = set()
        for s in 'HA':
            want = declared[curq][s]
            if curq == 1:
                ev.append(dict(q=1, t=600, s=s, k='start', ids=want))
            else:
                out = [p for p in sorted(on[s]) if p not in want]
                inn = [p for p in want if p not in on[s]]
                if out or inn:
                    ev.append(dict(q=curq, t=t0[curq], s=s, k='sub', out=out, **{'in': inn}))
            on[s] = set(want)
    if r['a'] in ('上場', '下場'):
        if r['t'] == t0[r['q']] and r['a'] == '上場':
            i += 1; continue
        # group the subs of one side at one moment into one substitution
        j, out, inn = i, [], []
        while j < len(rows) and rows[j]['q'] == r['q'] and rows[j]['t'] == r['t'] and rows[j]['s'] == r['s'] and rows[j]['a'] in ('上場', '下場'):
            (inn if rows[j]['a'] == '上場' else out).append(rows[j]['p']); j += 1
        for p in out: on[r['s']].discard(p)
        for p in inn: on[r['s']].add(p)
        ev.append(dict(q=r['q'], t=r['t'], s=r['s'], k='sub', out=out, **{'in': inn}))
        i = j; continue
    if r['a'] == '隊暫停':
        ev.append(dict(q=r['q'], t=r['t'], s=r['s'], k='to'))
    else:
        k, extra = K[r['a']]
        ev.append(dict(q=r['q'], t=r['t'], s=r['s'], k=k, p=r['p'], **extra))
    i += 1

# ---- check with the site's own formulas ----
el = lambda q, t: sum(QLEN(i) for i in range(1, q)) + QLEN(q) - t
on = {'H': set(), 'A': set()}; mins = collections.Counter(); last = None
lines = collections.defaultdict(collections.Counter); qs = {'H': [0] * 4, 'A': [0] * 4}
PTS = {'1m': 1, '2m': 2, '3m': 3}
for e in ev:
    if e['k'] in ('start', 'sub'):
        x = el(e['q'], e['t'])
        if last is not None and x > last:
            for s in 'HA':
                for p in on[s]: mins[p] += x - last
        if last is None or x > last: last = x
        if e['k'] == 'start': on[e['s']] = set(e['ids'])
        else:
            for p in e['out']: on[e['s']].discard(p)
            for p in e['in']: on[e['s']].add(p)
        continue
    if e['k'] in PTS:
        while len(qs[e['s']]) < e['q']: qs['H'].append(0); qs['A'].append(0)
        qs[e['s']][e['q'] - 1] += PTS[e['k']]; lines[e.get('p')]['pts'] += PTS[e['k']]
END = el(max(r['q'] for r in rows), 0)
for s in 'HA':
    for p in on[s]: mins[p] += END - last
fmt = lambda v: f"{math.floor(v + 1e-3) // 60}:{math.floor(v + 1e-3) % 60:02d}"
print('quarters', qs)
for p, v in sorted(mins.items(), key=lambda x: -x[1]): print(p, fmt(v), round(v, 1))

doc = CFG['doc'] if CFG else {'v': 1, 'src': 'bballhot', 'replace': True, 'league': '五虎盃', 'div': '東區', 'date': '2026-12-14', 'time': '13:10', 'court': 'C',
       'loc': '淡江體育館', 'name': '數據來源：bballhot 逐球紀錄', 'qmin': 10, 'q': 4,
       'H': {'team': '管科', 'players': [{'name': n} for n in ['楊傑宇', '陳俊才', '徐鏡濰', '蘇哲玄', '陳柏佑', '阮顥', '蔡雨龍', '黃柏澔']]},
       'A': {'team': '電機', 'players': [{'name': n} for n in ['黎光洋', '葉書佑', '許明捷', '張祐', '林建德', '廖笙安', '黃浩哲', '林侑緯', '韓亞倫', '李惇任', '張祖睿']]},
       }
doc['events'] = ev
json.dump(doc, open(sys.argv[1] if len(sys.argv) > 1 else 'real.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('events', len(ev))
