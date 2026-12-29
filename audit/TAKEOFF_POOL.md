# 同一侧只有一个跳肌运动神经元

## 15AW 冻结观察

审计 2017770 的原始输出。以下实验都从初态自然运行，观察器不能写入神经、行动或场地。时刻按 10 ms 步末计。首个高度大于零的时刻与持续飞行判据分开报告。

- [无食物且能量低](../results/audit/phase15aw_exploratoryCurrent.json)的 60 秒，前 4 秒 TTMn 沉默。共 11 帧非零，只有左侧达到阈上，最高 0.966，零飞行。[按真实左右足和肌肉重放前 20 秒](../results/audit/phase15aw_depletedForce.json)，16.90 秒左 TTMn 活动，16.91 秒肌肉收缩，左中足离地 0.443 mm，传给地面零冲量，飞行肌运动单元零放电。另一组[普通初态无食物](../results/audit/phase15aw_independentCurrent.json)60 秒未出现 TTMn 活动。
- [快速逼近](../results/audit/phase15aw_escapeForce.json)在 180 ms 出现首个飞行肌放电，370 ms 离地，560 ms 达到飞行检测条件。左跳肌 690 ms 才收缩，此时离地，足端高 1.182 mm。两套 GFC2 的峰值分别为 0.04492、0.77927。[静止圆盘](../results/audit/phase15aw_darkCurrent.json)无此反应。文件标签 darkCurrent 沿用实验文件名，条件实际是 loomStill。
- [逼近对照通过](../results/audit/phase15aw_disk.json)仍不足以证明走通蹬地或主动起飞。[4 秒启动实验失败](../results/audit/phase15aw_launch.json)，保留原 motorsDown 判据。两个不同版本的记录不得拼接。

## 下一轮预先规定的检查

