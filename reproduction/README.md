# 受试成虫和生殖道

[实验约定](PROTOCOL.md) · [回路与论文](../essay.md#932-繁殖实验用了哪几个标本) · [控制输入与结果](../results/reproduction/) · [单体生存清单](../SURVIVAL.md)

这套试验把样本来源分开，连接在运行时参与计算。雄蝇感官、求偶和步行来自 MaleCNS，专门的腹部网络来自 MANC。雌蝇从生殖道传入到子宫运动输出使用同一份 BANC v888 子图。旧模型的 FAFB v783 分支留作参照。精子、性肽和卵在器官中独立记账。腹部计算仍属于投射加生理模型，不能推断真实个体的生育率或寿命。

## 连续配对记录

[指定的 52249 个体](../results/reproduction/held-pair.md)已在同一个体生命周期内完成转移、自然松开、储精、排卵、受精和落卵。可以用[记录页](https://megagimen.github.io/Cyber-Fruitfly/cycle.html)切换两组外力干预和一个未能松开的反例。页面依据触压信号和物质计数分开显示。相邻保存点一般相隔 0.1 或 2 秒，关键物理事件另存。

## 实时观察

打开[求偶与产卵](https://megagimen.github.io/Cyber-Fruitfly/pair.html)后按启动。两只个体没有共享目标、行为状态或激素。相遇不保证接合，接合也不保证转移。按左右键每次回看 10 ms，保留最近 12 秒。更换初态、通路或种子会重新释放。导出的帧包含当前读数和列名。使用「已接收性肽」与关闭 SPR 的对照检查接受行为。单雌选址场景使用给定的成熟卵和预先运行的器官，启动时子宫已有一枚卵，这个短窗不能代替自由双体的完整观察。

[留出双体](https://megagimen.github.io/Cyber-Fruitfly/pair.html?scene=heldA)对应 52249、纵向间距 4.3 mm、横向偏移 0.34 mm。可在同一初态选择[提前机械分开](https://megagimen.github.io/Cyber-Fruitfly/pair.html?scene=heldA&cut=separate)或[中途分开](https://megagimen.github.io/Cyber-Fruitfly/pair.html?scene=heldA&cut=mid)。[两次中断实验](../results/reproduction/interruptions.md)均持续 700 秒。选择「完整输入」不施加这两种外力。

[单雌触压反馈](https://megagimen.github.io/Cyber-Fruitfly/pair.html?scene=probeLaying)使用 53417 号的软面试验初态。紫色小环标出后端与软面接触的位置。终端实测的第 949 步卵在子宫内，第 950 步卵落到外界。可在 9.5 秒附近暂停后用左右键检查。此场景开局已在器官中置入受精卵，不能拿 9.5 秒当作从交配到产卵的时长。

每次更新在 Worker 内运行相同的局部神经和器官模型。关节姿态按运动输出生成，仅作为示意。实际接触在简化身体和末端接触点之间计算，不按画面上的网格相交判断。视角和历史操作不会传入神经系统。

## 运行

下列程序在仓库根目录运行，使用 Node 24 和一个 CPU 进程。一般只需已提交的接触表。代码在 Linux 上使用，无 CUDA 依赖。完整身体采用腿部与翼肌动力学，口器、后端伸展和抓握用简化几何。这里的个体没有运行全图脉冲模型。

```bash
node --max-old-space-size=100 reproduction/bench.mjs --check
node --max-old-space-size=100 reproduction/continuous.mjs develop intact --smoke
node --max-old-space-size=100 reproduction/behavior.mjs
node --max-old-space-size=100 reproduction/behavior.mjs --sites
node --max-old-space-size=110 reproduction/continuous.mjs develop intact 4500
node --max-old-space-size=110 reproduction/continuous.mjs heldA intact 4500 --local
```

前两条核对钳制结果及短时状态树。后两类长测将结果写入 `results/reproduction`。短窗组使用 `--resume` 从最近完成的个体续跑。完整试验每 120 仿真秒保存本机状态树，文件夹由 `CYBER_REPRO_CHECKPOINTS` 或系统临时目录决定。再次运行同一命令时自动核对版本、参数、Node 版本及数据完整性，只解码自己生成的检查点。已经完成的个体保留原件，重新独立复现宜使用另一个干净的工作树。

- `bench.mjs` 研究固定输入下的机制。没有把这些钳制值传入自由个体。
- `behavior.mjs` 的求偶组全程自由运动。选址组的初始卵由恒定营养的独立器官实验产生。它只检验该给定生理状态下的后续运动和落卵。
- `continuous.mjs` 给出同一对成虫的接触历史、激素、神经群和物质守恒。用 `separate` 与 `mid` 替换 `intact` 可在预定时刻施加机械分离。时间并不发送给神经回路。
- `--local` 把终止信号和局部松开反射分开。默认的线性版本仍可复查受困情况。[固定间距对照与 30 秒受试组](../results/reproduction/release.md)另列。
- `mating.mjs --dev --aggregate` 用于检查早期标量腹部模型。原始记录另包含当时输出的累计未满足流量。已修改累加器，不再为耗尽的器官积攒待释放量。

## 重新提取

公开仓库保留小型投射和来源信息。BANC 原表约 418 MiB。生成时按块处理，使用稳定的 888 版字符串 ID，禁止将 18 位编号转成 JavaScript 浮点数。投射数组按目标下标、来源下标、化学突触接触数依次排列。传递方向、递质标记和有效响应符号均可在程序中单独核对。

```bash
export OPENBLAS_NUM_THREADS=1
python3 reproduction/banc_data.py
python3 reproduction/extract_banc.py --check
```

数据来自[BANC 发布资料](https://doi.org/10.7910/DVN/7WTH1N)和[作者公开目录](https://storage.googleapis.com/lee-lab_brain-and-nerve-cord-fly-connectome/README.txt)。下载到仓库外同级的 `banc/888`，也可设置 `CYBER_BANC`。原始对象校验失败时停止，不会以修订过的同名文件替换。用 `--cached` 可以重用本机已筛出的边表，完整复查时省略。

重新提取雄蝇部分前先按[主说明](../README.md)生成 MaleCNS 的原始 CSR 图。另将[MANC 神经元属性](https://storage.googleapis.com/flyem-manc-exports/v1.0/manc-v1.0-neuron-properties.feather)和[MANC 连接](https://storage.googleapis.com/flyem-manc-exports/v1.0/manc-traced-adjacencies-v1.0/traced-connections.csv)放到仓库内或上级对应路径。程序将验证两个文件的 SHA-256。

```bash
python3 tools/data.py
python3 native_fly/build.py
python3 reproduction/extract_male.py
python3 reproduction/extract_abdominal.py --check
python3 reproduction/extract_grip.py --check
```

前一文件放在 `connectome-fly-closedloop/neuron-properties.feather`，后一文件在 `vnc-connectome/downloads/traced-connections.csv`。MANC、BANC、FAFB、MaleCNS 的 ID 空间彼此独立。MANC 的跨标本对照仅使用明确一对一的对应，缺失和多对一情况写入 `abdominal.json`。文件内的配对同源编号是不同标本上的候选，不是额外的突触。

## 软面和错位

[46 场单雌试验](../results/reproduction/sites.md)保留了体内有卵但末端未触底、触底后没有落卵等情况。[额外的上行支路和节律](burrow/PROTOCOL.md)为独立版本。参数依据和未达到活体的部分见[论文笔记](../essay.md#938-产卵器压到硬地以后怎样收回)。

```bash
OPENBLAS_NUM_THREADS=1 python3 reproduction/burrow/reference.py --check
OPENBLAS_NUM_THREADS=1 python3 reproduction/burrow/extract.py --check
for setting in --early --scan --resistance ""; do
  node --max-old-space-size=96 reproduction/burrow/calibrate.mjs $setting --check
done
node --max-old-space-size=96 reproduction/burrow/sites.mjs
node --max-old-space-size=96 reproduction/burrow/sites.mjs --held
python3 tools/sites_report.py --repeat --held
```

原始标注由参考脚本按提交号下载到仓库上级的 `Cury_and_Axel_2023/data`，依赖 NumPy 和 SciPy，可用 `CYBER_BURROW` 指定已有文件夹。只提交统计和文件校验值。后两组试验每场完成后保存，恢复时加 `--resume` 并沿用组别。

[50 场同初态复测](../results/reproduction/sites-repeat.md)使用新的上行支路，保留未交配组 0/8 的退化。以下复核会另外生成包含产卵器触压反馈的连续双体记录，完整试验只调整神经和材料反馈，开局时仍然没有给雌蝇放入精子。两个中断试验的雌性力学版本与 `--local` 一致。

```bash
node --max-old-space-size=110 reproduction/continuous.mjs heldA separate 700 --local
node --max-old-space-size=110 reproduction/continuous.mjs heldA mid 700 --local
node --max-old-space-size=110 reproduction/continuous.mjs heldA intact 4500 --probe
node --max-old-space-size=96 reproduction/burrow/material-clamp.mjs --check
node --max-old-space-size=96 reproduction/burrow/material-trials.mjs
node --max-old-space-size=96 reproduction/burrow/material-trials.mjs --held
```

`--probe` 包含 `--local`，另加入雌蝇的上行通路和掘入反馈。材料对照比较相同解剖通路和驱动下的两种组织响应，见[比较规则](burrow/PROTOCOL.md)。两种解释都要求实际接触和收缩。截取运动开始前的同一段神经信号只能验证可重复性。活体从子宫到排出的力学仍须用直接测量验证。
