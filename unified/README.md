# 同一个世界里的果蝇

[当前观察室](https://megagimen.github.io/Cyber-Fruitfly/?scene=loomLeft)的 39 个初态使用同一 [LensRoom](../radial/active.mjs)。[实验结果](../results/unified/radial/)包括暗盘视觉、双侧传入、中足承重、飞行和饮水。见[重算说明](../radial/README.md)。[前一版](https://megagimen.github.io/Cyber-Fruitfly/contact.html)保留接触化学实验当时的 27 个初态和计算代码。

[视柱实测与局部反馈](OPTIC.md)已在独立的神经模型复测，早期周围抑制有响应，LC10a 的目标尺寸偏好仍未复现。

[重新观察第 3,686.05 秒产下的那枚卵](https://megagimen.github.io/Cyber-Fruitfly/?scene=deposited) · [原始记录](../results/unified/contact/LIFE.md) · [复测](CONTACT.md#从双亲到一枚卵)

开阔地现在有储能 0.49 与 0.89 两种初态，其他设置相同。同一批 4 个种子里，储能 0.49 时均持续离地并复飞，0.89 时四只均未持续离地。

[同伴仍在场的干预](../results/unified/contact/CHOICE.md) · [同场补给](../results/unified/contact/RESOURCES.md) · [开阔地起飞](../results/unified/contact/LIFT.md) · [复测方法](CONTACT.md#living)

[同伴气味对照](CONTACT.md)使用全图中真实的 VA1v 投射输出接入局部求偶模型。左侧「自身化学量」和足部输入分别来自自身与接触到的体表。右侧分开标注局部 P1 和全图 pC1。复核时保留初态、读数和回放。[当前三蝇接触现场](https://megagimen.github.io/Cyber-Fruitfly/?scene=contactA)

[上版三蝇接触现场](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactA) · [新版细胞与接触记录](../results/unified/identity/README.md) · [复算方式](IDENTITY.md)。右侧「神经活动」可以切换常规读数、社交脉冲和帧末群体平均电位。只有雄性接入 MaleCNS 社交分支。雌性仍显示局部模型读数。

[雄蝇羽化 4 小时](https://megagimen.github.io/Cyber-Fruitfly/?scene=youngM) · [雌蝇羽化 36 小时](https://megagimen.github.io/Cyber-Fruitfly/?scene=youngF) · [性成熟对照](../results/unified/maturation.md)。按启动后切换到对应个体，左侧查看发育激素，右侧查看相关神经读数。

[进入观察室](https://megagimen.github.io/Cyber-Fruitfly/)后点「启动」。默认的「果园相遇」有一雄一雌、两处果汁、一处水源和一道墙。先看几秒，再分别切换[饥饿](https://megagimen.github.io/Cyber-Fruitfly/?scene=hungry)和[口渴](https://megagimen.github.io/Cyber-Fruitfly/?scene=thirst)。三组只改变雄蝇的一项初始储备。相同初态使用相同噪声种子 4119，便于复查。切换初态会重置世界。

拖动旋转，滚轮或双指缩放。选择个体看左侧生理量、右侧神经活动。空格暂停，左右键逐帧。最近 1201 帧可回看，事件保留最近 64 项。后台页停止计算。「尽快」按 CPU 能力推进。接合可能持续几十分钟，长时观察可以打开事件记录。手机可用「读数」收起面板。

[场景表](scenes.mjs)只给出个体和物体初态。[世界](world.mjs)每 10 毫秒计算感觉、神经活动、记忆、内部储备和运动。飞行肌和口器用更小步长。视觉来自简化视野、距离和墙体遮挡。保留解剖约束和功能模型，仍有人工增益和力学近似。3D 关节姿态依据运动量绘制。主页面使用长时运行的简化身体，未逐关节求解 MuJoCo，也未仿真全脑每个神经元。单独的[旧版实验室](https://megagimen.github.io/Cyber-Fruitfly/classic.html)仍可访问。

[从卵开始](https://megagimen.github.io/Cyber-Fruitfly/?scene=nursery)放置五枚受精卵。[发育后期](https://megagimen.github.io/Cyber-Fruitfly/?scene=brood)预置六个晚期蛹及一枚晚期卵。「产卵场」预置已交配雌蝇及子宫内一枚受精卵。无存活成虫时跳到下一发育事件或一小时后，出现成虫就恢复运动步长。正常产下的卵走同一[发育过程](time.mjs)。衰老仅反映在随龄存活概率。各龄分布形状、死亡风险和实验条件的适用范围见[论文说明](../essay.md#community)。

[左右触角与局部释放](ANTENNA.md)使用两根触角到同伴腹端的不同距离。两个 il3LN6 神经元均有左、右 DA1 局部区，解剖上的细胞数和突触数不变。此前的单点模型与恒流刺激保留在离线比较。事件回放可跳到缓存内较早或较晚的采样。

## 验证和复算

[完整结果](../results/unified/README.md)包含失败和干预。浏览器现场计算，无预录轨迹。短窗使用新随机种子，长窗仅一个展示初态。独立生存试验的成功率不适用于这个版本。

在装好仓库依赖的 Node 24 环境中运行以下检查。最后一条将全部场景的打包程序输出与源码逐段对照。

```bash
python3 tools/pair_page.py --community
npm run test:community
node --max-old-space-size=114 --max-semi-space-size=2 tools/community_check.mjs --deep
```

早期 75 分钟长窗对应 b278a8d。重新生成实验数据会覆盖归档，建议在独立副本中顺序运行。寿命表复算需要 Python 的 openpyxl 和联网下载原始表格。例行检查仅用预生成分布。

```bash
python3 tools/lifespan_table.py
node unified/life_test.mjs
node unified/maturation_test.mjs
node unified/maturation_pairs.mjs
node unified/sight_test.mjs
node unified/path_probe.mjs
node unified/dispersion.mjs
node unified/open_test.mjs
node --max-old-space-size=112 --max-semi-space-size=4 unified/rival_test.mjs
node --max-old-space-size=115 --max-semi-space-size=4 unified/study.mjs
node unified/competition_probe.mjs
node --max-old-space-size=110 --max-semi-space-size=3 unified/lineage.mjs
python3 tools/transfer_eggs.py
python3 tools/social_report.py
python3 tools/native_report.py
python3 tools/pair_page.py --community
```


## 同伴与子代

[双雄](https://megagimen.github.io/Cyber-Fruitfly/?scene=rivals)和[两雄一雌](https://megagimen.github.io/Cyber-Fruitfly/?scene=trio)按每 10 毫秒的群体脉冲总数显示雄性社交分支。每只雄蝇单独运行全图状态。旧版既往暴露条件保留为阴性对照，未接入长期适应。首次运行多只同场时会从 docs/cns 载入约 48 MiB 压缩数据。图只载入一次。载入失败会提示并停止，不能只复制 index.html。命令行自定义实验须先导入 unified/native_node.mjs。

[早期全图复验](../results/unified/native/README.md)与[旧版记录](../results/unified/social/README.md)分开。重建编号和候选中继时执行 `python3 tools/native_rivals.py --check`，需要 MaleCNS 原始注释和已重建的本地图。放电实验使用预置的压缩全图。验证阈下电位时执行 `node unified/path_probe.mjs`。旧版前扑已停用，历史干预请使用提交 2c4f0d5 复算。

室内实际产下的卵会在原世界发育。独立分养只载入卵、时钟和随机流的初态。普通场景用种子 4119，分养试验用 340171 加卵序号。
