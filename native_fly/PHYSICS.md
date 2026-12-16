# 物理身体与神经控制器

[飞行平衡与重复扰动](BALANCE.md) · [逐帧回放](https://megagimen.github.io/Cyber-Fruitfly/physics.html) · [全部试次](../results/motor/physical.json) · [论文与边界](../essay.md)

## 如何复现

只想核对仓库内的结果时，执行 `python3 native_fly/compare.py --recorded`。这条命令只依赖 Python 标准库。它也会核对原始行程校准和复查种子不重合。它检查 72 行结果和 12 份回放，从回放信号重新统计连续离地时间、翼面接触、姿态、跳肌峰值和摄入量。其余种子只提供结果摘要，需重新运行才能逐帧核对。

从仓库根目录安装 [README](../README.md) 中的 Node 和 Python 依赖后，直接运行。无需完整连接图、CUDA 或游戏资产。

```bash
python3 native_fly/closed_loop.py loom --duration 1
python3 native_fly/closed_loop.py loom --duration 1 --cut noAir
python3 native_fly/closed_loop.py point --duration 1
python3 native_fly/closed_loop.py odor --duration 3.8
python3 native_fly/closed_loop.py odor --duration 3.8 --cut MN11
python3 native_fly/compare.py
```

比较脚本遍历 6 个种子和 12 个条件。在中断后可以使用 `--seed` 加单个种子运行，每组都会保存独立结果。完成所有种子后，`python3 native_fly/compare.py --check` 检查批次并合并报告。只有种子 42 生成网页使用的回放。重跑会更新相应结果文件。

## 主回路与快速反馈

[Python 端](closed_loop.py)初始化 FlyBody 关节、地面与翼面气动力模型。[Node 端](closed_loop.mjs)复用网页的感觉、神经系统和运动神经元。每 10 ms 交换一次位置、估计的偏航角速度、足部接触、口器位置与运动信号。局部平衡回路另以 0.25 ms 为步长。两个版本共用 [Node 与浏览器的主回路](controller.mjs)。翅膀的谐振和动力肌脉冲按 1 ms 步长交换到关节执行器。MuJoCo 每 0.05 ms 推进一次。DLM 的 0.1 ms 电导积分在 Node 内部完成。

地面是无限平面，不套用网页矩形边缘的感受器。只有零时刻设置初姿。腿部使用每条腿各自的相位、运动池活动和步幅，驱动关节及触足附着。翼关节根据左右振幅改变行程。参考频率下实际行程约为目标的 94.3%，模型对该损失进行补偿。身体完全卸载时，足部向 [FlyBody 的飞行收拢姿态](https://github.com/TuragaLab/flybody/blob/d015e9bfe441bd90ae431bac24c55cb74bdbce26/flybody/tasks/flight_imitation.py)靠近，着陆运动池抑制收拢。前一个感觉窗口中有支撑时不继续收拢。足部响应速率和收拢幅度是工程参数。触角读数仍从模拟位置和朝向近似。口器的唇瓣按实际碰撞椭球求最低点。触足与唇瓣均可感受糖，只有唇瓣在食物薄层内才允许吸入。

阴影试验的外部事件在 0.22 秒出现。场景不设置任何神经元的放电或动作时刻。移动暗点是独立视觉目标。前腿屈曲、翼拍模板、感觉转导和运动增益含建模假设。原有根据胸部姿态进行回正的辅助已从这个物理回路移除。现在根据平衡棒、翼根和眼睛感到的变化调节翼关节。判据同时检查接触、离地时长和翻转。

## 回放文件

docs/recordings 下的文件为 gzip 压缩的二进制记录。开头 4 个字节是小端无符号整数，表示随后 JSON 头的字节数，包含 4 字节对齐的空格。其后为小端 float32 的 qpos 矩阵，每 0.5 ms 一行，包含初始帧。前三项是以厘米为单位的自由关节位置，随后是 w、x、y、z 顺序的四元数和所有关节角。渲染器按 MuJoCo 关节地址和局部坐标复原姿态。

起飞、行走和进食回放每 10 ms 记录一行 signals，依次为仿真时间、水平 x/y、相对初始胸高的抬升、胸部朝上分量、偏航角、地面接触计数、翼面接触计数、膨胀输入、GF、跳肌、动力肌放电代理、视觉响应、DM1、腿部节律、警觉、胸部振荡频率、左右振幅、口器伸展、吸入、累计摄入、唇瓣最低点、能量、胰岛素样信号、嗉囊量和吞咽。接触计数是求解子步内的接触样本数，不能解释成独立的撞击次数。

扰动试验的 11 份记录由 [stability_study.py](stability_study.py) 生成。从仿真第 540 ms 起的 240 ms 期间有 481 帧姿态和 960 行快速反射信号，按 `columns` 指定的字段顺序保存。另有无冲击参考的竖直向量和接触计数。前端显示相对冲击时刻。CSV 中 `t_ms` 为仿真绝对时间。自选冲击用浏览器的单线程 MuJoCo 另行求解，记录 961 帧关节姿态。

## 物理参数敏感性

[0.2 版闭环](https://github.com/MegaGimen/Cyber-Fruitfly/tree/7a9faf52992f3b227a8089b11ff9114aa30a9e7e)中，种子 95 在暗点条件下只有连续 60 ms 脱地。该批次保留在 [fixed-leg-control.json](../results/motor/fixed-leg-control.json)。收腿本身未能稳定解决问题。保持关节范围不变，在参考行程补偿以外比较了三个全局振幅增益。相同的 9 个种子各模拟 0.9 秒。[逐次记录](../results/motor/stroke-calibration.csv)保留了未达到 100 ms 的情况。选择 1.06 作为统一增益，适用于所有刺激和干预。这个参数来自模拟校准，不能解读为实测生理效能。

```bash
python3 native_fly/sensitivity.py --new-seeds
python3 native_fly/closed_loop.py point --seed 95 --duration 1 --cut retract --stroke-gain 1
```

第一行用原本独立于 0.2 版行程校准的 6 个种子，重测当前版本的[暗点和阴影条件](../results/motor/physical-extra.csv)。第二行在新版关节上检查固定腿部对照。复查历史表需要检出对应历史版本。新版的 `--cut attitude` 同时移除局部翼幅、翼面角、行程、抬翼调制与静息偏移。要只切除平衡棒感觉，使用 `--cut haltere`。高频通路的成对测试另见 [BALANCE.md](BALANCE.md)。

## 前腿复查

`python3 tools/data.py --foreleg` 下载作者发布的两组前腿数据。`python3 native_fly/foreleg.py` 按各自的预突触索引分别加载两份矩阵，核对每行的 bodyId。每张图各 2 个 DNg100 与 4 个 DNb08，逐个施加外部电流，同时做抑制 E2 的配对试验。每种条件有 1 次总体均值和 12 次参数扰动，合计 312 条。代码保留没有稳定节律的试次，详见[数据](../results/motor/foreleg/motors.csv)。
