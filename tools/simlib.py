"""搗蛋鬼 simulated league: 8 teams x 20 players, 100 finished games, in BallVerse's own data format."""
import json, random, string, sys

DEV = 'simdaodan'
TS0 = 1788000000000  # ms clock for ids / timestamps

_n = 0
PFX = ['a']
def uid():
    global _n
    _n += 1
    return PFX[0] + format(_n, 'x')

SURN = list('陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周徐蘇葉莊呂江何蕭羅高潘簡朱鍾彭游詹胡施沈余趙盧梁顏柯孫魏翁戴范宋方')
GIV = list('宇翔豪哲軒傑宏廷恩佑承鈞霖晨睿碩彥翰祐昱銘志偉家瑋柏凱威政安浩然勳毅辰維澤聖瀚誠嘉俊仁宗賢均冠皓甫樂')

used_names = set()
def gen(LEAGUE, TEAMS, seed, lgno):
    global DEV
    random.seed(seed)
    PFX[0] = 'L%02d' % lgno
    def name():
        while True:
            n = random.choice(SURN) + ''.join(random.sample(GIV, 2 if random.random() < .85 else 1))
            if n not in used_names:
                used_names.add(n)
                return n

    teams = []
    for i, tn in enumerate(TEAMS):
        nums = random.sample([str(x) for x in range(0, 100)], 20)
        if random.random() < .4:  # some teams have a 00
            nums[random.randrange(20)] = '00'
        nums = sorted(set(nums), key=lambda x: (len(x) > 1 and x == '00', int(x)))
        while len(nums) < 20:
            x = str(random.randrange(100))
            if x not in nums:
                nums.append(x)
        roster = [{'id': uid(), 'num': n, 'name': name()} for n in nums]
        # player ratings: a rotation of ~10, then bench depth
        order = roster[:]
        random.shuffle(order)
        rate = {}
        for k, p in enumerate(order):
            rate[p['id']] = max(.2, (1.0 - k * .045) + random.uniform(-.08, .08))
        teams.append({'id': uid(), 'name': tn, 'roster': roster, '_rate': rate, '_order': [p['id'] for p in order],
                      '_str': random.uniform(-.06, .06)})

    league = {'id': 'lg-' + uid(), 'kind': 'league', 'name': LEAGUE, 'divs': [], 'teams': [t['id'] for t in teams],
              'note': '模擬資料：8 隊、每隊 20 人、100 場', 'rank': 'wd', 'created': TS0, 'tdiv': {}}

    # ---------- schedule: 25 rounds of 4 games (circle method), every team plays 25 ----------
    def rounds():
        ids = list(range(8))
        while True:
            for r in range(7):
                pairs = [(ids[k], ids[7 - k]) for k in range(4)]
                yield pairs
                ids = [ids[0]] + [ids[-1]] + ids[1:-1]

    sched = []
    rg = rounds()
    for r in range(25):
        for k, (a, b) in enumerate(next(rg)):
            if (r + k) % 2:
                a, b = b, a
            sched.append((r, a, b))

    # ---------- one game ----------
    def sim_game(no, r, hi, ai):
        H, A = teams[hi], teams[ai]
        gid = uid()
        day = 6 + r * 4  # rounds every 4 days from 2026-09-06
        import datetime
        date = (datetime.date(2026, 9, 6) + datetime.timedelta(days=r * 4)).isoformat()
        ev = []
        ts = [TS0 + no * 10_000_000]
        def add(q, t, s, k, **kw):
            ts[0] += random.randint(800, 4000)
            e = {'id': uid(), 'q': q, 't': max(0, int(t)), 'ts': ts[0], 's': s, 'k': k}
            e.update(kw)
            ev.append(e)
            return e
        T = {'H': H, 'A': A}
        opp = {'H': 'A', 'A': 'H'}
        rot = {s: T[s]['_order'][:12] for s in 'HA'}   # who usually plays
        fouls = {s: {} for s in 'HA'}
        on = {}
        ever = {'H': set(), 'A': set()}
        for s in 'HA':
            on[s] = rot[s][:5]
            ever[s] |= set(on[s])
            add(1, 600, s, 'start', ids=list(on[s]))
        score = {'H': 0, 'A': 0}
        rate = lambda s, p: T[s]['_rate'][p]
        def pick(s, w=lambda p: 1.0):
            ps = on[s]
            ws = [max(.05, w(p)) for p in ps]
            return random.choices(ps, ws)[0]
        def sub(q, t, s, n):
            bench = [p for p in T[s]['_order'] if p not in on[s] and fouls[s].get(p, 0) < 5]
            if not bench:
                return
            # starters/rotation guys come back more often; deep bench mostly in blowouts
            lead = abs(score['H'] - score['A'])
            pool = bench if (lead > 18 and q >= 4) else [p for p in bench if p in rot[s]] or bench
            outs = random.sample(on[s], min(n, len(pool)))
            ins = random.sample(pool, len(outs))
            for o, i in zip(outs, ins):
                on[s][on[s].index(o)] = i
                ever[s].add(i)
            add(q, t, s, 'sub', out=outs, **{'in': ins})
        def foul_out(q, t, s, p):
            if fouls[s].get(p, 0) >= 5 and p in on[s]:
                bench = [x for x in T[s]['_order'] if x not in on[s] and fouls[s].get(x, 0) < 5]
                if bench:
                    i = next((x for x in bench if x in rot[s]), bench[0])
                    on[s][on[s].index(p)] = i
                    ever[s].add(i)
                    add(q, t, s, 'sub', out=[p], **{'in': [i]})
        def ft(q, t, s, p, n):
            for _ in range(n):
                if random.random() < .62 + .12 * rate(s, p):
                    score[s] += 1
                    add(q, t, s, '1m', p=p)
                else:
                    add(q, t, s, '1x', p=p)
            return
        q = 1
        poss = random.choice('HA')
        while True:
            qlen = 600 if q <= 4 else 300
            t = qlen
            tf = {'H': 0, 'A': 0}
            if q > 1:
                for s in 'HA':
                    sub(q, t, s, random.randint(1, 3))
            next_sub = t - random.randint(150, 240)
            to_used = {'H': 0, 'A': 0}
            while t > 0:
                s, d = poss, opp[poss]
                edge = T[s]['_str'] - T[d]['_str']
                t -= random.randint(10, 24)
                if t <= 0:
                    break
                if t < next_sub:
                    for x in 'HA':
                        sub(q, t, x, random.randint(1, 3))
                    next_sub = t - random.randint(150, 240)
                if random.random() < .015 and to_used[s] < 2:
                    to_used[s] += 1
                    add(q, t, s, 'to')
                r0 = random.random()
                # turnover
                if r0 < .14:
                    p = pick(s)
                    add(q, t, s, 'tov', p=p)
                    if random.random() < .55:
                        add(q, t, d, 'stl', p=pick(d))
                    poss = d
                    continue
                # non-shooting defensive foul
                if r0 < .20:
                    fp = pick(d)
                    fouls[d][fp] = fouls[d].get(fp, 0) + 1
                    tf[d] += 1
                    n = 2 if tf[d] > 4 else 0
                    add(q, t, d, 'foul', p=fp, b='P', ft=n, c=False)
                    if n:
                        ft(q, t, s, pick(s, lambda p: rate(s, p)), n)
                        poss = d
                    foul_out(q, t, d, fp)
                    continue
                # shot
                sh = pick(s, lambda p: rate(s, p) ** 2)
                three = random.random() < .33
                pmk = (.30 if three else .45) + .10 * (rate(s, sh) - .6) + edge
                if random.random() < .10:  # shooting foul
                    fp = pick(d)
                    fouls[d][fp] = fouls[d].get(fp, 0) + 1
                    tf[d] += 1
                    made = random.random() < pmk * .5
                    if made:
                        score[s] += 3 if three else 2
                        add(q, t, s, '3m' if three else '2m', p=sh)
                    add(q, t, d, 'foul', p=fp, b='P', ft=1 if made else (3 if three else 2), c=False)
                    ft(q, t, s, sh, 1 if made else (3 if three else 2))
                    foul_out(q, t, d, fp)
                    poss = d
                    continue
                if random.random() < pmk:
                    score[s] += 3 if three else 2
                    add(q, t, s, '3m' if three else '2m', p=sh)
                    if random.random() < .58:
                        mates = [x for x in on[s] if x != sh]
                        add(q, t, s, 'ast', p=random.choice(mates))
                    poss = d
                    continue
                add(q, t, s, '3x' if three else '2x', p=sh)
                if not three and random.random() < .07:
                    add(q, t, d, 'blk', p=pick(d))
                if random.random() < .27:
                    add(q, t, s, 'reb', p=pick(s), r='o')
                    continue  # same team keeps the ball
                add(q, t, d, 'reb', p=pick(d), r='d')
                poss = d
            if q >= 4 and score['H'] != score['A']:
                break
            q += 1
            poss = random.choice('HA')
        g = {'id': gid, 'league': LEAGUE, 'div': '', 'no': str(no), 'loc': '搗蛋鬼體育館', 'name': '模擬賽',
             'date': date, 'qmin': 10, 'status': 'final', 'q': q, 'arrow': '', 'left': 0, 'created': TS0 + no * 10_000_000,
             'H': {'tid': H['id'], 'name': H['name'], 'roster': [dict(p) for p in H['roster']],
                   'present': [p['id'] for p in H['roster'] if p['id'] in ever['H']]},
             'A': {'tid': A['id'], 'name': A['name'], 'roster': [dict(p) for p in A['roster']],
                   'present': [p['id'] for p in A['roster'] if p['id'] in ever['A']]},
             'events': []}
        log = {'gid': gid, 'dev': DEV, 'ev': ev, 'del': []}
        return g, log, score

    games, logs, results = [], {}, []
    for no, (r, a, b) in enumerate(sched, 1):
        g, log, sc = sim_game(no, r, a, b)
        games.append(g)
        logs[g['id'] + '__' + DEV] = log
        results.append((g['H']['name'], sc['H'], sc['A'], g['A']['name'], g['q']))

    out_teams = [{'id': t['id'], 'name': t['name'], 'roster': t['roster']} for t in teams]
    return league, out_teams, games, logs, results
