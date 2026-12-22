# 复查体表、触足与气味

[结果与原始记录](../results/unified/contact/README.md) · [预先列出的条件](contact-plan.md) · [论文](../essay.md#contact) · [原观察室](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactA)

## 如何观察

在「同伴气味对照」中选择[雌雄自然体表](https://megagimen.github.io/Cyber-Fruitfly/?scene=scentMF)，按启动。右栏改为「嗅觉与求偶」。左栏可以展开自身化学量。先查看雄蝇，再换到雌蝇。使用「事件」或左右键回放。与[同一只雌蝇额外携带 cVA](https://megagimen.github.io/Cyber-Fruitfly/?scene=scentAdded)的结果比较。再试[双雄自然体表](https://megagimen.github.io/Cyber-Fruitfly/?scene=scentMM)与[去除 cVA](https://megagimen.github.io/Cyber-Fruitfly/?scene=scentBare)。四组只改变初始个体与体表化学量。没有按场景名称选控制器。

局部 P1 是求偶模型的连续活动量。全图 pC1 表示从 148 颗相关细胞直接读取的脉冲或电位。两个数来自不同计算。雄蝇原始连接图中 v2LN36 会影响 VA1v 投射神经元的放电，后者通过已登记的接触矩阵参与局部求偶回路。没有将 P1 的受体方向试验或面积对照作为观察室的默认权重。

## 日常核对

需要 Node 24、Python 3.11 和仓库 npm 依赖。下面分别检查化学量和连接干预、现版网页和历史网页。一次只运行一个整图任务更节省内存。网页用浏览器 CPU 计算，不依赖 CUDA。

```bash
npm run test:contact
npm run test:community
npm run test:archive
```

日常检查重算所有合成气味、指定的运动对照及部分较长的感觉重放，校验全部实验记录。历史网页是 8dfe757 的成品，另行读取当时的条件和记录。现版的独立对照包括六组 4.5 秒的短窗及四个新场景。同一场景会按相同初态重新计算，不会播放保存下来的动作。

## 复算完整实验

在单独副本运行以下命令会覆盖相应归档。前四项使用同一张连接图计算。几种电流方向是离线比较条件，P1 身份和活性并未由结果反推。

```bash
node unified/cuticle_test.mjs
node unified/contact_assay.mjs
node unified/area_assay.mjs
node unified/duration_assay.mjs
node unified/court_inputs_test.mjs
node unified/contact_replay.mjs
node unified/area_replay.mjs
node unified/contact_rate.mjs
node unified/va_assay.mjs
node unified/va_body.mjs
node unified/va_holdout.mjs
python3 tools/pair_page.py --community
node --max-old-space-size=112 --max-semi-space-size=2 tools/community_check.mjs --collect
python3 tools/chemical_report.py
```

运行中断时，以下脚本可以在相同程序和输入版本下使用独立临时进度文件。首次运行前先设置环境变量，重试时用同一文件加 `--resume`。不要跨版本共用进度。保存的是已完成的试验，不是部分试验中的神经状态。

|脚本|环境变量|
|---|---|
|court_inputs_test|CYBER_COURT_PROGRESS|
|contact_replay|CYBER_CONTACT_PROGRESS|
|area_replay|CYBER_AREA_PROGRESS|
|contact_rate|CYBER_RATE_PROGRESS|
|va_body|CYBER_VA_PROGRESS|
|va_holdout|CYBER_VA_PAIR|

单独运行 `node unified/contact_life.mjs` 会对果园的同一对成虫连续计算 4,500 模拟秒。可设置 CYBER_LIFE_PROGRESS 保存每分钟的统计，程序中断后需从同一初态复跑。完成时才产生 life.json。该记录独立于旧版 75 分钟实验。

## 从公开的原始数据检查

按[全图说明](../native_fly/README.md)准备 MaleCNS v1.0、连接组及 FlyBody。附加依赖为 numpy、scipy、pandas、pyarrow、openpyxl、opencv-python、MuJoCo 3.3.7 和 Poppler 的 pdfimages、pdftoppm、pdftotext。坐标与突触数据来自 [Janelia FlyEM、Google Research 和合作者](https://male-cns.janelia.org/download/)，许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。不同分辨率的原图、论文和原始样本留在下载缓存中。公开的是提取结果、接触数、来源及核验程序。

```bash
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
export CYBER_CONTACT=/tmp/fruitfly-contact CYBER_SURFACE=/tmp/fruitfly-area
python3 tools/contact_table.py --check
python3 tools/contact_data.py --check
python3 tools/coat_data.py --check
python3 tools/va_contacts.py --check
python3 tools/contact_area.py --check
python3 tools/leg_oracle.py --proximal --check
python3 tools/leg_oracle.py --integrated --check
```

体表量来源是两篇研究里的 Canton-S 均值。换算假设、图表误差、外周记录与模拟中央放电之间的差异见[身体与受器](../results/unified/contact/PHYSICAL.md)。同一只雄蝇内的化合物和两个本体间的材料分别记账。检测到目标的位置、受器活动和转向或鸣唱事件需分别看待。

<a id="living"></a>

## 补给、追逐和复飞的同场复测

[场景和干预约定](living-plan.md)沿用历史种子。结果分别为[摄入和墙体绕行](../results/unified/contact/RESOURCES.md)、[飞行动力](../results/unified/contact/LIFT.md)、[神经干预](../results/unified/contact/CHOICE.md)。日常核对使用 `npm run test:living`，重放一部分短窗与两场完整开阔地，另核对所有记录的时长、抽样、范围和跨表一致性。全量重算在独立副本执行以下命令。

```bash
node --max-old-space-size=114 --max-semi-space-size=3 unified/living_assay.mjs
node --max-old-space-size=104 --max-semi-space-size=2 unified/lift_trace.mjs
node --max-old-space-size=114 --max-semi-space-size=3 unified/choice_probe.mjs
node --max-old-space-size=114 --max-semi-space-size=3 unified/choice_probe.mjs --minute
python3 tools/living_report.py --minute
```

可通过 CYBER_LIVING_PROGRESS 和 CYBER_CHOICE_PROGRESS 设定各自的临时文件。用相同输入重启时加 `--resume` 即可保留已完成的整场。不同版本和不同时长不能共享进度。

## 从双亲到一枚卵

[75 分钟连续试验](../results/unified/contact/LIFE.md)在初次运行时 840 秒后中断，保存的独立检查点为 [prefix_840.json](../results/unified/contact/prefix_840.json)。相同版本从零重跑后每一项都相符。归档的主记录只在完整运行后写入。全量复算和日常测试分别如下。

```bash
node --max-old-space-size=112 --max-semi-space-size=3 unified/contact_life.mjs
python3 tools/transfer_eggs.py --contact
python3 tools/living_report.py --life --minute
npm run test:contact-life
```

日常检查只重放起始的 4.5 秒、所有卵的独立发育和子代的头 30 秒，再验证完整记录与中断记录、资源复测的共同部分。双亲场不会自动变成苗圃。在[分养场景](https://megagimen.github.io/Cyber-Fruitfly/?scene=deposited)中只导入当时已知的初态，后续性别、存活、行为和摄入由程序重新计算。分养期间没有双亲，发育期使用参考饲养条件下的分布。
