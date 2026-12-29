# 中足传力、前足伸展与着陆

## 身体和肌肉

[跳肌解剖](https://pubmed.ncbi.nlm.nih.gov/8486998/)区分中胸跳肌和使股胫关节伸展的独立肌肉。此前左右跳肌共用一个显示量，两侧都给胫节加正角度。满幅时静止姿势的足端反而升高约 0.88 mm。248bfb4 后，跳肌只改变同侧股节角度。两侧单独钙响应和关节约束用于观察室与足垫接触几何。肌肉活性是计算值。没有直接量到真实果蝇的跳肌活动。

用[测力板原始曲线图 8](https://engineering.purdue.edu/oxidemems/conferences/mems2016/PDFs/Papers/044_0256.pdf#page=3)对净竖直力做两次积分，在 0.98462147 mg、静止起步、忽略气动力下得到 0.424 mm 的近似位移。按固定髋部时的[姿势反算](../tools/femur_calibration.mjs)，左右股节等效峰值偏角为 0.2944 和 0.2939 rad。单条曲线、双侧对称与等效关节简化均有误差。10 ms 内的实际蹬地只按当步起点接触结算，未求解离地腿在一次肌肉抽动中途重新接触地面的时刻。

[姿势中继的原始数据](../motor/projections.json)有 24 个姿势细胞、255 个腿部运动前级和 381 个运动神经元。d68d729 将姿势到运动池 5927 个接触、两类旧着陆细胞到前级的 728 个及直达肌肉运动池的 1007 个接触引入正在步行的同一组膜。两次 5 ms 计算后，姿势由中足前后旋转肌拮抗输出计算，伸腿量来自胫节伸屈肌和前足跗节肌群。用已有 40 Hz 参考尺度换算归一化输入，实际放电频率、肌肉力矩、方向和步态到关节的映射仍有近似。行走转向、倒退解码仍有独立投射读出。没有按某个目标指定迈步时间或脚下位置。

## 31 个细胞的来源

[早期两组着陆神经元研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC7444277/)支持 DNp07、DNp10 的不同状态依赖。两者的章鱼胺调制和飞行反馈尚未被当前统一增益分别还原。[Liessem 等预印本](https://doi.org/10.64898/2025.12.13.693955)进一步提出七组候选，含求偶中也有活动的 aSP22。DNb05 的单独激活未能可靠诱发着陆样动作，DNg06 只采用组 19871。论文给出的运动前级分组实际可与本标本对上。

| MaleCNS 组 | 递质预测 | 七组下行的接触总数 |
|---|---|---:|
| 800073，IN12A001 | 乙酰胆碱 | 1552 |
| 800383，IN12A001 | 乙酰胆碱 | 1534 |
| 800898，IN12B018 | GABA | 1899 |
| 802944，IN12B018 | GABA | 2080 |
| 802751，IN12B018 | GABA | 1380 |

280ef8e 的[提取程序](../tools/build_landing_ensemble.py)按原始细胞 ID 提取 2 个 PS058、19 个下行和 10 个运动前级。七组分别是 DNp07、DNp10、DNp47、DNg79、DNb05、DNg06 组 19871 和 aSP22。10 个中继共接收 8445 个化学接触，已存在的 391 个翼肌中继输入与 475 个求偶输入不重复。每侧 aSP22 保留独立脉冲末梢。其余接收者在累加新电流前保留原受体的解剖总负荷，时间尺度为近似。雄性的 DNg79 40447 和 IN12A001 800073、800147 从共用求偶臂读取，旧接触按一次计算。雌性没有借用雄性 aSP22。雌蝇躯体仍含雄性标本的通用运动回路，无法称为同一雌性全身实测。

## 真实视觉输入与结果

上方暗盘首先靠近，第二盘从初始位置沿水平轨道靠近，始终位于箱外。以 900 ms 进行匹配，近、远两组的起始神经、身体和视野历史摘要完全一致。远停盘在 900 ms 后不再前进。干预组恰在两个轨道分开时才断路。终点为身体坐标系中两前足最靠前的接触垫平均位置，取后段峰值，减去此前 200 ms 均值。

- [亮盘](../results/audit/phase15bd_matchBright.json)近停前伸 0.10514 mm、远停 0.00322 mm，差约 0.102 mm。LPLC4 增加 85 个模型脉冲。断 LPLC4 后差值下降 0.02165 mm，断新增腿部输出下降 0.02012 mm。去掉 PS058 新输出仅改变约 0.00000025 mm。不能仅凭 PS058 和 DNp47 有信号就把伸腿归给这一支。各个断路效应不具有可加性。
- [暗盘](../results/audit/phase15bd_matchDark.json)近停前伸 0.00672 mm、远停 0.00322 mm，第二次靠近未产生新的 LPLC4 放电。关掉这组视觉细胞不改变此处前伸差值。两个方向都没有观察到着地。
- [三档半径速度比](../results/audit/phase15bd_pairedSpeeds.json)为 20、40 和 80 ms，亮盘第二次靠近分别新增 100、85、54 个脉冲，暗盘均为零。亮度 0 和 2 是相对辐亮度，不能当成自然条件下同等对比度。第二次输入时姿势和前一个盘仍会影响所见。
- [延长到 5 秒](../results/audit/phase15bd_landing5.json)的暗盘组未重新接地。该文件的 allPassed 仅代表原结构、断路和重放检查通过，行为终点见 outcome。两个匹配文件已将实际接地列入验收，因此均未整体通过。没有把前足前伸或短暂离地计为完整的着陆复飞。

## 复现

从仓库根执行。D 指向干净的 280ef8e 源码目录，out 为空目录。重建原始矩阵需要本地 MaleCNS 和注释文件。受试动物仅接收场景信号，单元测试不计为自由行为。带阴性行为结果的命令正常写完文件后返回 1。

```bash
python tools/jump_force.py --fetch
node tools/femur_calibration.mjs --check
python tools/build_landing_ensemble.py --check
node --test audit/femur.test.mjs audit/leg_posture.test.mjs audit/landing_ensemble.test.mjs
node --expose-gc audit/landing_legs.mjs "$D" "$out/landing5.json" extended
node --expose-gc audit/landing_columns.mjs "$D" "$out/pairedSpeeds.json" pairedSpeeds
node --expose-gc audit/landing_matched.mjs "$D" "$out/matchBright.json" 2
node --expose-gc audit/landing_matched.mjs "$D" "$out/matchDark.json" 0
```
