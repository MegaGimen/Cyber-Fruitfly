# 甘味和水味到口器的细胞身份复核

## 需要更正的归因

用原始 MaleCNS v1 文件 annotations.feather 的 type 和 synonyms 字段，按整数 bodyId 对照[公开单元 ANXXX462a](https://reiserlab.org/celltype-explorer-drosophila-male-cns/types/ANXXX462a.html)和 [GNG228](https://reiserlab.org/celltype-explorer-drosophila-male-cns/types/GNG228.html)，并核对 [Tastekin 等图 6G、I、J](https://doi.org/10.1016/j.cell.2026.08.016)及[剑桥作者稿](https://www.repository.cam.ac.uk/bitstreams/083e8179-a073-4ab3-8f32-68391534ff49/download#page=41)。

|用途|类型|MaleCNS bodyId|同型注释|
|---|---|---|---|
|Clavicle|ANXXX462a|19480、514625|AN_GNG_30|
|Quasimodo|GNG042|15321、15734|CB0118|
|旧版被误称为 Clavicle 的细胞|GNG228|17079、25992|CB0501|
|并行上行输入|ANXXX462b|526948、558926|AN_GNG_21|
|Sternum|GNG585|10961、12402、13611|CB0051|
|Roundtree|GNG120|10881、513162|CB0493|
|Roundup|GNG108|26764、523040|CB0553|

旧版的 Clavicle 开关、clavicleActivity 和 noClavicle 实际指向 GNG228。旧断路结果与历史数据保留，不能用来证明 ANXXX462a 的必要性。Shiu 等在[另一份脑标本](https://pmc.ncbi.nlm.nih.gov/articles/PMC9292995/)中报告的 Clavicle 根 ID 是 720575940620111024，不用它替换任何雄性神经元。同一标本旧图中已经包含 ANXXX462b，不得将两者合并。

## 当前反例

[0a2ad81 的局部回路](../results/audit/phase15bm_Pfirst.json)在 10 秒水池试验 190 ms 首次吞入、1490 ms 末次吞入，10.91954 nL。停下前仅发生 1340 ms 唇触。[同版成品测试](../results/audit/phase15bn_worker.json)通过 63 项启动，未达到水池大于 30 nL 的旧标准。[逐帧回放](../results/audit/phase15bn_browser.json)未检出显示错误。保留该失败和阈值，未替换公开页。

[只恢复原足频](../results/audit/phase15bm_Pequal.json)10.95 nL，[改为对称恢复](../results/audit/phase15bm_Prapid.json)10.92 nL，[即时恢复](../results/audit/phase15bm_Pinstant.json)66.24 nL，[旧接触模型](../results/audit/phase15bm_Pformer.json)68.73 nL。先前证据表明抬脚瞬间完全恢复会导致持续重复首触。不能为了通过水池场景恢复该机制。[去足输入](../results/audit/phase15bm_PnoFront.json)没有唇触，[去唇部输入](../results/audit/phase15bm_PnoLip.json)吞入 8.02 nL。足端水受器的具体投射仍未识别，不能把整条通路标作实测。

## 在接通前约定

1. 按图 6 分别登记 Quasimodo 经 GNG015 到 MN9、MN4a 及经 Puddle 候选 GNG017 到 MN8 的去抑制通路。再登记 Clavicle 经 Sternum、Roundup、Roundtree、GNG472 等到相应运动单元的兴奋通路。一律使用本地连接文件的数字。原文是通路预测，不能把图中的路径直接写成兴奋或动作。受抑制的神经元自身如果没有活动，去抑制就不会产生效果。不能给它临时加基础放电使结果为正。
2. 既有 GNG108 不复制。aSP22 已通过 GNG120 联系口器，保留同一份神经活动并检查求偶和进食对它的输入。MN8 接收者沿用同标本的口器力学组件。未登记的化学物质不驱动 LB3d。不把两种脑标本的神经编号直接相连。
3. 另考察同一雄性脑中的 PhG3、PhG4 和 PhG1a/b 候选咽部反馈。[图 3E 和 S14D](https://doi.org/10.1016/j.cell.2026.08.016)支持分子身份假设和到嗉囊肌肉的多跳联系，不能保证会延长饮水。咽腔内有液体才有相应传入。持续进食的结果必须来自动态交互。
4. 核对分开断开真正的 Clavicle、Quasimodo、GNG228、Sternum、两级候选抑制中继和咽部传入。比较按名称和按 bodyId 切断、没有入口液体、只恢复旧接线、全复接。保留水池、小滴、糖滴、实物位置、吞咽和过量摄入、同一初态下的神经与运动。维持原 30 nL 和 0.3 nL 判据，不能改时间窗、足端恢复常数或放大感受器来迎合结果。

## c938580 的校正与实测

[生成器](../tools/build_oral_motifs.py)按标本的原始行重建，图 6 的 14 组相连关系都能找到，只有 5 组接触数完全一致。维持本标本的数目。补入 15 个中继和 10 个咽部感觉细胞，共 1106 个局部图节点。GNG120 与求偶共用膜状态，GNG108 和 MN8 复用已有节点。GNG017 与 Puddle 的对应仍是假设。口内液量和成分共同驱动候选咽部输入。两个标本的结果只通过物理量衔接。

- 10 秒[水池](../results/audit/phase15bo_waterlive.json)摄入 10.9391 nL，[只保留原路径](../results/audit/phase15bo_waterprevious.json)为 10.9195。[静默真正的 Clavicle](../results/audit/phase15bo_waterclavicle.json)和[静默 Quasimodo](../results/audit/phase15bo_waterquasi.json)几乎没有影响。[静默 GNG228](../results/audit/phase15bo_wateroldTarget.json)、[静默 LB3a](../results/audit/phase15bo_waternoLB.json)均为零。这仅是本模型这一情境的必要性结果。
- [小水滴](../results/audit/phase15bo_dropSipm.json)9.9194 nL，[糖滴](../results/audit/phase15bo_dropHalfm.json)105.262 nL。断开口器与复接对照见[断路表](../results/audit/phase15bo_lesion.json)。[另行跟随同一输入的脉冲膜](../results/audit/phase15bo_tracepool.json)没有连回执行端，不构成功能证据。
- 原地保存正常生活第 [72 秒](../results/audit/phase15bo_meal72.json)和[180 秒](../results/audit/phase15bo_meal180.json)的全部状态，每个对照分别续跑 1.4 秒。两次从盘中取液 9.245、3.747 nL，屏蔽足和唇味觉后 8.386、3.748，单切雄性咽部输入后 5.869、3.754，静默 Roundup 后 0、0.093。移走食物后不再取液，口内残余水分仍会被吞下 0.878、0.434 nL，期末 MN9 均接近零。撤去全部味觉且保留液体时，仍可短暂取液 1.080、0.432 nL，期末 MN9 接近零。体内容量限制已影响后一次测量。这个试验能排除特定情况下撤盘后继续维持高兴奋的解释，未显示进食因饱足而停止。

下列命令在交付目录执行，D 指向干净的 c938580 工作树，输出必须是新文件。检查点属于同一版本。
```sh
python tools/build_oral_motifs.py --check
node audit/crop_assay.mjs "$D" /tmp/oral-pool.json pool 10
node audit/oral_flux.mjs "$D" /tmp/oral-trace.json pool 300
node audit/wet_plateau.mjs "$D" /tmp/oral-72.json results/audit/survival-phase15/bo-72s 140 oral
node audit/wet_plateau.mjs "$D" /tmp/oral-180.json results/audit/survival-phase15/bo-180s 140 oral
node audit/animal_inventory.mjs results/audit/survival-phase15/bo-180s
```
