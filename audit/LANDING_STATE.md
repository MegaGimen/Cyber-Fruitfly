# 着陆下行细胞在空中和地面接收什么信号

## 变更前先看动物

e43c4c8 的[原始试验](../results/audit/phase15bj_airborne.json)有静止圆盘、远离、快速和慢速逼近、前方视野及额外的三种第二圆盘。快速圆盘引发飞行，静止和远离没有。另[连续观察三十秒](../results/audit/phase15bj_rapidFree.json)，第一次通过飞行记录判据在第 0.56 秒。最高 21.88 mm，末帧仍为 21.56 mm。没有落地也没有再飞，不能称为复飞成功。第二个暗色圆盘引起的 DNp07 活动峰值比亮盘的低很多，当前输入的光度偏好值得检验。

旧着陆投射把进入 DNp07 和 DNp10 的视觉电流一起乘振翅幅值，足端和气流仍有其他输入。[原始光学路径](../motor/projections.json)中 LPLC4 直接进入 DNp07 左右的解剖接触合计 2264 个，进入 DNp10 仅 97 个。还需考虑已登记的 PS058 两跳投射。上述时序由神经系统和肌肉同步计算，没有为了试验设置自行起飞的时刻。

## 实验与模型边界

[Ache 等，2019，图 3](https://pmc.ncbi.nlm.nih.gov/articles/PMC7444277/#F3)在未飞、无视刺激时记录到极少的放电。视觉刺激下飞行状态会增强两者响应。图 3 的特定实验里，非飞行条件 DNp10 没有超过阈值的视反应。另一组[图 4](https://pmc.ncbi.nlm.nih.gov/articles/PMC7444277/#F4)的章鱼胺浴处理使非飞行的 DNp07 视反应提高，DNp10 组没有显著提高。DNp10 飞行期有约 3 mV 持续去极化，去掉触角、翅或平衡棒反馈仍保留。研究者认为可能有中枢的运动反馈，不知道是哪一组突触。风刺激对这两组神经元的效应与飞行背景也要区分。此处是成年雌性生理测量在雄性连接组同型细胞上的外推。

[Babski 等](https://pmc.ncbi.nlm.nih.gov/articles/PMC11064449/)的静息电生理记录主要针对下行的 VUMd、VPM1/2 和 VL1/2。图 5 的约 4.12 Hz 不可拿去当上行或脑内 VUMa4、VUMa6 的直接标定。MaleCNS 标注的 DNge138、149、152、150、DNg66 分别与这批 VUMd 的一部分吻合，DNd03 的快速递质还有谷氨酸标注。暂不改写这些细胞的快速传递符号。[飞行运动反馈研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC10939832/)支持飞行计划能够上行，也不能单凭这点指定响应神经元为 DNp10 或把所有反馈都当作兴奋。

## 分组方法与预先对照

1. 仅复用已在运转的细胞。对原有章鱼胺群、翅控制相关的 DNg02、DNa08、DNp31 和这两对着陆细胞提取同标本直接投射。保留不支持直接功能归属的方向。不能因 DNp10 收到较多章鱼胺相关解剖接触，就赋予与 DNp07 同等的药理效应。
2. 按图 4 的 1000°/s 移动条视刺激参考值定标。图中平均值、近似读图范围、神经发生部位与张力传递假设分别记录。只作用于接收的视觉输入。去极化与阈上发放分开，在没有视觉输入时不能由静息调制直接产生开腿或停翼命令。不能根据飞行记录、离地高度、足端载荷、动作需要或场景标签来设置神经活动。
3. 对相同的视觉输入，观察两组受器的不同敏感性。单独给章鱼胺、单独给中枢反馈、联合处理、双断、同侧失活、没有视觉输入、原振翅调制、撤去刺激以及复接都要测。分开对比原始视信号、调制后的信号、最终下行膜与肌肉和自由飞行时序。保留负结果，不按绕障或落地成功率调整神经参数。
4. 静止、反向、正前、慢逼近、快逼近以及成对明暗实验保留。复查新旧初态、摄入、自由相遇、成品 Worker 和恢复。新旧三个量不能混用。动作电位、归一化膜活动、肢体位移各有自己的测量方式。在中央控制与感受器未被确定时，不能宣称已找到唯一通路。

```bash
node audit/landing_drive.mjs "$treeE43c4c8" "$out/airborne.json" standard 240
node audit/landing_drive.mjs "$treeE43c4c8" "$out/rapidFree.json" rapid 3000
```

## 5fbf70a 的测试

[按实际编号提取的 34 对投射](../tools/build_landing_state.py)中，原有章鱼胺组到 DNp07 左右分别 8、6 个接触，驱动翅膀的神经到 DNp10 分别 11、14 个接触。其余包括反方向选择的 27 个章鱼胺相关接触和一个翅运动相关接触。因本次功能分解仅采纳有相应电生理方向的两类，后两项只留作记录。章鱼胺的具体作用部位、实时浓度以及哪一组运动细胞传递中枢反馈均未实证。

[读图参照](../thirst_circuit/landing_reference.json)记录坐标和图片校验值。文献章鱼胺浴为 1.6 mM、至少 20 分钟，不能把实验浓度当作体内浓度。新模型按原接触数占本次登记组的比例读取末端活动，用静息到浴处理的参考范围对 DNp07 的视输入作线性插值。DNp10 用静息到飞行的端点，估计背景去极化量和相对视响应。两者均为受器响应假设。不会因已飞行或处于特定高度而触发动作。没有把 DNp10 的去极化额外叠加到输出上。两种视觉输入分别覆盖直接和 PS058 渠道。触觉、气流、抑制等其他信号不乘这项增益。两种调制换掉的是共同的振翅乘数。上方飞行避让、取样和高度稳定仍有其他近似。

- [108 个测试](../results/audit/phase15bk_unit.txt)通过。[最初的隔离对照](../results/audit/phase15bk_initial_fixture.txt)把同一 PS058 的不同时间点当成条件对照，保留该失败。重新以同一初态比较 30 个连续样本后，单独改变振翅读数对该视投射没有影响。活体快速逼近后的中途恢复能保持一致。
- [八个初态](../results/audit/phase15bk_airborne.json)的[重新运行](../results/audit/phase15bk_replayAir.json)逐帧的视输入、下降投射和运动摘要相同。[恢复旧增益](../results/audit/phase15bk_oldFlight.json)的八组与 e43c4c8 完全一致。快速逼近仍在 0.56 秒确认飞行，静止、远离及慢速等对照没有飞起来。第二个亮盘在空中引起的 DNp07 活动峰值从旧约 0.088 降到 0.0133，[施加药理上界](../results/audit/phase15bk_landingBath.json)约 0.0432。DNp10 的等效去极化只达约 0.63 mV，明显弱于论文约 3 mV 的参照。刺激类别也不同，未作成功宣称。[自由 30 秒](../results/audit/phase15bk_rapidFree.json)最高 21.897 mm，末帧 21.559 mm，没有落地。
- [感觉干预](../results/audit/phase15bk_pad.json)首先用真实的扩张光学刺激启动飞行，第 2 秒对触足感受器加 1 秒输入。不施加承重，不修改刚体或翅肌，不把它登记为落地。与[早期的系留实验](../results/audit/phase15w_substrate.json)不同，此处没有写入起飞电流。[Kuo 等预印本](https://pmc.ncbi.nlm.nih.gov/articles/PMC13596260/)使用的 0.71 秒既包含停飞也要求折翼，不能从振幅单独证明成功。论文图 6B 使用 BANC 的六颗 Moonlander。MaleCNS 中只有五颗有明确注释。
- 六足刺激后前 100 ms 的 Moonlander 平均活动为 0.612，撤去刺激对应的对照为 0。接触后第 100–710 ms，背纵肌神经输入的均值从 1.100 降至 1.079，实际仍在振翅。[断开 Moonlander](../results/audit/phase15bk_padPaths.json)后该值回到 1.099。切断动力肌运动神经后，参考振幅仍要 740 ms 才首次降过 0.01。断开翼部感觉后，无足触和有足触均在约 800 ms 降过该界线。仅切除翼部到 AN19B001 的投射时，分别为 1040 和 1010 ms。两项干预都能在无足触时破坏飞行，不能作为着陆修复方法。详见[同初态干预](../results/audit/phase15bk_wingHold.json)。

```bash
python tools/build_landing_state.py --check
node audit/tarsal_pulse.mjs "$tree5fbf70a" "$out/pads.json" core
node audit/tarsal_pulse.mjs "$tree5fbf70a" "$out/paths.json" paths
node audit/tarsal_pulse.mjs "$tree5fbf70a" "$out/wing.json" wing
```
