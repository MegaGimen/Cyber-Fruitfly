"""Baseline across controls, including runs that became persistently overactive."""
from meniscus_recruitment import d,get
from exchange_report import row,table,checked
def tally(lines,rows,shared=False):
 lines.extend(table("处理","最终不同细胞","脉冲数","原 549 颗之外","末 100 ms","MN9","MN4a/b","MN7","取液 nL","实吞 nL"))
 terms={
 'core':'局部图','anatomy':'全图','loaded':'按传入衰减及耗竭','depletion':'仅耗竭','fanIn':'仅按传入衰减',
 'localLoaded':'局部图加两项','lip':'移除唇瓣糖输出','quiet9':'沉默 MN9','quiet4':'沉默 MN4a/b','noModulation':'无唇瓣 InR 调制',
 'GNG232':'移除 GNG232 输出','GNG241':'移除 GNG241 输出','Fdg':'移除 Fdg 输出','Roundup':'撤去 Roundup 到 MN9',
 'foot':'移除足部糖输出','events':'按事件输入','restore':'复接','loadedRestore':'两项复接',
 'shared':'共用中枢','blind':'关视觉'}
 for r in rows:
  t=r['t']
  q=t['q'];n=q['n']
  assert t['spikes']==n['pulse']
  assert q['account']['maxError']<1e-5 and q['ms']==(1300 if shared else 4500)
  assert not q['bad'] and not q['surfaces']['frames'].get('any')
  assert t['first'] is not None
  if r['arm']=='restore':assert t==rows[0 if shared else 1]['t']
  if r['arm']=='loadedRestore':assert t==rows[2]['t']
  lines.append(row(terms[r['arm']],t['distinct'],t['spikes'],t['outside'],t['tail'],n['MN9'],n['MN4a']+n['MN4b'],n['MN7'],f"{q['account']['subjects'][0]['drawn']:.6f}",f"{q['intake']:.6f}"))
def main():
 v=get("whole")
 assert len(v)==18
 assert all(t['t']['current']==v[0]['t']['current']for t in v)
 original=v[1]['t']
 assert original['spikes']==get('recurrent')['outside']['total']
 s=['# 从小图到完整连接组','',
 '[单步电位分解和两套感器电流交换](RECRUITMENT.md) · [18 个自由体条件](whole.json) · [输入测量](../sap/NETWORK.md)','',
 '0.5 µL 糖滴，雄性初始储备 0.32，距中心 3 mm。每次从相同的物理初态释放，运行 4.5 秒。相同检查包括所有感器上的初次输入、摄入收支、没有头胸重叠和原条件复接。感器由实际身体产生。开始运动后各组仍会改变自身接触和下一步的电流。','',
 '这里研究的是甜味对口器运动的作用。完整图是 165,122 颗 MaleCNS 细胞，另有四个已经划开的局部树突计算单元。肌肉侧采用原来 MN6、MN7、MN8 的合并读出，不能与[后续的分轴实验](../bristle/README.md)合并统计。只有“局部图”及“局部图加两项”使用 549 颗的子图。所有投射均保留下载时的突触计数。','',
 '按总传入的衰减为 2000 除以 2000 加该接收细胞的全部传入接触数。短时耗竭沿用每次消耗 0.15、恢复时间 140 ms 的假设。其余全图条件不加这两项。直接沉默神经元与只移除其输出分开。不同细胞数按模拟器累计活跃索引计数。','']
 tally(s,v)
 f=next(t['t']for t in v if t['arm']=='Fdg')
 s+=['',f"局部图中的摄入量是 {v[0]['t']['q']['intake']:.5f} nL。全图保留所有其他细胞时，抽入 {original['q']['account']['subjects'][0]['drawn']:.5f} nL，未吞下。末次味觉输入后仍有 {original['after']:,} 次发放。移除 Fdg 的输出后，共 {f['spikes']:,} 次发放，其中 MN7 发放 {f['q']['n']['MN7']} 次，但首次出现已经是 {f['q']['first']['MN7']} ms。液体摄入不能通过累计发放判断。",'',
 '在这一例中，按总传入衰减使 MN9 完全沉默，无衰减的连接图又有明显持续活动。部分断路后的吞咽伴随更强的持续发放。不能据此把删掉某个中继当作生理修复。']
 if (d/'common.json').is_file():
  r=get('common')
  assert len(r)==6
  s+=['','## 在同一个时钟上会聚','',
   '[六个 1.3 秒的补充条件](common.json)把这只雄蝇本来会接收的光感受器、触觉、同伴化学输入和味觉绑定到同一组细胞。仍有总传入衰减和短期耗竭。场景是独处，程序不为它制造同伴。没有使用后来的两轴口器。','']
  tally(s,r,True)
  s+=['','在相同时间范围内，关掉视觉大幅减少全图脉冲。不能把剩余活动直接看成运动意图。每个身体步 10 ms 共积分 100 次，不为味觉或视觉重复走时。']
 s+=['','## 复核','','`node meniscus/full.mjs --check --all` 和 `node meniscus/full.mjs --shared --check --all` 复算原始记录。用 `python3 tools/meniscus_full.py --check` 重建汇总。']
 checked(d/'WHOLE.md','\n'.join(s)+'\n')
 print('table rows',len(s))
if __name__=='__main__':main()