1. 复用已有 MaleCNS 编号。AN19B001、GFC2 和 TTMn 仅各有一套活性。校验 373、63、18 个上行或外周接触，及 GFC2 到 TTMn 的 481 个接触只进入一次。检查同一 GFC2 的其他投射和实际腿运动池。对保留的旧路径单列同初态重放，不能因有新机制而掩盖既有回归。
2. 双侧分开检查 TTMn、神经肌肉接头、钙、收缩、足端是否触地、质心受力。离地时可以收缩，严禁施加地面冲量。切断 TTMn 时仍须允许纯翼力离地。对断开感觉输入、上行、GFC2、TTMn、肌肉和翼动力分别报告。
3. 原样运行视觉逼近、静止、撤离、低能量和常规无食物。试验包括无逼近背景和原 4 秒阴性，严禁按场景赋予动作或降低阈值。检查开场承重是否足以引起非特异性弹跳，若有则记录并检验电流来源。记录重放、断路恢复及整合生活。一次收缩或短时弹起不算飞行。
4. [Cheong 等图 19–20](https://pmc.ncbi.nlm.nih.gov/articles/PMC13384506/)支持不同下行、感觉及局部输入汇聚。GFC2 的电生理、部分候选腿感受器具体编码仍不明。[巨纤维电生理](https://pmc.ncbi.nlm.nih.gov/articles/PMC2946074/)中 TTM 对 4 ms 间隔的直接刺激仍可跟随。这不能确定自由行为时放电频率。10 ms 探针不得声称毫秒级精度。保留[等长测力](https://pubmed.ncbi.nlm.nih.gov/15339947/)的 8.2 ms 达峰作为近似，须披露性别、负荷和接触窗口假设。

在仓库根运行以下命令，D 为对应提交的干净源码目录，out 为新建空目录。环境可选对应提交的透明加速模块。

```bash
for trial in 'depleted 60' 'open 60' 'loomFast 1' 'loomStill 4'
do
  set -- $trial
  node audit/takeoff_current.mjs "$D" "$out/$1-current.json" "$1" "$2"
done
node audit/takeoff_force.mjs "$D" "$out/depleted-force.json" depleted 20
node audit/takeoff_force.mjs "$D" "$out/escape-force.json" loomFast 1
```

## 15AX 的失败与随后检验的假说

ab6e019 在同一 GFC2 膜上整合信号，取消了肌肉里第二套上行及跳跃投射。按新局部截取的每细胞平均 69.8 个接触缩放，结果是静止目标下前 4 秒竟有 [67 与 58 次收缩](../results/audit/phase15ax_background.json)，正常生活开场也有 [62 与 50 次](../results/audit/phase15ax_normal.json)。只断中腿 tarsal 输入降为 5 与 5，两类中腿感觉一起断也是 5 与 5，另加上行输入阻断才降至零。只断上行仍有 72 与 69 次。断 GFC2 或切断神经肌肉接头均消除收缩。旧版回接快速逼近的逐帧摘要与 2017770 完全相同。独立启动测试通过也不能抵消静止对照失败。本版本不得用于公开展示。

按 Furuya 等 [图 8](https://engineering.purdue.edu/oxidemems/conferences/mems2016/PDFs/Papers/044_0256.pdf#page=3) 单次双腿测力板记录，[自动读数](../tools/jump_force.py)在阴影窗宽 7.612 ms 下积分得到 266.99 µN·ms，窗口各端改变两个像素和三种颜色阈值的 27 组为 256.61–272.59。它包括原本的支撑力，实际重力由身体物理统一扣除。等分给两侧，结合等长肌测量估得有效传递约 0.249。只在当步有负荷时用于质心方向的冲量，竖直分量随姿势而变。等分、同一时间窗、力方向、每次阈上电位上升沿折算一个脉冲都是模型假设。该测量不能说明何时应该起飞。

下一版独立检验每细胞实际总突触负荷、GFC2 回返以及 IN13A022 的增量。完整负荷只参与电流归一化，不更新未建模细胞。特设 axLocalLoad 回接 15AX，twoJumpPools 回接 15AW，分开切断 IN13A022 和 GFC2 间回返，并保留静止、近迫、生活及低能量环境的结果。不能拿消除非特异弹跳当作恢复自主飞行。

## 15AY · 同一膜、不同时间窗

实验模型 de4a144。执行 [提取程序](../tools/build_takeoff.py) 复核 MaleCNS v1 原始索引与有向突触数。只有 8 枚 IN13A022 是新增的动态细胞，10 枚 GFC2 和两枚 TTMn 使用已在飞行模块中的膜。中腿旋转肌输出回到正在行走的同 12 枚运动神经元。新增 863 对解剖连接，包括 1089 个 GFC2 内部接触、IN13A022 到 GFC2 的 1543 个和到 TTMn 的 987 个。8 个细胞均为 GABA 预测。未知或单胺不分配新增的快速电流。接触数、递质类别和实际电导是三个不同测量层级。

对每个 GFC2，原下行电流按既有换算保留。额外正负电流的分子按各个来源的活动乘有符号接触数累加，分母增加相应开放量，参照负荷是该细胞全部输入的接触总数。10 枚合计 29238 个接触，只参与归一化的突触没有活动。IN13A022 的分母同样来自该细胞的输入总量。把 IN13A022 的抑制电流加入 TTMn 化学输入后再接电突触和原来的 0.34 归一化阈值。该阈值、传递比例、收敛时间常数和缺失的感觉类型均未实测。翼应变及步态感觉仍是分组代理。输出不读取房间、目的地或飞行判据。

| 原始试验 | 结果与反例 |
|---|---|
| [快速逼近、静止和 11 个对照](../results/audit/phase15ay_convergence.json) | 4 秒静止零收缩。仅保留负荷校正并同时断 IN13A022 和回返亦为零。快速逼近第 380 ms 离地，560 ms 计入飞行，至 2 秒最高 5.784 mm。切断翼肌不飞，切 TTMn 仍飞。 |
| [同一低能量初态 22 秒](../results/audit/phase15ay_hunger.json) | 两侧各一次，只有左侧传力，竖直速度增量 80.61 mm/s，最高 0.239 mm。去除 IN13A022 后 0.237 mm，去回返后 0.238 mm，断 TTMn 为零。均未持续飞行。 |
| [正常能量无食物 60 秒](../results/audit/phase15ay_open.json) | 无跳肌事件，也无飞行。 |
| [短启动实验](../results/audit/phase15ay_launch.json) 与 [圆盘实验](../results/audit/phase15ay_disk.json) | 原 4 秒 motorsDown 仍失败。21 臂圆盘测定通过。互不抵销。 |
| [回接 AX](../results/audit/phase15ay_reconnect.json) 与 [回接 AW](../results/audit/phase15ay_older.json) | 前者重现静止误跳，后者重现逼近起飞，摘要与对应版本相同。 |

[动力肌实测](../results/audit/phase15ay_ifmControl.json)的浮点电流来自模型。低能量下 DLM 800890 峰值 108.77 pA，DVM 800056 峰值 111.67 pA。最长连续不低于 108.75 pA 的窗口分别为 10、60 ms。断开房间，按各自峰值给同一组膜模型施加恒定电流，两个条件首个动作电位分别为 310 和 123 ms。DVM 借用了 DLM 的膜。108.75 pA 是[Hürkey 等补表 4](https://doi.org/10.1038/s41586-023-06099-0)中的模型工作点，不能用作活体硬阈值。恒流试验也不能给出自然脉冲所需的最小时间。[快速逼近](../results/audit/phase15ay_ifmEscape.json)2 秒内两组分别发放 184、178 次，[静止](../results/audit/phase15ay_ifmStill.json)和[普通无食物](../results/audit/phase15ay_ifmQuiet.json)均为零。

从主仓库使用独立干净目录 D 和空目录 out。导出校验需要本机原始研究数据目录，运行已导出的模型无需重建原始矩阵。

```bash
python tools/build_takeoff.py --check
python tools/jump_force.py --fetch
node --test audit/takeoff_pool.test.mjs
node --expose-gc audit/ttm_convergence.mjs "$D" "$out/convergence.json" brief
node --expose-gc audit/ttm_convergence.mjs "$D" "$out/hunger.json" hunger
node audit/takeoff_force.mjs "$D" "$out/reconnect.json" loomStill 4 axLocalLoad
node audit/takeoff_force.mjs "$D" "$out/older.json" loomFast 1 twoJumpPools
node audit/ifm_input.mjs "$D" "$out/ifmControl.json" depleted 22
node audit/ifm_input.mjs "$D" "$out/ifmEscape.json" loomFast 2
node audit/ifm_input.mjs "$D" "$out/ifmStill.json" loomStill 4
node audit/ifm_input.mjs "$D" "$out/ifmQuiet.json" open 30
node audit/animal_inventory.mjs results/audit/survival-phase15/{p-10800s,at-900s,at-1800s,at-2700s,at-3600s,aw-900s,ay-36s,ay-72s,ay-180s}
```

## 15AZ · 非巨纤维输入和中足触地

32ef540 新接入了已有局部神经元的 2320 对化学投射。两枚 PSI 先前的化学输入限于 GF 的 16 个接触，另有电耦合近似。新接入 6236 个接触。12 枚抬翼通路中继新接入 13127 个。对无快速递质依据的连接保留解剖计数，新增快电流为零。原 1515 对投射不重复。[图 20](https://pmc.ncbi.nlm.nih.gov/articles/PMC13384506/)提出感觉输入和局部协同的可能作用，并未测量这些连接的转换增益。

[低能量 22 秒](../results/audit/phase15az_hunger.json)的左跳肌 16.90 秒收缩，与 AY 同时。左足高出 0.371 mm，不传力。去除额外抬翼投射可恢复 [0.239 mm 短跳](../results/audit/phase15az_ifmNoRaise.json)，只去除额外 [PSI 输入](../results/audit/phase15az_ifmNoPSI.json)未恢复。两组均没有飞行肌放电。[完全回接 AY](../results/audit/phase15az_ifmPrev.json)的摘要与 AY 相同。[延长至 60 秒](../results/audit/phase15az_depleted60.json)出现第二次收缩及一次承重，仍未飞行。静止、逼近及切断可区分。[4 秒启动](../results/audit/phase15az_launch.json)仍未通过。

[气流对照](../results/audit/phase15az_puff.json)采用[系留实验图 3](https://pmc.ncbi.nlm.nih.gov/articles/PMC5555410/)的 500 ms 风脉冲。速度 100 与 300 mm/s 属房间现有范围，原论文未给出触角局部速度，均匀风场也不等同喷口。固定胸部前后的肌肉和传感器照常运行，脚不承重，不将固定高度计入飞行。JO 风感有响应，切断 JO 风感前后所记录的启动、翼肌和身体完全一致。与无风比较时另有非神经气流效应，不能拿有风与无风的差充当 JO 因果。无翅肌放电，阴性保留。首个空白试验把负零作为预期风速，断言报错，改正刺激生成的零值后用原断言重跑了全部组。

```bash
python tools/build_psi.py --check
node --test audit/psi_inputs.test.mjs
node audit/air_pulse.mjs "$D" "$out/puff.json" free
node audit/ifm_input.mjs "$D" "$out/ifmNoRaise.json" depleted 22 noAdditionalRaise
node audit/ifm_input.mjs "$D" "$out/ifmNoPSI.json" depleted 22 noAdditionalPSI
node audit/ifm_input.mjs "$D" "$out/ifmPrev.json" depleted 22 noPSIInputs
```
