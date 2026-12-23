# 观察一滴液体从哪里进入身体

[启动液滴观察室](https://megagimen.github.io/Cyber-Fruitfly/droplet.html?scene=dropHalf) · [八个液滴条件](reader.json) · [全部 49 个初态](hall.json) · [口器动作与液量](README.md)

点「口器」进入近景，按「启动」。可暂停后左右逐帧，也可打开「事件」回看首次接触、取液和吞咽。运行时按当前个体、液面和接触位置现场计算。回看已经发生的时刻不继续推进脑和身体。在窄屏上点「读数」同时显示两侧，右侧可向下滚动查看口中存量和吞咽。

| 条件 | 首次触唇 | 首次取液 | 首次吞咽 | 4.5 秒合计进入体内 |
| --- | --- | --- | --- | --- |
| [0.5 µL 糖滴](https://megagimen.github.io/Cyber-Fruitfly/droplet.html?scene=dropHalf) | 300 ms | 320 ms | 480 ms | 0.61081 nL |
| [0.5 µL 水滴](https://megagimen.github.io/Cyber-Fruitfly/droplet.html?scene=dropTaste) | 290 ms | 300 ms | 无 | 0 nL |
| [0.6 µL 水滴](https://megagimen.github.io/Cyber-Fruitfly/droplet.html?scene=dropSip) | 280 ms | 290 ms | 410 ms | 0.02785 nL |

以上时间按 10 ms 记录步末计算。0.5 µL 水滴有约 0.01364 nL 进入口中，仍没有进入消化道。头胸间隙采用简化碰撞体估计。1 µL 的条件出现头胸重叠，不能当作无其他接触的成功。

此页保留 549 颗细胞的局部脉冲网络驱动甜味输出，水味另用连续活动投射。MN9 的脉冲读数只统计甜味图，饮水时可能为零。此处 MN6、MN7、MN8 仍为合并输出。关节分轴和完整中枢实验需另查[动作标定](../bristle/README.md)和[局部到全图的干预结果](RECRUITMENT.md)。没有把这里的成绩计给其他版本。

## 复查

直接从独立页面读取计算线程的脚本，检查没有内嵌试验结果。在 49 个初态中逐帧比较所有个体、环境、感器、神经、事件和液量，合计 9,470 个前向帧。另做 1,250 步回放检查。计算脚本的 SHA-256 记录在每场的 version 字段。用 `node tools/drop_check.mjs --all --check` 核对已发布程序，用 `node tools/drop_check.mjs --ring` 核对较长的回看和前进。
