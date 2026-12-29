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
