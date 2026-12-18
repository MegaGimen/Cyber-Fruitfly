# 在 36 厘米飞行箱里，墙面纹理会改变飞行吗？

[素色飞行箱](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=495&vision=l2&habitat=cube) · [横纹飞行箱](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=495&vision=l2&habitat=bands) · [全部记录](chamber.json) · [试验代码](../../observe/world/chamber-study.mjs)

去掉四壁和顶盖后，加入候选慢调制的试验出现了持续爬升。现在增加一个 360 mm 立方体，保留实体顶盖与侧壁。墙为素色或具有 80 mm 周期的水平明暗纹。没有目标高度、路径、定时暗影或外加动作。两种墙面都投影到单个感光位置和大视野运动通道。几何只用于生成刺激、物理接触和事后计分。

每个种子在两种箱内各做三次 12 s 试验。常规组和另外两组都使用完整脉冲图、L2 适应、脉冲跳肌与负荷反馈。第二组增加一倍增益的候选慢调制。第三组保留该项调制，再关闭局部 DNa10 和全图中相应细胞的输出。全都从地面开始。除示例初态 495 外再取六个初态，均保留在下表。

## 六个新初态的结果

为避免把抵住顶盖振翅解释成可控飞行，另算“有净空的飞行”。只统计已经达到飞行判据的无支撑振翅采样，同时要求没有边界接触，胸部与地面、顶盖和四壁都至少相距 4 mm。净空取自模拟完成后的记录。表中的时长、高度和脉冲活动均先按场次计算再取平均。最长连续有净空的飞行不跨越任何未满足净空条件的采样。触顶记录列为六场中发生过触顶的场数。倒置统计按 10 ms 取样。

| 神经条件 | 墙面 | 空中 s | 有净空 s | 最长连续有净空 s | 峰高 mm | 触顶场数 | 倒置 s | DNa10 相对活动 |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 常规 | 素色 | 1.977 | 1.962 | 0.810 | 48.278 | 0/6 | 0.000 | 0.301 |
| 常规 | 横纹 | 2.020 | 2.005 | 0.842 | 42.482 | 0/6 | 0.030 | 0.309 |
| PAM 调制 | 素色 | 9.575 | 8.867 | 3.105 | 339.637 | 5/6 | 0.115 | 0.311 |
| PAM 调制 | 横纹 | 9.575 | 8.753 | 3.222 | 338.839 | 5/6 | 0.093 | 0.413 |
| 调制并阻断 DNa10 | 素色 | 9.597 | 8.638 | 3.085 | 340.356 | 5/6 | 0.093 | 0.000 |
| 调制并阻断 DNa10 | 横纹 | 9.595 | 8.510 | 3.138 | 339.159 | 5/6 | 0.088 | 0.000 |

升高、悬停和持续大幅爬升都可能产生较高的空中时长。不能只用这个量判断控高是否成功。DNa10 为局部输出的时间平均。飞向哪里会反过来影响进入视野的条纹，所以自然飞行的均值和给定视动刺激下的响应并不相同。

## 逐个初态

下表同一格先列素色，再列横纹。可在网页直接重算前两类，第三类为命令行的联合干预。飞行段持续至记录结束时只计已观察的部分。“水平路程”在连续有净空的样本上累加胸部水平位移的绝对值，包含往返。

