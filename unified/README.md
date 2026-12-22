# 同一个世界里的果蝇

[雄蝇羽化 4 小时](https://megagimen.github.io/Cyber-Fruitfly/?scene=youngM) · [雌蝇羽化 36 小时](https://megagimen.github.io/Cyber-Fruitfly/?scene=youngF) · [性成熟对照](../results/unified/maturation.md)。按启动后切换到对应个体，左侧查看发育激素，右侧查看相关神经读数。

[进入观察室](https://megagimen.github.io/Cyber-Fruitfly/)后点「启动」。默认的「果园相遇」有一雄一雌、两处果汁、一处水源和一道墙。先看几秒，再分别切换[饥饿](https://megagimen.github.io/Cyber-Fruitfly/?scene=hungry)和[口渴](https://megagimen.github.io/Cyber-Fruitfly/?scene=thirst)。三组只改变雄蝇的一项初始储备。相同初态使用相同噪声种子 4119，便于复查。切换初态会重置世界。

拖动旋转，滚轮或双指缩放。选择个体看左侧生理量、右侧神经活动。空格暂停，左右键逐帧。最近 1201 帧可回看，事件保留最近 64 项。后台页停止计算。「尽快」按 CPU 能力推进。接合可能持续几十分钟，长时观察可以打开事件记录。手机可用「读数」收起面板。

[场景表](scenes.mjs)只给出个体和物体初态。[世界](world.mjs)每 10 毫秒计算感觉、神经活动、记忆、内部储备和运动。飞行肌和口器用更小步长。视觉来自简化视野、距离和墙体遮挡。保留解剖约束和功能模型，仍有人工增益和力学近似。3D 关节姿态依据运动量绘制。主页面使用长时运行的简化身体，未逐关节求解 MuJoCo，也未仿真全脑每个神经元。单独的[旧版实验室](https://megagimen.github.io/Cyber-Fruitfly/classic.html)仍可访问。

[从卵开始](https://megagimen.github.io/Cyber-Fruitfly/?scene=nursery)放置五枚受精卵。[发育后期](https://megagimen.github.io/Cyber-Fruitfly/?scene=brood)预置六个晚期蛹及一枚晚期卵。「产卵场」预置已交配雌蝇及子宫内一枚受精卵。无存活成虫时跳到下一发育事件或一小时后，出现成虫就恢复运动步长。正常产下的卵走同一[发育过程](time.mjs)。衰老仅反映在随龄存活概率。各龄分布形状、死亡风险和实验条件的适用范围见[论文说明](../essay.md#community)。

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
node unified/dispersion.mjs
node unified/open_test.mjs
node --max-old-space-size=112 --max-semi-space-size=4 unified/rival_test.mjs
node --max-old-space-size=115 --max-semi-space-size=4 unified/study.mjs
node unified/competition_probe.mjs
node --max-old-space-size=110 --max-semi-space-size=3 unified/lineage.mjs
python3 tools/transfer_eggs.py
python3 tools/social_report.py
python3 tools/pair_page.py --community
```


## 同伴与子代

[两只雄蝇](https://megagimen.github.io/Cyber-Fruitfly/?scene=rivals)和[既往气味暴露](https://megagimen.github.io/Cyber-Fruitfly/?scene=familiar)只改变初始暴露史。选 0.1× 或从「事件」回看前扑。体表 7-T 需要足够靠近，cVA 可以在较远处起作用。[两雄一雌](https://megagimen.github.io/Cyber-Fruitfly/?scene=trio)让求偶、攻击和觅食同时运行。真实的嗅小球接触计数可用 `python3 tools/social_contacts.py --check` 复核，需已重建的 MaleCNS 图与 NumPy。攻击调节及肌肉输出是功能模型。

[本轮结果](../results/unified/social/README.md)对应视觉和竞争回路更新。历史长窗、干预和成熟数据分别保存在原目录。例行检查会重新计算部分条件，完整复算按上面的命令运行。室内真实产下的卵会在原世界继续发育。活成虫存在时不会加速发育时钟，多日混养的 CPU 成本很高。独立分养实验只导入卵的初始状态，不导入动作、孵化或羽化结果。分养入口从独立培养开始时的时钟和随机状态恢复。普通场景用种子 4119，分养试验使用预先登记的 340171 加卵序号。
