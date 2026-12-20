# 低照度和着陆

[问题来源](../results/night/) · [事前规则](PROTOCOL.md) · [独立开发试验](../results/night/preliminary.md) · [生理和力学依据](../essay.md#940-持续黑暗起飞与着陆伸足)

该目录评估低照度时缺少的感觉和物理反馈。现有 G2 始终运行冻结的 7168eac。这里的分支不替换原始生存试验或改变评分条件。

## 重建异常

运行 `node --max-old-space-size=96 night/reconstruct.mjs`。它以第一场正常个体的原始初态重新模拟 16 小时。每五分钟与原始采样作完整比较，仅把这些样本当成检查依据。每小时在临时目录保存原生 Node 状态树，进程中断可执行相同命令继续。第 15 至 16 小时保留每次完整的起落及首轮飞行确认后约 30 秒的逐步状态。只能使用自己生成的本机状态树。

再运行 `node --max-old-space-size=96 night/incident.mjs`，从上一步保存的同一第 15 小时 20 分状态开始，逐组算至 15 小时 25 分。未改动组与原 48 小时的样本和完整重建的逐次落地记录分别比较。查看[结果](../results/night/incident.md)。复核用 `python3 tools/incident_report.py --check`。

## 原始输入和观测量

- `extract.py` 从 MaleCNS 取出 L3 到 Tm9 的完整有向接触。均匀光照下相同幅度可先投影单位信号。明暗两端为相对量，没有把场景编号或光照时段作为神经输入。
- `contact_map.py` 读取 FlyBody 的关节姿态、四个碰撞椭球和每片翅的惯量。大箱的速度和动能由每个时间块中 20 个连续的高频姿态计算，不能使用 10 毫秒一次的稀疏记录来计算单次翼拍。主表用于试验，小室表只作比较。
- `arista.py` 把两侧触角的几何力矩投影到与身体偏航对齐的坐标系，给出不同关节轴的估计。三个轴和两个来源都保留。只允许空气相对触角的运动进入感受器。
- `current.mjs` 在独立感觉台架上比较运动图案与气流引起的净输入。零水平速度用于估计尺度，同时保留前进 35 mm/s 的读数。飞行姿态、接地成绩和食水都不参与这个校准。
- `power_map.py` 按有向接触寻找气流、翅部负荷至 DNg02、DNa08 和 DNp31 的直接和一步中继投射。翅感觉细胞用已有的根部侧别，保留原始化学接触数和递质估计。`strain.mjs` 先于任何自由飞行测量比较固定压力的符号和幅值。

复查环境依赖与主项目相同。重建解剖需要先取得[原始连接组](../README.md)。姿态和关节模型来自公开仓库。各程序分开运行以限制内存。

```bash
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
python3 night/extract.py --check
python3 night/arista.py --check
python3 night/contact_map.py --endpoint --check
python3 night/contact_map.py --check
python3 night/power_map.py --check
node night/current.mjs --check
node night/strain.mjs --check
```

## 开发运行

按顺序分别运行并保留所有干预。若有中断，可在对应命令后加 `--resume` 从最近一场完成的个体续算。重新计算建议在干净副本中执行。

```bash
node --max-old-space-size=96 night/assay.mjs
node --max-old-space-size=96 night/blank.mjs
node --max-old-space-size=96 night/impact.mjs
node --max-old-space-size=96 night/wind.mjs
node --max-old-space-size=96 night/transient.mjs
node --max-old-space-size=96 night/power.mjs
python3 tools/dusk_report.py --wind --dynamic --load
```

`prior` 随原模型，不新增光感。其余组逐步比较亮度、无图案而有基线的视动输入、翅扫过材料时的反力及能量、气流和压力响应。翅面接触表的初始版本会高估接触，保留为 `--endpoint` 反例。法向量指向墙面，动量响应指向远离接触面的一侧。受力取决于朝向、身体姿态、振幅和实际翼频。碰壁不会直接向神经传递房间坐标，也没有强制离墙。

各神经增益、压力投射、触角动作轴、力学折算和联动时间常数都是模型假设。不同个体和姿态的相位信息不完整，不能把接触表当成活体实测曲线。所有组都需要报告飞行次数和着陆质量。没有起飞不能视为从空中安全降落。

## 在同一模型上复测

[翼负荷与触角反馈](../results/night/sensory.md)从普通场景和异常状态分别计算。无图案时，亮度输入和触角相对气流仍在变化。触角传入经原始接触投射后的信号，可以改变飞行维持通路的兴奋性。该连接位置、增益及两个时间尺度都是模型假设。对照中可以断开这项调制，直接观察着陆。实际运动由神经、肌肉、翅力、环境和支撑共同决定。

`model/` 和 `coupled.mjs` 为数值程序与浏览器共用的模型。其余同名脚本用来准备试验。使用下面的命令复算开发组及原初态的回归。运行 `adverse.mjs` 前需按上文先做本机重建。独立试验方案与命令见[复测方法](VALIDATION.md)，对应[冻结清单](freeze.json)。重复执行不应覆盖已经登记的清单。

```bash
node --max-old-space-size=96 night/sweep.mjs
node --max-old-space-size=96 night/opponent.mjs
node --max-old-space-size=96 night/adverse.mjs
python3 tools/sensory_report.py --adverse
node --max-old-space-size=96 night/checkpoint-test.mjs
node --max-old-space-size=96 night/register.mjs --check
python3 tools/validation_report.py --regression --check
```

[首轮独立复核](../results/night/round1/)仍保留 46/64 的失败结果。看同一个体所有起飞和接触记录可以判断中途未落地、真正复飞与同段着陆。新增的地面气动力估算会在单独版本中检验。旧的三个额外跨昼夜初态只在完成短时验证后启用，不能拿它们填补 G2 的原始分母。

[三个额外存档的复算](../results/night/round1/matched.md)保留了两个高频短跳时段和一个静息时段。原版重算至下一条采样，逐字段核对。省去重新计算最初几十小时的做法只限自己生成的本机存档，不能下载不明来源的 Node 状态树。检查公开记录用 `python3 tools/night_matched.py --check`。
