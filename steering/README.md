# 视觉输入与行走转向

[解剖与干预规则](PROTOCOL.md) · [108 条短时记录](../results/life/visual-steer.md) · [原控制器的转向项](../habitat/controller.mjs) · [身体与墙面试验](../motion/TRANSFER.md)

这里的三个层级分别是从标本取得的投射、由七个方向估计的感觉活动、带足端承重的身体运动。仅在这组独立试验中，前两层接替原控制器中直接计算避障的视觉项。当前长时生存组仍使用它们各自冻结的参数和代码。

**如何接入。** `transfer.mjs` 在感觉处理完成后读取七条视野强度，暂存原有的三个墙面汇总量，在转向计算时将三个汇总量置零。原视觉权重也随之为零。模型经过 LT51、LC33、LLPC1、DNa03、LAL010、DNa01、DNa02 得到的附加电流与原探索输入相加，转向合成后归还原感觉和探索读数。起飞与着陆仍接收原有感觉。测量和施加电流分别在 `field.mjs` 与 `transfer.mjs`，没有动作表。遮掉墙面时几何和气味场仍在。把全眼视野清空时，与关掉新增转向通道分别测试。对照的原版本没有做过视野暂存。

**身体简化。** 两组都使用近地压力版，腿部运动按步态周期平均。不能据此推断具有关节碰撞的身体也会相同。没有模拟出完整的视野和视网膜适应。DNa02 的 25 ms、DNa01 的 100 ms、DNa02 的 150 ms 背景滤波以及相对转向增益都是候选值。各通路的接触数不因阻断其中一支重新归一。机构、消化、体水和物质交换仍由同一套长时求解器更新。

复算台架与接入核查使用 `npm run test:steering`。从原始连接表重新提取需要 Python 的 NumPy、PyArrow 和项目[本地输入](../README.md)。使用一条计算线程即可。

```bash
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python3 steering/map.py --check
node --max-old-space-size=78 steering/bench.mjs --check
python3 tools/visual_report.py --check
node --max-old-space-size=96 steering/microtest.mjs
node --max-old-space-size=106 steering/trial.mjs --resume
node --max-old-space-size=106 steering/trial.mjs --held --resume
```

`--resume` 核对版本、场景和设定并跳过已经完整记录的场次。要从头重跑，可在独立目录中去掉该选项。输出的 `reads` 列按 `channels` 编排，和 `points` 的时间相同。最后七列是神经输入的原始视野强度，检查时可把接触前的变化和第一次触碰分开。
