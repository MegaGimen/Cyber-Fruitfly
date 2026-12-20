# 行走时的视觉减速和后退

[从头计算逐关节场景](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html) · [相同初态的配对演示](../observe/screens/README.md)

[实验计划](PROTOCOL.md) · [证据和限制](../essay.md#937-移动目标会让它停步还是后退) · [先前的 96 场试验](../results/life/obstacles.md)

这个扩展在关节模型上运行。光学台架只给出黑色图形及其运动，运动试验则从身体所处位置向外投影。世界坐标以毫米给出，视角以度给出。正偏航逆时针。所有接触在求解器中产生，反馈进入下一次神经计算。没有用食物的位置、障碍物的相位或碰撞得分来指定动作。已登记的跨昼夜试验沿用原版视觉。

## 复查

在仓库根目录运行。已有的投射表可以直接使用。重新提取需要同一版本的 MaleCNS CSR、节点文件和视柱注释，见[数据下载](../README.md)。接触表中的组员编号指向原始节点表的行号，从零开始。每条投射以目标组内索引、来源组内索引、接触数的顺序写入。推断的突触前递质另存。程序只通过接触数与符号估计电流，未测量单突触的电导和延迟。

```bash
OPENBLAS_NUM_THREADS=1 python3 motion/extract.py --check
node motion/optics.mjs --early --check
node motion/optics.mjs --check
node motion/bench.mjs --check
node motion/bench.mjs --rapid --check
node motion/bench.mjs --rapid --tripod --check
node motion/transients.mjs --check
node motion/transients.mjs --highpass --check
```

首个采样方法只看感受野中心的高度，导致 100° 的竖条反应大于 10°。复查时保留这个失败。第二次对 ±20° 内的局部视野估计抑制范围。两个版本均在程序外对固定光学刺激进行比较。测试中的后退募集值依据足部步幅计算，在台架上无法证明真实后退或避碰。

## 自由运动

三个开发阶段依次运行早期网络、独立台架校准和加入时间适应的模型，分别保存。后续仍比较全部预登记的镜像、原版和断路。每场均实际推进 640 个 10 ms 步。记录压缩为每五步一行。碰撞、触唇、位置和摄入的首次时间逐步采集，不能用每 50 ms 的样本重新数所有接触。键 `firstBump`、`cleared` 等时刻的单位是步，`hitTime` 和 `retreat` 的单位是秒，`intake` 是累计吞咽 nL。缺失时刻用 null，零剂量保持为零。

```bash
for variant in --dev --calibrated --temporal --repeat --static ""; do
  node --expose-gc --max-old-space-size=94 --max-semi-space-size=4 motion/screen_trials.mjs $variant
done
```

每次完成一场才替换一份结果。中断后以同一版本、原参数和 `--resume` 继续。脚本会核对试验配置。复算时建议在独立工作树中执行，避免覆盖原始记录。

[开发初态和全部光学对照](../results/life/motion-development.md)单列。附加的遮挡、去掉刚毛和无墙组沿用同一批未调参的初态。[单侧刺激](COMPARISONS.md)核对刺激后的转动方向，双侧刺激检查直退。避障和神经钳制的实验结论分开。

```bash
node motion/laterality.mjs --check
node --expose-gc --max-old-space-size=94 --max-semi-space-size=4 motion/comparisons.mjs
node --expose-gc --max-old-space-size=94 --max-semi-space-size=4 motion/comparisons.mjs --clamps
python3 tools/motion_report.py --complete --clamps
```

后一个命令要求主试验与新对照都有完整记录。核对已经发布的各组可用 `npm run test:motion`，缺失组不会算通过。

[新相位的 36 场结果](../results/life/moving.md)单列。相位控制用 `node --expose-gc --max-old-space-size=94 motion/phase.mjs` 和追加 `--new` 的另一组运行，条件在[配对规则](PHASES.md)中。

## 侧别与承重

[单侧输入未限制飞行的结果](../results/life/laterality.md)中，刺激开始后的 0.7 秒可能大部分时间都没有站在地面。补充[抑制飞行的步行核查](GROUND.md)将姿态和足端承重同转向一起记录。没有用这些干预为自由个体选择路线。

[全部一级中继](../results/life/retreat-motor.md)和[按编号跨数据集比较](../results/life/mdn.md)使用原始 MaleCNS 和 [MANC v1.0](../reproduction/README.md) 文件。只读输入，按批次解码并限制同时载入的列。第一个程序提取所有不超过一步中继的通路，第二个程序只对照有明确标注的后胸 LBL40 和 IN12B003。原运动实验没有使用新增的静态候选。

```bash
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
python3 motion/retreat_map.py --check
python3 motion/compare_mdn.py --check
node --max-old-space-size=86 motion/retreat-bench.mjs --check
node --max-old-space-size=86 motion/mdn-bench.mjs --check
python3 tools/retreat_report.py --check
python3 tools/mdn_report.py --check
```