| 种子 | 神经条件 | 飞行段 | 有净空 s | 最长连续 s | 水平路程 mm | 峰高 mm | 触顶 | 倒置 s |
|---|---|---|---|---|---|---|---|---|
| 495 | 常规 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=495&cut=intact&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=495&cut=intact&vision=l2&habitat=bands) | 3 / 3 | 2.34 / 2.39 | 0.80 / 0.83 | 221.00 / 230.78 | 48.24 / 42.97 | 否 / 否 | 0.00 / 0.00 |
| 495 | PAM 调制 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=495&cut=slowPAM&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=495&cut=slowPAM&vision=l2&habitat=bands) | 1 / 1 | 9.39 / 9.88 | 3.16 / 3.31 | 1337.94 / 1548.20 | 359.40 / 359.37 | 是 / 是 | 0.10 / 0.03 |
| 495 | 调制并阻断 DNa10 | 1 / 1 | 10.67 / 9.37 | 3.27 / 3.29 | 1701.21 / 1270.64 | 359.43 / 359.43 | 是 / 是 | 0.09 / 0.04 |
| 3938026198 | 常规 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3938026198&cut=intact&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3938026198&cut=intact&vision=l2&habitat=bands) | 3 / 3 | 2.34 / 2.44 | 0.80 / 0.85 | 272.93 / 276.65 | 44.83 / 41.62 | 否 / 否 | 0.00 / 0.00 |
| 3938026198 | PAM 调制 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3938026198&cut=slowPAM&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3938026198&cut=slowPAM&vision=l2&habitat=bands) | 1 / 1 | 9.95 / 10.37 | 3.62 / 3.65 | 1432.02 / 1477.12 | 359.33 / 359.36 | 是 / 是 | 0.17 / 0.08 |
| 3938026198 | 调制并阻断 DNa10 | 1 / 1 | 9.87 / 9.78 | 3.59 / 3.58 | 1440.11 / 1356.12 | 359.39 / 359.25 | 是 / 是 | 0.10 / 0.07 |
| 397417961 | 常规 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=397417961&cut=intact&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=397417961&cut=intact&vision=l2&habitat=bands) | 2 / 2 | 1.73 / 1.79 | 0.91 / 0.95 | 158.31 / 167.63 | 55.22 / 48.25 | 否 / 否 | 0.00 / 0.00 |
| 397417961 | PAM 调制 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=397417961&cut=slowPAM&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=397417961&cut=slowPAM&vision=l2&habitat=bands) | 1 / 1 | 10.75 / 10.72 | 3.29 / 3.42 | 1588.80 / 1666.25 | 359.37 / 359.44 | 是 / 是 | 0.15 / 0.13 |
| 397417961 | 调制并阻断 DNa10 | 1 / 1 | 10.28 / 10.09 | 3.29 / 3.36 | 1338.16 / 1436.67 | 359.40 / 359.44 | 是 / 是 | 0.06 / 0.15 |
| 3135168827 | 常规 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3135168827&cut=intact&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3135168827&cut=intact&vision=l2&habitat=bands) | 3 / 3 | 2.30 / 2.32 | 0.81 / 0.85 | 253.26 / 259.03 | 49.48 / 45.23 | 否 / 否 | 0.00 / 0.18 |
| 3135168827 | PAM 调制 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3135168827&cut=slowPAM&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3135168827&cut=slowPAM&vision=l2&habitat=bands) | 1 / 1 | 10.03 / 9.61 | 3.24 / 3.43 | 1408.83 / 1258.42 | 359.30 / 359.31 | 是 / 是 | 0.08 / 0.15 |
| 3135168827 | 调制并阻断 DNa10 | 1 / 1 | 10.14 / 9.55 | 3.08 / 3.35 | 1422.19 / 1414.51 | 359.40 / 359.25 | 是 / 是 | 0.10 / 0.09 |
| 4125515162 | 常规 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=4125515162&cut=intact&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=4125515162&cut=intact&vision=l2&habitat=bands) | 3 / 3 | 2.31 / 2.35 | 0.79 / 0.82 | 218.28 / 235.16 | 46.16 / 40.83 | 否 / 否 | 0.00 / 0.00 |
| 4125515162 | PAM 调制 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=4125515162&cut=slowPAM&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=4125515162&cut=slowPAM&vision=l2&habitat=bands) | 1 / 1 | 10.22 / 9.70 | 3.24 / 3.45 | 1477.17 / 1225.64 | 359.17 / 359.42 | 是 / 是 | 0.16 / 0.10 |
| 4125515162 | 调制并阻断 DNa10 | 1 / 1 | 9.01 / 9.55 | 3.22 / 3.26 | 1189.92 / 1292.69 | 359.41 / 359.38 | 是 / 是 | 0.15 / 0.15 |
| 862970979 | 常规 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=862970979&cut=intact&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=862970979&cut=intact&vision=l2&habitat=bands) | 1 / 1 | 0.76 / 0.77 | 0.76 / 0.77 | 62.86 / 77.90 | 47.83 / 40.41 | 否 / 否 | 0.00 / 0.00 |
| 862970979 | PAM 调制 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=862970979&cut=slowPAM&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=862970979&cut=slowPAM&vision=l2&habitat=bands) | 1 / 1 | 1.94 / 1.94 | 1.94 / 1.94 | 93.27 / 96.84 | 241.32 / 236.27 | 否 / 否 | 0.00 / 0.00 |
| 862970979 | 调制并阻断 DNa10 | 1 / 1 | 1.97 / 1.96 | 1.97 / 1.96 | 94.78 / 104.29 | 245.20 / 238.17 | 否 / 否 | 0.00 / 0.00 |
| 3562938180 | 常规 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3562938180&cut=intact&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3562938180&cut=intact&vision=l2&habitat=bands) | 3 / 3 | 2.33 / 2.36 | 0.79 / 0.81 | 256.73 / 249.65 | 46.15 / 38.55 | 否 / 否 | 0.00 / 0.00 |
| 3562938180 | PAM 调制 [素色](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3562938180&cut=slowPAM&vision=l2&habitat=cube) / [横纹](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=3562938180&cut=slowPAM&vision=l2&habitat=bands) | 1 / 1 | 10.31 / 10.18 | 3.30 / 3.44 | 1563.53 / 1539.23 | 359.32 / 359.24 | 是 / 是 | 0.13 / 0.10 |
| 3562938180 | 调制并阻断 DNa10 | 1 / 1 | 10.56 / 10.13 | 3.36 / 3.32 | 1522.32 / 1434.95 | 359.32 / 359.46 | 是 / 是 | 0.15 / 0.07 |

原始文件每 50 ms 汇总一次胸部高度、位置、LPT 和 DNa10 局部读数、振翅、支撑、边界接触、背轴、感光亮度与竖直气动力。另存全程逐帧姿态摘要和每个飞行段的起止。取样方法和视野近似见[观察室说明](../../observe/WORLD.md)，实验的生物学边界见[论文记录](../../essay.md#world04)。
