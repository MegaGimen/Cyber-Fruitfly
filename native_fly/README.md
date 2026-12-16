# MaleCNS 感觉与运动闭环

这里记录早期全图 LIF 试验。使用当前实时神经模块和关节动力学的联合实验见 [物理闭环](PHYSICS.md)。

这是一个可做断路实验的工程模型。完整生物复现尚未实现。下列数字只描述本机试验。

## 运行

请先按[根目录说明](../README.md)安装环境、下载完整数据（包括 --all 选项）、构图并编译内核。在仓库根目录运行以下命令。

```bash

export OPENBLAS_NUM_THREADS=1
.venv/bin/python native_fly/sim.py --scene sugar --duration 600
.venv/bin/python native_fly/verify.py
.venv/bin/python native_fly/check_motion.py
.venv/bin/python native_fly/vision_test.py
```

时长单位为毫秒，必须是 2 的正整数倍。可用 --scene silent/body/light/loom/dim/sugar/odor 和 --cut none/synapses/motor/feedback/wings/legs（斜杠表示任选一个）。--cut feedback 只断开身体机械感受通路，仍保留姿态相关的视觉等输入。--label 自定义输出名称，默认同名会覆盖。

results/closed 的 NPZ 按 2 ms 保存姿态 qpos、窗口末尾控制量 ctrl、感觉输入、已映射运动神经元放电和群组统计。索引从零开始，对应 native_fly/graph/nodes.csv 数据行。翼拍周期内控制变化快，不能用抽样控制值重新积分替代原始轨迹。replay.html 是已导出的三维回放，下载后在支持 WebGL2 的浏览器中打开，可逐帧切换条件。回放只重现身体和部分指标，未显示刺激物。

## 保留了什么

按 fly-brain 的 Traced 名单，从 Janelia MaleCNS v1.0 minconf 0.5 连接表重新构建 165,122 个节点之间的全部 25,563,197 条记录，共 124,025,046 个接触。逐条核验了原版 graph_w3 的 10,511,038 条边及计数。额外 15,052,159 条为一或两个接触的边。源文件 SHA-256 见 source.lock.json。图采用 CSR，ptr.npy 为行指针，post.npy 为目标行，counts.npy 为原始接触数。保持原始 ID 顺序。以 ntSign 推断符号乘接触数，再乘统一增益 0.275。没有针对任务拟合连接权重。

神经计算采用 Shiu 风格 LIF，膜时间常数 20 ms、突触时间常数 5 ms、延迟 1.8 ms、不应期 2.2 ms。感觉与身体每 2 ms 交换数据，二者内部步长都是 0.1 ms。默认只有感觉输入，初始感觉细胞电压带固定种子的扰动。无脚本起飞、追逐、转向、步态或扶正。两次运行保持相同种子才可作匹配对照。

## 假设与缺失

- 各突触真实效能、感受器响应、肌肉力学无法从连接表恢复。ntsign.bin 包含预测及不确定递质的连续估计。没有模拟完整电突触、调质、可塑性、发育与内在动机。
- 光线按头部和 4,107 条估计视轴投到简化明暗地平线和暗球。无 FlyVis、图像分类器或目标位置到转向的直连。默认 L1–L5 无偏置，本次测得沉默。--lamina 9 是额外的静息电流假设，仅用于视觉敏感性试验。全场变暗能改变运动活动，暗球试验没有触发逃逸。不能据此称为能识别目标。
- 味觉实验是 100–300 ms 对 23 个 LB3c 感觉细胞施加电流，非自主摄食。只建模一个简化 DM1 气味源。机械输入含触地、关节、载荷及角速度，使用近似转换函数。
- 815 个运动神经元中映射 441 个。缺少的关节保持默认控制。关节位置伺服和弹簧会提供被动支撑。肌肉用统一 25 ms 滤波和 17 Hz 半激活曲线。翅膀用 218 Hz 振荡近似异步肌，幅度由运动神经元调制。没有外加飞行推力或高度控制器。翼拍频率本身是设定值。
- 首版曾翻倒。修正接触适应、感觉初始同步和协同肌叠加后，机械增益 1 和 0.5 仍翻倒，0.25 和 0.125 在 600 ms 内保持直立。选用较大的稳定值 0.25，未调整突触。此值属于人工选择。--muscle 1 可复查翻倒。
- 另一种子 137、2 秒照明试验中，完整输出净位移 11.852 mm，断翅 0.018 mm，断腿 12.478 mm。爪部存在频繁碰地，位移依赖简化翼驱动。未证明生物步态或自主飞行。
- 糖刺激窗口 MN9 有 10 次放电，同光照无糖为 0。气味场景也有 MN9 活动，未证明糖特异性。切断突触或运动输出后，控制量全零，物理轨迹与无输入对照逐帧相同。验证了程序中的因果依赖，未验证活体行为。

## 源与许可

- Janelia FlyEM、Google Research 及合作者，Male CNS v1.0，https://male-cns.janelia.org/ ，CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ 。本实验筛选 Traced 节点、转换格式并添加索引。
- https://github.com/Lulzx/fly-brain ，ba0b4f815c00e81a2ef1f36165df2b1891e5e39c。沿用 bodymap、ntsign、细胞顺序和精简身体模型。上游代码 MIT。https://github.com/TuragaLab/flybody 身体 Apache 2.0。
- https://github.com/nftechie/doomfly ，71ecf53，MIT。复用神经计算 C++ 核与调整为 g++ 的构建脚本。无游戏逻辑。https://github.com/philshiu/Drosophila_brain_model 为动力学参考。
