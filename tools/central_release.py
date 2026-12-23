"""Initial-state checks and non-intervening receptor geometry for the combined chamber."""
from pathlib import Path
from collections import Counter
from statistics import mean
import json,math
from exchange_report import row,table,checked,root
dest=root/'results/unified/central'
def load(name):return json.loads((dest/(name+'.json')).read_text())
def initial(s):
 records=load('releases')
 assert len(records)==len(set(t['key']for t in records))==49
 animals=[q for r in records for q in r['rows']]
 assert len(animals)==67
 assert sum(r['ticks']for r in records)==804
 assert all(t['shared']==(t['sex']=='M') for t in animals)
 n=Counter(t['sex']for t in animals)
 s+=['# 多感官中枢与活动身体','',
 '[实验约定](../../../central/PLAN.md) · [49 个初态记录](releases.json) · [实际液面距离](gap.json) · [感毛注册比较](shafts.json) · [唇瓣两轴](../bristle/README.md)','',
 '## 初态和时钟','',
 f"49 个初态共记录到 {n['M']} 个雄性和 {n['F']} 个雌性成虫实例。雄体把视网膜、同伴气味与接触、体表感觉、足端甜味、唇瓣糖味、水味和机械输入放进同一套积分器。雌体仅用这个雄性标本替代中枢味觉，另保留原来的雌性社交和产卵通路。运动、姿态、记忆、节律及内分泌仍含局部模型。",'',
 '这八个较长的初态各看 800 ms，其他初态只检查前四帧。没有成虫时一帧可推进到下一次发育事件。记录核查每只成虫的神经时钟、身体计步及神经状态隔离。回看时神经时钟没有重复推进。短窗没有足够观察时间来估计长期行为频率。下表为每个初态第一只个体的结果。感器和运动端脉冲按原图中相应类别统计，包括与口器无关的神经元。','',
 *table('初态','帧数','成虫','个体','神经步','感器','运动端','足甜 LgAG2','唇糖','水 LB3a','MN9','MN7','食物 nL','水 nL')]
 for r in records:
  assert r['ticks']in (4,80)
  if not r['rows']:
   s.append(row(r['key'],r['ticks'],0,*['—']*11))
   continue
  a=r['rows'][0]
  c=Counter(a['groups'])
  s.append(row(r['key'],r['ticks'],len(r['rows']),a['sex'],a['steps']*100,a['sensory'],a['motor'],c['LgAG2'],c['LB3b']+c['LB3c'],c['LB3a'],c['MN9'],c['MN7'],f"{a['food']:.5f}",f"{a['water']:.5f}"))
 s+=['','## 差多少才能碰到','',
 '八个液滴初态均重新走满 800 ms，每 10 ms 测量一次液滴球面到两侧网格所有 240 个三角形的最小有符号距离。完整球体还覆盖地面下方，此距离是实际间隙的下界。负值表示球面以内，取液仍要复核实际液面和朝向。下表的时间按刺激采样时刻记，右栏按接触的帧数记。身体日志按步末记，因此首帧触唇日志会比采样晚 10 ms。','',
 *table('条件','左 µm','右 µm','左最近 ms','右最近 ms','左触唇帧','右触唇帧','早期结果吻合帧')]
 gaps=load('gap')
 assert len(gaps)==8
 for t in gaps:
  earlier=next(r for r in records if r['key']==t['key'])
  assert t['digest']==earlier['frames'] and t['prefix']==earlier['ticks']
  a,b=t['dist']
  assert len(t['frames'])==80
  s.append(row(t['key'],*[f"{p['best']:.2f}"for p in [a,b]],a['ms'],b['ms'],a['skin'],b['skin'],t['prefix']))
 s+=['','0.5 µL 糖滴的第一次接近，神经图里 LgAG2 在步末 330 ms 已有放电。两瓣最近时均未接触。0.6 µL 水滴则在两侧各有四帧接触，却没有触发相同的饮水动作。前者需要查接触几何和足部输入，后者还要追查接触持续时间及下游动作。']
def shafts(s):
 detail=load('shafts')
 paper=json.loads((root/'results/unified/bristle/hairs.json').read_text())
 gaps=load('gap')
 s+=['','## 感毛的位置是否够得着','',
 f"[Hiroi 等图 1 和图 2](https://doi.org/10.2108/zsj.19.1009)给出每个唇瓣 31 个发丝状味觉感器的示意排列。两幅扫描电镜中的 L 型例子投影约 {paper['figure1']['L']['um']:.2f} µm，S 型例子约 {paper['figure1']['S']['um']:.2f} µm。它们不是每只果蝇的固定长度。I 型单独处理。[量取记录](../bristle/hairs.json)保留原图位置、比例尺和毛干标记。",'',
 '在同一批动态轨迹上复核两套坐标、三个倾角和三种 I 型长度处理，共 18 个方案。先问是否有毛根离液面足够近，再看按自身姿态放置的末端是否真的处于液滴内。下表的“能到”计满足距离必要条件的方案数，“实际交点”只计末端位于液体内且在地面以上的方案。总数是几何条件，不是独立动物。此对照不将推算出的毛尖信号送回身体。','',
 *table('条件','方案','能到','实际交点','末端最近间隙 µm','最早有交点 ms','有交点的最多帧数')]
 for r,g in zip(detail,gaps,strict=True):
  assert r['key']==g['key'] and r['digest']==g['digest']
  c=r['contacts']
  assert len(c)==18
  times=[v[0]for t in c for v in t['touch']]
  eligible=sum(any(any(p['possible'])for p in t['perSide'])for t in c)
  actual=sum(bool(t['touch']) for t in c)
  assert actual<=eligible
  close=min(p['nearest']for t in c for p in t['perSide'])
  s.append(row(r['key'],len(c),eligible,actual,f'{close:.2f}',min(times)if times else '—',max(len(t['touch'])for t in c)))
 s+=['','整张网格离液面近，不能推断一根足够长的感毛刚好长在最近点。半微升糖滴里，十八种方案均无末端接触。0.6 µL 水滴里，十八种方案都有末端接触。图示的根部、雄性连接组和模拟身体来自不同材料，尚没有逐根的解剖配准真值。','',
 '[感毛与神经对应的限制](../../../bristle/HAIRS.md)。只要发生末端接触，感器就可能得到刺激。液体转移依旧要求真实唇瓣接触。']
def main():
 s=[];initial(s);shafts(s)
 s+=['','## 复核','','`node central/check.mjs --check --all` 复算初始状态和回放，`node central/clearance.mjs --check` 复算八场间隙。`python3 tools/bristle_lengths.py --check`、`python3 tools/bristle_sites.py --check` 和 `node central/hairs.mjs --check --all` 复核感毛外形与接触。末端独立性用 `node bristle/tip-check.mjs`。汇总用 `python3 tools/central_release.py --check`。']
 checked(dest/'COMMON.md','\n'.join(s)+'\n')
 print('initial records and shafts',len(s))
if __name__=='__main__':main()
