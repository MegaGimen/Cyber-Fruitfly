# 持续飞行能否复现？

[打开 75 秒回放](https://megagimen.github.io/Cyber-Fruitfly/long.html?event=again) · [打开 12 秒的四组回放](https://megagimen.github.io/Cyber-Fruitfly/hall.html?event=flight) · [原始记录](extended-chamber.json) · [拍幅限制与对照](transmission.md) · [试验脚本](../../observe/world/chamber-study.mjs)

前一次飞行箱试验只有 12 秒，额外调制和先限动力组在记录结束时仍在空中。这里从地面重新运行一个原有初态到 75 秒，再把六个新初态放进有微风和阵风的飞行箱。两个测量只改变观察时间或外部条件，没有针对新初态修改神经与力学参数。

## 延长原来的静风示例

![高度与飞行时间](extended-chamber.svg)

前 1,200 帧 109 个关节坐标的累计摘要与原来的回放相同。全程的计数如下。

| 起飞次数 | 空中 s | 有净空 s | 最长连续有净空 s | 平面路程 mm | 峰值胸高 mm | 边界接触 s | 倒置 s |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 56.26 | 56.26 | 14.51 | 5776.39 | 278.50 | 0.00 | 0.00 |

平面路程只累加连续有净空时的水平位移。净空判据同[36 cm 箱体试验](chamber.md)，包括胸部与所有表面相距至少 4 mm，且没有检测到边界触碰。一段飞行允许短于或等于 80 ms 的间断，连续有净空的时长不跨过任何非净空样本。

| 离地 s | 最末无支撑振翅 s | 累计空中 s | 上升量峰值 mm |
|---:|---:|---:|---:|
| 0.79 | 13.16 | 12.38 | 246.00 |
| 17.24 | 28.87 | 11.64 | 226.31 |
| 33.28 | 45.92 | 12.65 | 161.31 |
| 51.57 | 66.07 | 14.51 | 274.19 |
| 69.93 | 75.00 | 5.08 | 195.75 |

## 有风的六个新初态

自由活动场的沿 x 方向风速为 −6 mm/s，阵风参数为 12 mm/s，气温 25°C，横纹箱边长 360 mm。每场 30 s。比较五种神经与机械条件。事先把连续有净空达到 5 s 作为长飞行指标。另查有没有连续背轴朝下超过 1 s 的情况。两项指标都不参与控制。

| 配置 | 有 5 s 连续净空 | 最长连续净空均值 s | 累计净空均值 s | 触顶 | 倒置超 1 s |
|---|---:|---:|---:|---:|---:|
| 常规，联合限幅 | 0/6 | 0.857 | 4.090 | 0/6 | 0/6 |
| 常规，先限动力 | 0/6 | 0.698 | 3.387 | 0/6 | 0/6 |
| 慢调制，联合限幅 | 1/6 | 4.022 | 21.797 | 6/6 | 2/6 |
| 慢调制，先限动力 | 6/6 | 13.777 | 24.250 | 0/6 | 0/6 |
| 慢调制，先限动力，关闭 DNa10 | 0/6 | 3.298 | 21.778 | 6/6 | 1/6 |

持续飞行、容易起飞、保持空中净空和安全着陆是不同的能力。若到 30 或 75 秒时仍在飞，只统计此前观察到的时间。所有试验使用同一张解剖连接图。新种子是内部波动和地标初态的独立变化，不是新的生物个体。

## 所有试验

| 种子 | 配置 | 实际飞行段 | 结束时胸高 mm | 空中 s | 有净空 s | 最长连续净空 s | 触顶 | 最长倒置 s |
|---|---|---:|---:|---:|---:|---:|---|---:|
| [2082479664](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=2082479664&vision=l2&habitat=bands&limit=combined&cut=intact) | 常规，联合限幅 | 6 | 1.22 | 4.85 | 4.80 | 0.86 | 无 | 0.00 |
| [2082479664](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=2082479664&vision=l2&habitat=bands&limit=power&cut=intact) | 常规，先限动力 | 6 | 1.21 | 3.52 | 3.39 | 0.68 | 无 | 0.00 |
| [2082479664](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=2082479664&vision=l2&habitat=bands&limit=combined&cut=slowPAM) | 慢调制，联合限幅 | 2 | 354.07 | 21.88 | 19.76 | 4.07 | 有 | 0.05 |
| [2082479664](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=2082479664&vision=l2&habitat=bands&limit=power&cut=slowPAM) | 慢调制，先限动力 | 2 | 243.95 | 21.89 | 21.89 | 13.52 | 无 | 0.00 |
| [2082479664](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=2082479664&vision=l2&habitat=bands&limit=power&cut=slowPAMnoDNa10) | 慢调制，先限动力，关闭 DNa10 | 2 | 343.50 | 22.04 | 19.37 | 3.24 | 有 | 0.03 |
| [1802326671](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1802326671&vision=l2&habitat=bands&limit=combined&cut=intact) | 常规，联合限幅 | 6 | 1.22 | 4.67 | 4.60 | 0.82 | 无 | 0.00 |
| [1802326671](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1802326671&vision=l2&habitat=bands&limit=power&cut=intact) | 常规，先限动力 | 6 | 1.22 | 3.61 | 3.44 | 0.71 | 无 | 0.00 |
| [1802326671](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1802326671&vision=l2&habitat=bands&limit=combined&cut=slowPAM) | 慢调制，联合限幅 | 2 | 296.39 | 24.12 | 21.87 | 3.41 | 有 | 0.03 |
| [1802326671](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1802326671&vision=l2&habitat=bands&limit=power&cut=slowPAM) | 慢调制，先限动力 | 2 | 250.15 | 23.96 | 23.96 | 14.04 | 无 | 0.00 |
| [1802326671](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1802326671&vision=l2&habitat=bands&limit=power&cut=slowPAMnoDNa10) | 慢调制，先限动力，关闭 DNa10 | 2 | 353.85 | 24.11 | 22.25 | 3.29 | 有 | 0.04 |
| [77297532](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=77297532&vision=l2&habitat=bands&limit=combined&cut=intact) | 常规，联合限幅 | 6 | 1.33 | 4.40 | 4.35 | 0.87 | 无 | 0.00 |
| [77297532](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=77297532&vision=l2&habitat=bands&limit=power&cut=intact) | 常规，先限动力 | 6 | 1.30 | 3.53 | 3.43 | 0.71 | 无 | 0.00 |
| [77297532](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=77297532&vision=l2&habitat=bands&limit=combined&cut=slowPAM) | 慢调制，联合限幅 | 2 | 347.33 | 25.04 | 21.97 | 3.54 | 有 | 0.07 |
| [77297532](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=77297532&vision=l2&habitat=bands&limit=power&cut=slowPAM) | 慢调制，先限动力 | 2 | 240.37 | 24.79 | 24.79 | 13.99 | 无 | 0.00 |
| [77297532](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=77297532&vision=l2&habitat=bands&limit=power&cut=slowPAMnoDNa10) | 慢调制，先限动力，关闭 DNa10 | 2 | 350.61 | 23.78 | 21.74 | 3.48 | 有 | 0.05 |
| [1361041246](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1361041246&vision=l2&habitat=bands&limit=combined&cut=intact) | 常规，联合限幅 | 4 | 1.22 | 2.85 | 2.80 | 0.80 | 无 | 0.00 |
| [1361041246](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1361041246&vision=l2&habitat=bands&limit=power&cut=intact) | 常规，先限动力 | 5 | 1.22 | 2.76 | 2.66 | 0.65 | 无 | 0.00 |
| [1361041246](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1361041246&vision=l2&habitat=bands&limit=combined&cut=slowPAM) | 慢调制，联合限幅 | 2 | 307.34 | 24.31 | 21.16 | 3.50 | 有 | 1.15 |
| [1361041246](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1361041246&vision=l2&habitat=bands&limit=power&cut=slowPAM) | 慢调制，先限动力 | 2 | 208.19 | 24.30 | 24.30 | 12.72 | 无 | 0.00 |
| [1361041246](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1361041246&vision=l2&habitat=bands&limit=power&cut=slowPAMnoDNa10) | 慢调制，先限动力，关闭 DNa10 | 2 | 335.14 | 24.22 | 21.20 | 3.26 | 有 | 0.06 |
| [536792602](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=536792602&vision=l2&habitat=bands&limit=combined&cut=intact) | 常规，联合限幅 | 5 | 1.19 | 3.99 | 3.96 | 0.93 | 无 | 0.00 |
| [536792602](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=536792602&vision=l2&habitat=bands&limit=power&cut=intact) | 常规，先限动力 | 7 | 1.40 | 4.30 | 4.16 | 0.68 | 无 | 0.00 |
| [536792602](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=536792602&vision=l2&habitat=bands&limit=combined&cut=slowPAM) | 慢调制，联合限幅 | 2 | 354.70 | 24.77 | 22.39 | 3.15 | 有 | 0.06 |
| [536792602](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=536792602&vision=l2&habitat=bands&limit=power&cut=slowPAM) | 慢调制，先限动力 | 2 | 192.52 | 25.56 | 25.56 | 13.88 | 无 | 0.00 |
| [536792602](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=536792602&vision=l2&habitat=bands&limit=power&cut=slowPAMnoDNa10) | 慢调制，先限动力，关闭 DNa10 | 2 | 346.51 | 25.81 | 23.15 | 3.22 | 有 | 0.04 |
| [1974112618](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1974112618&vision=l2&habitat=bands&limit=combined&cut=intact) | 常规，联合限幅 | 5 | 1.20 | 4.07 | 4.03 | 0.86 | 无 | 0.00 |
| [1974112618](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1974112618&vision=l2&habitat=bands&limit=power&cut=intact) | 常规，先限动力 | 5 | 1.19 | 3.33 | 3.24 | 0.76 | 无 | 0.00 |
| [1974112618](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1974112618&vision=l2&habitat=bands&limit=combined&cut=slowPAM) | 慢调制，联合限幅 | 2 | 301.83 | 25.08 | 23.63 | 6.46 | 有 | 1.41 |
| [1974112618](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1974112618&vision=l2&habitat=bands&limit=power&cut=slowPAM) | 慢调制，先限动力 | 2 | 227.53 | 25.00 | 25.00 | 14.51 | 无 | 0.00 |
| [1974112618](https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed=1974112618&vision=l2&habitat=bands&limit=power&cut=slowPAMnoDNa10) | 慢调制，先限动力，关闭 DNa10 | 2 | 343.28 | 24.97 | 22.96 | 3.30 | 有 | 1.16 |

运行 `node observe/world/chamber-study.mjs --followup --check` 检查，去掉 `--check` 重新计算。
