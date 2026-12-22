# 双侧气味与局部抑制复核

[同场结果](../results/unified/antenna/README.md) · [解剖](../results/unified/antenna/SITES.md) · [生理](../results/unified/antenna/RATES.md) · [实验约定](antenna-plan.md) · [论文](../essay.md#antenna)

## 使用观察室

[三蝇接触 A](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactA)点「启动」。右侧独立显示两个 DA1 区的 il3LN6 局部事件、lPN 脉冲和相应电位。左侧 cVA 读数是两个触角位置对应的单个受器诱发频率增量，供观察输入条件。可从「事件」跳到不同个体的首次局部输出或足部接触。程序能在 CPU 上运行。只需一份连接图，所有雄蝇共享，电位和突触状态分开。没有从归档读取轨迹。

## 日常回归

需要 Node 24、Python 3.11 和仓库的 npm 依赖。按顺序执行，控制内存。

```bash
npm run test:antenna
npm run test:identity
npm run test:community
```

第一条全量检查受器标定与原始解剖映射，重跑部分镜像、终末和场景对照，重新构建报告并与归档核对。第二条使用[早期版本的电流](archive_odor.mjs)重放较早的实验。第三条包含交付的整页和源码在 25 个场景的对照。完整重做实验的命令如下，建议在单独副本执行，避免覆盖归档。

```bash
node unified/antenna_assay.mjs
node unified/arbor_assay.mjs
node unified/terminal_assay.mjs
node unified/antenna_room.mjs --point
node unified/antenna_room.mjs
python3 tools/pheromone_report.py
python3 tools/pair_page.py --community
```

单节点与分区实验共用同一采样器，运行时只使用分区版本。单节点条件、断路、身份指派极端值和时间常数试验仅存在于离线脚本。长实验可给 arbor_assay 设置 CYBER_ARBOR_PROGRESS，给 antenna_room 设置 CYBER_ANTENNA_PROGRESS。分别给两种 room 实验使用不同的临时文件，确保输入和代码相同，再以原命令加 `--resume` 恢复。

## 从公开数据检查

按[全图说明](../native_fly/README.md)准备原始数据、native_fly/graph 和 FlyBody。坐标及骨架来自 [Janelia FlyEM、Google Research 和合作者](https://male-cns.janelia.org/download/)，许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。这里将原始位置和受器类型转换成局部分区接触计数，并计算派生统计。

额外需要 numpy、scipy、pyarrow、pandas、requests、mmh3 5.2、opencv-python、openpyxl、MuJoCo 3.3.7、Poppler 的 pdftoppm。运行时从原始数据的 Neuroglancer 索引按 body ID 仅读取相关压缩区段，不必把完整突触位置表载入内存。缓存目录与实验结果分开。

```bash
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
export CYBER_ANTENNA=/tmp/fruitfly-antenna
python3 tools/antenna_data.py --check
python3 tools/antenna_figures.py --check
python3 tools/antenna_compartments.py --check
python3 tools/antenna_coverage.py --check
python3 tools/leg_oracle.py --check
```

图点以固定取框从论文 PDF 和 JPEG 读取。表格 3 与 4 来自[作者仓库](https://github.com/jefferislab/2023_cVA_Taisz_Galili/tree/1f9e401b2f0b89bc6b3bef7f01964a19e8fcd6b5)。图点、成像过程、文献版本与选区都会引入误差，尤其是 T1 在 0.7 到 1 mm 之间的陡降。读取的软件版本变化可能改变像素舍入。公开报告附有输入文件散列及原始标记位置。没有上传原始论文图像。
