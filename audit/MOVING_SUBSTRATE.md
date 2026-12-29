# 自由飞行中的物理接触

## 事前条件

[Kuo 等的预印本](https://pmc.ncbi.nlm.nih.gov/articles/PMC13596260/)把机械平台移动到系留雌蝇的一条腿附近，3 秒时到达目标位，停留 1 秒再退回。固定胸部的实验不要求腿实际支撑身体重量。在这个模型中另比较自由运动的情况。不能把以下机械试验当成原实验的精确重复。

飞行刺激仍为同一个真实运动的视野外圆盘。先前改变静态上界的实验中，38 mm 条件下起飞，3、6、12 mm 条件未起飞。所有条件如实保留。另将透明的水平支撑面从下方移近，在实验开始后 2 至 3 秒内平滑升起，3 至 4 秒保持，4 至 5 秒平滑回落。用 38 mm 高的空间，主要条件为上抬一半高度。对照包括不移动、6、12、25 mm，静止圆盘、雌蝇、触觉或上行输入切断。振幅、位置、探头大小和速度是模拟装置的假设。只有时序参考文献。按相同起点和未更改的前两秒轨迹复核，不读运动输出决定何时触地。

- 每个积分子步计算表面的位移、相对速度、既有弹簧阻尼作用和非穿透反力。表面可以推但不能吸附。只有真实作用力流向身体。流场的近地计算使用相对高度，其他光学条件不改。
- 身体下方的几何高度、压缩反应、足部信号、躯干速度、翼振、动力肌脉冲、气动力和离地分别采样。保留压力测量＋神经响应和机械接触本身的区别。
- 由平台推动产生的高度或触碰后抬起不能直接算作自主再起飞。另报支撑后出现连续停振、其后新产生的气动飞行计数、以及能否证实折翼。没有观测就留空。平台不会发出收腿、停飞、转向或再启动命令。

## 8a7a34b 的结果

[同一初态的 19 mm 条件](../results/audit/phase15bz_height19.json)从真实逼近刺激开始，500 ms 确认空中运动。2720 ms 最先有接触反力，270 ms 中累计垂直支撑冲量折合速度约 399.8 mm/s。2990 ms 失去支撑，在此之前没有停振，平台当时仍在运动。3150 ms 原有离地计数变为两次。不能把这个计数当作停稳后再次起飞。[重复](../results/audit/phase15bz_repeat.json)完全复现。

[平台为 6 mm](../results/audit/phase15bz_height6.json)和 [12 mm](../results/audit/phase15bz_height12.json)都未追上身体。[25 mm](../results/audit/phase15bz_height25.json)有 5 段断续支撑，最长 550 ms，累计 810 ms。有些积分步先有反力、步末已离开，出现反力的总时长约 840 ms。第 7 秒仍有约 1.08 的振幅。此时没有重新达到飞行计数的位移条件，不能用计数判断翅在静止。[静止圆盘](../results/audit/phase15bz_platestationary.json)没有起飞。雌蝇有 190 ms 支撑，未停振。

整段断路会改变前两秒的运动，另外保留 11 个从第 2 秒才分化的急性组。全部在同一轨迹启动后分支。[无干预](../results/audit/phase15bz_acutecontrol.json)和[阻断 Moonlander](../results/audit/phase15bz_acuteoff.json)支撑时间均为 270 ms。只有[撤去翅反馈](../results/audit/phase15bz_acutewithoutWings.json)、[撤去全部动力肌运动神经](../results/audit/phase15bz_acutewithoutPower.json)两组出现振幅小于 0.01，分别在干预后 840 和 750 ms 首次出现。它们是外部切断，不能计为自然停振。

[254e851](../results/audit/phase15by_hinge.json)的实验还暴露出最初一帧内，个别既有轴突的旧电流可以通过按名称的阻断，而按编号的阻断没有这一现象。786a28a 在读取既有信号之前处理失活。[同一干预复验](../results/audit/phase15bz_hinge.json)按名称 IN06B019、按编号 801459 和 801684 阻断的运动、神经与完整逐步记录完全相同。另见[复现检查](../results/audit/phase15bz_unit.txt)，口腔旧固定相位测试仍未通过。

```sh
node audit/free_clearance.mjs "$D" /tmp/contact-zero.json 38 12 rapid '' 0 --fixed-stage
node audit/free_clearance.mjs "$D" /tmp/contact-19.json 38 7 rapid '' 19
node audit/free_clearance.mjs "$D" /tmp/acute.json 38 7 rapid moon 19 --acute
node audit/moon_response.mjs "$D" /tmp/interneurons.json hinge
```
