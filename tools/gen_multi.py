"""20 simulated leagues x 8 teams x 20 players, 100 games each, for the BallVerse test site.
Writes test/seed-common.js (all leagues + teams) and test/lg/NN.js (one league's games and logs)."""
import json, os, random, sys
import simlib

OUT = sys.argv[1]
LEAGUES = ['搗蛋鬼', '夜貓子', '小旋風', '大胃王', '飛毛腿', '珍珠奶茶', '颱風眼', '夜市王', '火山口', '北極星',
           '老街', '彩虹橋', '雷公', '月光', '海風', '山豬', '熱帶魚', '鐵板燒', '跳格子', '流星雨']
ADJ = list('小大飛黑白紅藍金銀綠紫火雷冰風雲山海夜晨星月光影鐵石木')
ANI = ['熊', '狐', '猴', '貓', '狼', '鷹', '豹', '鯊', '龍', '蛇', '鴨', '牛', '虎', '鹿', '兔', '雀', '蝦', '龜', '獅', '象', '馬', '羊', '豬', '鼠', '蜂']
random.seed(77)
pool = [a + b for a in ADJ for b in ANI]
random.shuffle(pool)
FIRST = ['小惡魔', '搗蛋貓', '淘氣熊', '鬼靈精', '調皮狐', '搞怪猴', '惡作劇鴨', '頑童狼']
os.makedirs(os.path.join(OUT, 'lg'), exist_ok=True)
leagues, teams, summary = [], [], []
for i, ln in enumerate(LEAGUES, 1):
    tn = FIRST if i == 1 else [pool.pop() for _ in range(8)]
    lg, ts, games, logs, results = simlib.gen(ln, tn, 20261212 + i * 101, i)
    lg['note'] = f'模擬資料：第 {i} 個聯盟，8 隊、每隊 20 人、100 場'
    leagues.append(lg)
    teams += ts
    js = json.dumps({'games': games, 'logs': logs}, ensure_ascii=False, separators=(',', ':'))
    open(os.path.join(OUT, 'lg', '%02d.js' % i), 'w', encoding='utf-8').write('window.SCORER_SEED_G=' + js + ';\n')
    W = {}
    for h, hs, as_, a, q in results:
        W.setdefault(h, [0, 0]); W.setdefault(a, [0, 0])
        W[h][0 if hs > as_ else 1] += 1; W[a][0 if as_ > hs else 1] += 1
    best = max(W.items(), key=lambda x: x[1][0])
    summary.append((i, ln, len(games), len(js), best[0], '%d-%d' % tuple(best[1]), sum(1 for r in results if r[4] > 4)))
common = {'leagues': leagues, 'teams': teams, 'order': LEAGUES}
open(os.path.join(OUT, 'seed-common.js'), 'w', encoding='utf-8').write(
    'window.SCORER_SEED_ALL=' + json.dumps(common, ensure_ascii=False, separators=(',', ':')) + ';\n')
tot = 0
for s in summary:
    tot += s[3]
    print('%2d %-6s games=%d %.1fMB 冠軍 %s %s OT=%d' % (s[0], s[1], s[2], s[3] / 1e6, s[4], s[5], s[6]))
print('teams', len(teams), 'players', sum(len(t['roster']) for t in teams), 'total %.1fMB' % (tot / 1e6),
      'common %.2fMB' % (os.path.getsize(os.path.join(OUT, 'seed-common.js')) / 1e6))
names = [p['name'] for t in teams for p in t['roster']]
print('unique player names', len(set(names)), 'unique team names', len({t['name'] for t in teams}))
