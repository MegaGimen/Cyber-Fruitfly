# 从原始测量到同条件的高度控制检验

[实测结果](../results/night/measured.md) · [数值实验](../results/night/tether.md) · [短跳定位](../results/night/short-bouts.md) · [同一瞬间的干预](PROTOCOL.md) · [视动实验](TETHER.md)

## 外部来源

Erickson 等的 [Current Biology 论文](https://doi.org/10.1016/j.cub.2026.10.049)与 [CaltechDATA 1.0 数据集](https://doi.org/10.22002/j5ncb-76c22)。原数据为 CC0。借助[作者的分析配置](https://github.com/annieerickson/fly-altitude-circuit/tree/3a7bf128ee1b736455a156fa9461cf32b241fc67)核对电压、方向、筛选标准与时间窗，采用单独的 Python 解析程序。原作者的代码未随本项目重新分发。数据集中还包含其他试验。这里使用两张连接组表、双光子速度系列的神经与翼记录、去除 DNa10 的翼幅记录。

## 重现

仓库包含每次刺激与排除标记、逐个体均值、识别到的解剖路径与模拟轨迹。在本地先复核这些结果，运行 `npm run test:altitude`。如要从论文原始数据开始，需要 Python 的 requests。下载器只取对应 CSV 的压缩段，验证大小、原始 CRC 并报告 SHA-256。文件合计约 370 MiB。流式计算不把整个解压表装进内存。中断后重新执行下载命令会从未完成的文件继续。

```bash
python3 sustained/download.py /tmp/altitude
python3 sustained/measurements.py /tmp/altitude --check
python3 sustained/wiring.py /tmp/altitude --check
python3 tools/altitude_report.py --check
```

接线检查还要有完整 MaleCNS 本地输入。[根目录说明](../README.md)列出数据依赖。化学触点数是解剖数据。正负号来自递质估计。图中的路径既可能多次汇合，也可能相互抵消。

```bash
node --max-old-space-size=87 --max-semi-space-size=2 sustained/tether.mjs --resume
python3 tools/tether_report.py --check
node --max-old-space-size=90 --max-semi-space-size=2 sustained/matched.mjs --check
python3 tools/short_bouts.py --check
```

实验台上每颗脑从同种子的第 4 秒状态开始，后续翼神经、钙活动及翼幅不受动作表控制。翼幅单位和记录视角不同，只比较方向和相对效应。短跳检查默认将第一个额外场地从零算到第 11.5 小时，随后复算五分钟并在先前观察的四次离地处分别复制状态。试验期施加的限位、断路和光学刺激只作为因果对照。原自由运行不接收其结果。所有静态数据检查和重算比较都排除硬件计时与内存计数。

## PLP213 对照

[预先登记](PLP.md)与[全部结果](../results/night/plp.md)。复算分别运行以下命令。原始实验室数据和模拟中的关节幅度单位不同，两者只比较方向和相对效应。

```bash
node sustained/bench.mjs --check
node sustained/gate-trials.mjs --check
node sustained/gate-trials.mjs --tether --resume
python3 tools/plp_report.py --check
```
