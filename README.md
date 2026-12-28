# Cyber-Fruitfly · 数字果蝇观察室

**局部神经回路实验版 65bb70b**　[食物和纯水](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=life&v=65bb70b) · [半微升糖滴](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=dropHalf&v=65bb70b) · [同伴相遇](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=orchard&v=65bb70b) · [快速逼近](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=loomFast&v=65bb70b)

选场景后点「启动」。左边显示体水、能量和激素，右边可切换神经读数。暂停后按左右方向键逐帧看，点「口器」观察唇瓣。所有场景使用同一控制器，页面自带局部感觉网络，不下载整脑数据。DSK 是相对饥饿基线的调制估计。

此版在自由生活场景中能先饮水、再从两个食物盘取食。长时间留在甜液旁会过量摄入。短时相遇中出现过很弱的弯腹，独处中也有该回路的零星放电。完整自主生存和繁殖仍未通过。详见[受控测量](audit/CIBARIUM.md)、[打包检查](results/audit/phase15am_worker.json)、[浏览器检查](results/audit/phase15am_browser.json)与[进度记录](ping.md)。

**自主生活预览**　[快速逼近](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=loomFast&v=bc4b139) · [食物和纯水](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139) · [无纯水对照](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=lifeNoWater&v=bc4b139) · [同场两只](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=lifeShared&v=bc4b139)

选场景后点「启动」。想看起飞时，选「快速逼近」，在前半秒暂停，按左右键逐帧回放。右边切到「六足与飞行」，看神经活动、翼拍和气动力。想看取食时，选「食物和纯水」，点「口器」放大。当前版本这只果蝇在 15.75 秒开始吞食，17.59 秒体水和能量同时超过初始值。前两分钟没有喝纯水或飞行。时间为仿真时间。实测与限制见 [交付记录](DELIVERY.md)。

[场景怎么看与怎样验收](results/integrated/GUIDE.md)　场景下方点「怎么看」可暂停，查看判据、同初态记录和对照组。

[进入观察室](https://megagimen.github.io/Cyber-Fruitfly/) · [复眼与起跳](https://megagimen.github.io/Cyber-Fruitfly/?scene=loomLeft) · [口渴独处](https://megagimen.github.io/Cyber-Fruitfly/?scene=thirstSolo) · [有同伴的缺水雄蝇](https://megagimen.github.io/Cyber-Fruitfly/?scene=thirst)

**新版首页使用统一控制器。** 默认打开「墙后的果实」。选好场景按「启动」，左边看激素和身体，右边选「感觉与运动」比较减速、后退、左右转向和伸吻。切到「甜味神经空间图」可点选当前放电细胞。左右键按 10 ms 查看成虫活动。首个多体场景按需加载社交回路，计算速度随机器而变。

[验收范围](ACCEPTANCE.md) · [同版本测试](results/integrated/) · [墙后双体](https://megagimen.github.io/Cyber-Fruitfly/?scene=screenPair) · [水盘](https://megagimen.github.io/Cyber-Fruitfly/?scene=pool) · [开阔地](https://megagimen.github.io/Cyber-Fruitfly/?scene=open) · [已交配雌蝇](https://megagimen.github.io/Cyber-Fruitfly/?scene=lay)

### 历史版本

[独立的全图实验页](https://megagimen.github.io/Cyber-Fruitfly/central.html)保留用于比较神经传播。历史成绩仅代表各自的身体与参数。

**[液滴观察室 · 49 个初态](https://megagimen.github.io/Cyber-Fruitfly/droplet.html?scene=dropHalf)**　点「口器」再点「启动」，在「事件」里跳到首次取液或首次吞咽。暂停后按左右键每次移动 10 ms。对比 [0.5 µL 水滴](https://megagimen.github.io/Cyber-Fruitfly/droplet.html?scene=dropTaste)和 [0.6 µL 水滴](https://megagimen.github.io/Cyber-Fruitfly/droplet.html?scene=dropSip)。这个版本用 549 颗细胞的局部甜味图和独立的连续水味投射，保留较早的合并口器动作。[读数与范围](results/unified/meniscus/VIEW.md)

**[口器近景预览](https://megagimen.github.io/Cyber-Fruitfly/labella.html?scene=pool)**　点“口器”和“启动”，再从“事件”选择首次取液或首次吞下。暂停后按左右方向键逐帧看唇瓣。左侧显示身体和激素，右侧显示本步取液、口腔存量、实际吞咽和神经读数。另有[果汁](https://megagimen.github.io/Cyber-Fruitfly/labella.html?scene=fruit)、[墙后食物](https://megagimen.github.io/Cyber-Fruitfly/labella.html?scene=screen)和[刚羽化的翅膀](https://megagimen.github.io/Cyber-Fruitfly/labella.html?scene=unfold)。这份预览正在进行全部场景的复核。

[复眼版](https://megagimen.github.io/Cyber-Fruitfly/optic.html)的 39 个初态共用一套计算程序，左右方向键每次走 10 ms。右栏选「复眼与起跳」，可同时看左右眼亮度、局部神经活动、足部支撑和翼力。雄蝇有同伴时才额外运行社会支路的 MaleCNS 全图。运动和生理仍是实测接触与局部模型的组合。CPU 可运行。

[复眼版 44 场一分钟复测](results/unified/radial/LIVING.md)里，56 只次均存活。墙后取食 4/4，均走过去。低储能开阔地复飞 4/4，饱足开阔地起飞 0/4。口渴独处时 3/4 喝到水，有同伴时 1/4。[动态物体](results/unified/radial/BODY.md)仅 2/39 有短暂飞行，仍未复现实蝇快速逃逸。另有[视觉测量、断路与论文](results/unified/radial/)和[重做说明](radial/README.md)。

[复眼果园的 75 分钟](results/unified/radial/LIFE.md)从同一对成虫开始。第 4 分 1.27 秒接合，25 分 55.48 秒分离，63 分 3.54 秒排出一枚受精卵。观察结束时双亲仍存活。雄蝇在第 70 至 80 秒之间起落一次，雌蝇没有起飞，两只都没有吞水或进食。求偶仍有局部神经模型参与。

**神经回路复核**　[同样的感觉输入，换一张图还会吞咽吗](results/unified/meniscus/RECRUITMENT.md) · [真实饮水实验和模型为什么不同](results/unified/dew/README.md) · [唇瓣关节的动作测量](results/unified/bristle/README.md) · [饥饿和雄性攻击的共同入口](results/unified/mushroom/README.md)。这些实验证据与[历史生存成绩](SURVIVAL.md)分开记录。

### 早期版本的对应实验

[27 场景版留存的受精卵](https://megagimen.github.io/Cyber-Fruitfly/contact.html?scene=deposited) · [开阔地，饱足](https://megagimen.github.io/Cyber-Fruitfly/contact.html?scene=openFed) · [双亲和子代记录](results/unified/contact/LIFE.md)

点击「启动」。分养时没有成虫，发育时钟会快进。新成虫出现后恢复 10 ms 步长。卵来自 75 分钟果园试验的第 61 分 26 秒。双亲都活到观察结束，但均未摄入或持续离地。分养子代在模型中羽化后 30 秒内吞入 5.11 nL 果汁。

[饥饿果园](https://megagimen.github.io/Cyber-Fruitfly/contact.html?scene=hungry) · [口渴果园](https://megagimen.github.io/Cyber-Fruitfly/contact.html?scene=thirst) · [墙后果实](https://megagimen.github.io/Cyber-Fruitfly/contact.html?scene=screen) · [开阔地](https://megagimen.github.io/Cyber-Fruitfly/contact.html?scene=open)

[体表接触版的 44 场复测](results/unified/contact/RESOURCES.md)中，饥饿雄蝇 4/4 吃到果汁。口渴雄蝇单只时 4/4 喝水，有同伴时为 1/4。[切断追逐与求偶支路](results/unified/contact/CHOICE.md)后，不同种子反应不同。开阔地储能 0.49 的 4 只都曾复飞，0.89 的 4 只均未持续离地。详见[逐步检查](results/unified/contact/LIFT.md)。每场 60 模拟秒。

[雌雄自然体表](https://megagimen.github.io/Cyber-Fruitfly/contact.html?scene=scentMF) · [雌蝇增加 cVA](https://megagimen.github.io/Cyber-Fruitfly/contact.html?scene=scentAdded) · [双雄自然体表](https://megagimen.github.io/Cyber-Fruitfly/contact.html?scene=scentMM) · [双雄去除 cVA](https://megagimen.github.io/Cyber-Fruitfly/contact.html?scene=scentBare)

点击「启动」，选「嗅觉与求偶」，对比同一位置改变同伴体表气味后的鸣唱。在六组独立起点的双雄对照中，断开 v2LN36 到 VA1v 的 761 个真实突触接触后，12 只雄蝇都增加了鸣唱。下游保留局部 P1 和翼肌模型。全图 pC1 在这些试验中未放电。详见[完整结果](results/unified/contact/README.md)与[复算方法](unified/CONTACT.md)。

**[21 场景版三蝇接触复验 A](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactA)** · [B](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactB) · [C](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactC) · [D](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactD) · [细胞编号、触碰和断路](results/unified/identity/README.md)

点击「启动」，用「事件」定位雄蝇 1 的 AN05B023a 首次放电。A 组在 1.97 秒窗口记录到该事件。方向键逐帧检查右前足接触和 PPN1 膜电位。四组场景只保存初始位置、朝向和随机状态。C、D 没有出现下游放电。已接入的是候选接触抑制通路，自主扑击仍未复现。

[双侧嗅觉复验](results/unified/antenna/README.md)已接入同一观察室。左侧分别显示两根触角的 cVA 估计诱发频率，右侧可查看 il3LN6 在两侧的局部输出。点击「事件」可在已经计算的帧之间来回跳转。该分支未通过双侧气味定位与自主攻击验证。[复算方法](unified/ANTENNA.md)

**[雄性社交全图初次复验](results/unified/native/README.md)** 已撤下人工扑击模型。多只同场首次加载约 48 MiB 连接数据，须通过 HTTP 提供完整 docs 目录。可以在[双雄观察室](https://megagimen.github.io/Cyber-Fruitfly/?scene=rivals)查看放电。尚未复现自主扑击。其他行为仍含局部功能模型。

[果园子代分养](https://megagimen.github.io/Cyber-Fruitfly/?scene=founders) · [双雄](https://megagimen.github.io/Cyber-Fruitfly/?scene=rivals) · [历史暴露对照（暂无慢适应）](https://megagimen.github.io/Cyber-Fruitfly/?scene=familiar) · [两雄一雌](https://megagimen.github.io/Cyber-Fruitfly/?scene=trio) · [旧版生活史与失败记录](results/unified/social/README.md)

「果园子代」从早期长时实验中亲代实际产下的受精卵开始，按启动后现场计算发育。卵期、幼虫和蛹使用统计模型，首只成虫羽化后恢复 10 ms 神经步长。分养不等同于亲代和子代连续共同生活。主果园的长期复飞和多需求补水仍待解决。

[雄蝇羽化 4 小时](https://megagimen.github.io/Cyber-Fruitfly/?scene=youngM) · [雌蝇羽化 36 小时](https://megagimen.github.io/Cyber-Fruitfly/?scene=youngF) · [性成熟对照](results/unified/maturation.md)。按启动后切换到对应个体，左侧查看发育激素，右侧查看相关神经读数。

**[打开统一观察室](https://megagimen.github.io/Cyber-Fruitfly/)**，选一个初态，按「启动」。25 个场景共用同一套身体与神经计算。前三项只改变雄蝇的能量或体水。可查看[操作与模型边界](unified/README.md)、[同场 75 分钟及对照实测](results/unified/README.md)和[发育与寿命依据](essay.md#community)。下面保留各阶段的独立实验和[旧版观察室](https://megagimen.github.io/Cyber-Fruitfly/classic.html)。

[自主生存追踪清单](SURVIVAL.md) · [回路与论文依据](essay.md) · [实验记录](results/world/)

[启动观察室](https://megagimen.github.io/Cyber-Fruitfly/) · [自选飞行冲击](https://megagimen.github.io/Cyber-Fruitfly/physics.html?trial=lab) · [身体物理回放](https://megagimen.github.io/Cyber-Fruitfly/physics.html) · [激素干预](https://megagimen.github.io/Cyber-Fruitfly/hormones.html) · [条件化实验](https://megagimen.github.io/Cyber-Fruitfly/learning.html)

[实时运行自主生活小室](https://megagimen.github.io/Cyber-Fruitfly/adult.html) · [逐时查看体水、能量、激素和神经活动](https://megagimen.github.io/Cyber-Fruitfly/life.html) · [两昼夜试验的全部记录](results/cohort/README.md) · [站稳与脱困](results/life/recovery.md) · [障碍后觅食](results/life/obstacles.md) · [耗尽后换源](results/habitat/refeed.md) · [求偶与产卵实验](https://megagimen.github.io/Cyber-Fruitfly/pair.html) · [生殖回路和断路记录](results/reproduction/README.md)

## 移动的墙挡住果汁时

[从原相位启动](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=95387&phase=0) · [只把墙错开半个周期](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=95387&phase=2) · [同一相位遮挡墙面](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=95387&phase=2&arm=occluded)

三种条件使用同一个初态。按启动后实时演算。点击下方的事件可跳到首碰、离开墙后、触唇或第一次真正咽入。按住 Shift 用方向键可以看每 0.5 ms 的关节姿态。原相位有碰撞，错开半周期的例子 3.44 秒才首次吞咽，原有回路在这个相位更早吞咽但碰过墙。这里保留[成对的成功与失败](observe/screens/README.md)，只演示相位和视觉输入能怎样改变结果。

## 观察一只成虫如何维持生活

[两批各 42 场的追踪结果](SURVIVAL.md) · [第二批水源接触逐步核对](results/survival2/water.md) · [失败个体的触觉对照](results/survival2/follow.md) · [原地微量取食](results/survival2/edge.md)

在[自主生活小室](https://megagimen.github.io/Cyber-Fruitfly/adult.html)选一个场地，按启动。浏览器在本地运行[同一份长时求解器](habitat/world.mjs)，可切换 42 个预先登记的初态，查看体水、激素、神经活动、库存和真实摄入。默认是正常供给，选双蝇可分别查看两个个体。点击「跟随」放大，左右键每次移动一个积分步。速度和视角不作用于神经。无需 CUDA。早期关节观察室仍单列，两者的[运动偏差](results/habitat/agreement.md)和[正式验收范围](SURVIVAL.md)均有记录。

想看喝水时，可以从[第三场地的单水源对照](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=3-01-noFood)启动。Node 24 的记录中，39.45 秒首次触液并抽入口腔，39.55 秒开始吞咽。每步抽入和实际吞咽在屏幕底部分开。它能喝水，后来仍会因缺食死亡。浏览器硬件可能导致轨迹分离。[正式时间轴](https://megagimen.github.io/Cyber-Fruitfly/life.html)按 5 分钟抽样，事件时刻保留原值。

> **想观察起飞与着陆，可以打开[第 4 秒关灯](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=light-dusk)**，按启动，暂停后用左右键逐步查看。只控制外部照明，动作在浏览器中实时计算。左侧下方可看触角、竖直气动力和速度，右侧展开“着陆与起飞”可看下行读数。还可以比较[持续黑暗](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=light-dark)、[断开气流维持调制](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=light-signal)与[原暗处对照](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=light-legacy)。这五种 75 秒试验共用一个开发初态。[原有 42 场](results/cohort/)保留冻结版本，分开复核。

**第二轮飞行复测**可从[持续暗处](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=floor-dark)开始。左侧选择初态和风况，再试[撤下近地力](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=floor-noGround)、[断开振翅维持调制](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=floor-noCoupling)或[第 4 秒关灯](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=floor-transition)。还可打开[带食水和屏障的两昼夜初态](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=life-floor-1)。这些是从头运行的独立场景，原有 42 场仍使用原来的控制器。详见[复测说明](observe/adult/)和[全部 132 场短窗记录](results/night/floor1/)。

**第三批的同一初态**有[正常记录](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-01-normal&s=94500)、[缺食记录](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-01-noFood)和[无热量甜液记录](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-01-sweetOnly)。记录页以五分钟为间隔，另有实际摄入时间和终点。点「3D 重跑」从原初态计算。第三批 42 个初态都可实时重算，只有已核对的场次才会出现在记录页。缺食组中出现了[先失水死亡的反例](survival3/DEPRIVATION.md)，本批不能通过联合验收。

**第二批实时重跑**可以从[第三场地 10 号](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=v2-3-10-normal)、[同场地 01 号](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=v2-3-01-normal)和[双体第 2 只](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=v2-2-11-shared&fly=1)进入。浏览器只接收场景参数，点击启动后从头计算。已结束的[长时记录](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v2-3-10-normal&s=169200)可直接跳到指定时刻。第二批 30 只正常单体中 29 只存活，22 只通过生活判据。第一场地只有 3 只通过，仍未通过联合验收。

## 能绕过墙去吃食物吗？

[从清出墙后那一帧开始看](https://megagimen.github.io/Cyber-Fruitfly/flight-food.html?seed=921193&side=1&arm=noContrast&s=7.43)。可拖动旋转、滚轮缩放，用左右键看相邻采样，或点击下方的起落和吞咽时间。页面按需加载一场数据，虫体只表示位置和朝向。第 7.43 秒它已经从墙侧飞过，第 13.21 秒落地时仍距果心 29.94 mm。它又飞了一次，到第 42.17 秒才第一次吞咽。

这例来自[28 场对照](results/life/optic-field.md)中单独解除罗盘压制的一组。该组 6 场有 1 场完成先空中清出、再落地和实吞。额外接入 DNp15 的主条件 6 场里是 0 场。可在同一时刻切换神经条件，比较[连接表](optomotor/contacts.json)和[力学方向测试](results/life/slip.md)。

地面主动避让可比较[有视觉](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=136147&phase=2&side=1&arm=intact)、[遮住移动墙](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=136147&phase=2&side=1&arm=occluded)与[另一个会碰撞的初态](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=89179&phase=0&side=1&arm=intact)。这是关节身体实时计算的场景。[全部 48 场](results/life/phases.md)中只有两组符合提前避碰并实际吞咽的配对条件。

## 房间大小和黑暗怎样影响生存？

同样的第 12 号初态在[原箱](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=life-floor-1&s=140400)、[外壁和顶面外移 100 mm](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=life-room-1&s=140400)和[另加触角接触](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=life-antenna-1&s=140400)时走出了不同轨迹。第一只在原箱与触角组均未活满两天，扩大空间后活满 48 小时。扩大空间也暴露了[夜间高速着地](results/night/descent.md)。单个成功场景不代表满足[自主生存的全部条件](SURVIVAL.md)。

## 可以看到从相遇到落卵的全过程吗？

[打开 75 分钟时间轴](https://megagimen.github.io/Cyber-Fruitfly/cycle.html)或[直接跳到卵排出前后](https://megagimen.github.io/Cyber-Fruitfly/cycle.html?run=continuous-motor-heldA-intact&s=3675.07)。用左右键看前后两条保存记录，也可切换到提前分开和转移中断的对照。[同一对成虫的连续记录](results/reproduction/held-pair.md)从两只身体分开开始，雌蝇已有成熟卵，子宫和储精器官为空。第 61 分 15.07 秒，第一枚受精卵实际落到软面。这里没有模拟孵化。时间轴只画已保存的真实坐标和读数。[实时场景](https://megagimen.github.io/Cyber-Fruitfly/pair.html?scene=heldA)从头进行 3D 计算。

[六场对照](results/reproduction/continuous.md)还可以查看[加入掘入反馈](https://megagimen.github.io/Cyber-Fruitfly/cycle.html?run=continuous-probe-heldA-intact&s=3689.53)后晚 14.46 秒排出卵的记录。另一个起点的[原版本](https://megagimen.github.io/Cyber-Fruitfly/cycle.html?run=continuous-develop-intact&s=4499)在结束时仍未松开，[加入局部抑制后](https://megagimen.github.io/Cyber-Fruitfly/cycle.html?run=continuous-motor-develop-intact&s=3678.98)完成转移、分离和落卵。

## 能自己飞、落地再起飞吗？

[连续飞行和着陆](results/habitat/flight.md) · [爬墙与负荷反馈](results/life/incline.md) · [从墙面离地](results/life/peel.md) · [长时模型的误差](results/habitat/agreement.md)

用 6 个留出初态和 2 种风况做 12 场 75 秒小室试验，每场都出现了至少一次持续飞行、减速、伸足、落地承重和复飞。这个结果来自带飞行肌放电的长时求解器。滚转和翻身另外用关节身体测试。两者的局限见生存清单。

## 能记住刚才的食源吗？

[连续摄入、奖赏反转和消退](results/habitat/memory.md) · [跨昼夜的初试与失败](results/habitat/) · [感官对照](results/life/sensory.json)

短程试验中，移去无味液滴后 9/12 离开并返回。切断 PFNd 后只有 1/12。局部搜索和跨昼夜使用低成本身体，观察室的关节模式另测。[第一批 42 场](results/cohort/)已达到登记的生活判据，暗期着陆仍有系统性异常。[第二批](results/survival2/)将飞行和生活放在同一配置下验证。

## 昼夜与清洁

[夜间唤醒](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=night&mode=body&seed=97111&energy=85) · [清晨对照](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=morning&mode=body&seed=97111&energy=85) · [分区清洁](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=groom&mode=body&seed=17743) · [身体维护与检查点](results/life/README.md)

夜间场景先让光照驯化回路。启动后到环境菜单按“振动 5 秒”，观察唤醒驱动和腿部运动。清洁场景可以在左侧读到各部位残留尘量。慢回路测试和短时关节试验分别记录，未把光照预适应时长当作个体存活时间。

## 水与食物 · 保持场景不变，只改体内状态

[缺水](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=vinegar&mode=body&energy=85&hydration=64&vision=static&seed=58963) · [饥饿](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=vinegar&mode=body&energy=32&hydration=94&vision=static&seed=58963) · [全图与局部断路](results/world/decision.md) · [能量和营养](results/world/reserves.md)

在醋香场景，同一个种子可以分别观察纯水和果实的首次吞入。普通水果和醋香果实分开验证。普通水果也会释出水汽，缺水组在普通水果旁的独立复测为 0/6 喝到纯水。全部失败样本保留。

## 饮水实验 · 缺水后会去找水吗？

[近水源](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=water&seed=495) · [水足对照](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=hydrated&seed=495) · [远水源](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=seekWater&seed=495) · [水与果实](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=choice&seed=36437) · [实验和缺口](results/world/water.md)

蓝色圆片是无糖水。按启动后可以暂停，用左右箭头逐帧查看饮水量、吸收量和 ISN、BiT 候选活动。在环境菜单中可以分别调整能量和体水。近水源从前足可接触范围开始，远水源必须自己接近。在新种子的单水源左右互换试验中，完整组 6/6 喝到，关闭湿度感受后 0/6。自由活动 300 秒体水从 64% 回升到 82.71%，仍低于 94% 的参考水位。计算资源有限可用[局部回路与关节身体](https://megagimen.github.io/Cyber-Fruitfly/classic.html?mode=body&scene=water&seed=495)。

## 0.4 · 落地以后还会再飞吗？

**[看它降落后再次起飞](https://megagimen.github.io/Cyber-Fruitfly/long.html?event=again)**。这段记录从第一次落地前开始播放。75 秒里它飞了 5 段，落地后自行复飞 4 次，累计在空中 56.26 秒，没碰侧壁或顶盖。左右键每步 10 ms，配合 Shift 可看 0.5 ms 的姿态。使用的是实验设置，首页默认仍为小观察室。

[另六个新初态的微风对照](results/world/extended-chamber.md)各运行 30 秒，六场都在落地后再次起飞，且都至少有一段连续 5 秒以上的飞行，期间胸部距所有表面至少 4 mm。使用同一标本的不同初态无法代表物种总体。

**比较同一初态下的四种设置。** [打开飞行箱 3D 记录](https://megagimen.github.io/Cyber-Fruitfly/hall.html?event=flight)。种子 495 在 0.79 秒离地，到第 12 秒仍在飞。点“全景”看已飞过的轨迹，切换左上角四组对照，可以在同一时刻比较有没有碰到顶盖。这个试验同时启用了候选 PAM 慢调制、横纹场地和先限动力的机翼模型。两项候选机制都要显式打开，也可以[从同一个初态现场计算](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=495&vision=l2&habitat=bands&limit=power&cut=slowPAM)。

打开[静风空场，种子 495](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=495&jump=tdt&vision=l2)，按启动。场内没有食物、移动目标、同伴或外加暗影。使用默认的脉冲跳肌、负荷反馈和 L2 视觉适应，在 Node.js 的 12 秒记录里，果蝇在 **0.79、4.47、8.14 秒**离地，累计在空中 1.53 秒。换种子或运行环境，运动过程会变化。

在[六个未用于选模型的初态](results/world/contrast.md)中，各自在微风、静风下运行 75 秒。**12 场都在前、中、后三个 25 秒时段起飞过**。共有 158 段飞行，扣除各场的第一次，146 次复飞之间都核实了至少一整秒有支撑且未倒置的记录。这个模型仍以短飞行为主。12 场中，最长一段累计在空中 0.85 秒。

![相同初态分别在两种风况下的飞行段](results/world/contrast-activity.svg)

前视适应会减弱长时间不变的正面图像对探索起飞的抑制。它采用实际的感光细胞连接和论文中的钙响应时间尺度。这条支路到起飞候选群的作用仍是假说。对照中末尾最长一次没有复飞的观察时间从 28.68 秒缩短到 5.17 秒。总飞行段数从 161 变为 158，部分试验接触边界的时间增加。详见[视觉模型配对](results/world/contrast-primary.md)和[高速倾角检查](results/world/tilt.md)。

### 怎样与已有记录对照

[持续响应](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=495&jump=tdt&vision=static)保留前期的正面视觉输入。这一组 12 秒示例也在 0.79、4.47、8.14 秒离地，累计空中 1.60 秒，路径和落点不同。换一个初态，在[75 秒记录](results/world/long-tdt.svg)中离地 14 次，共在空中 8.27 秒。另有[渐变收缩对照](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=495&jump=graded&vision=static)和[完整试验表](results/world/)。

以下**空场、进食和翻身回放**均保留原先的持续响应，重算链接会带上相应参数。近壁视觉回放单独比较两种前视响应。

**想先看结果**，可打开[持续响应组的 3D 记录](https://megagimen.github.io/Cyber-Fruitfly/flight.html)，或[慢看第二次起飞](https://megagimen.github.io/Cyber-Fruitfly/flight.html?bout=2)。点高度曲线定位，拖动旋转，滚轮或双指缩放。左上角可切换[脉冲收缩](results/world/scene-4-tdt.csv)和[渐变收缩](results/world/scene-4.csv)的关节记录。慢看模式另读 0.5 ms 数据，按 1/40 倍速播放。回放不需要下载全图。

**想自己验证**，可打开[相同初态，关闭探索起飞支路](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=495&cut=initiation&vision=static)。同一组 12 秒试验里，断开探索支路后起飞 0 次，[只断开全图的运动调制](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=495&cut=cordOut&vision=static)仍能起飞 3 次，路径和时刻有变化。局部回路承担了主要招募。气温菜单里可以另外施加一次暗影，检验受惊起飞。读右侧“起飞”一栏时，依次观察唤醒代理、抬翼、跳肌与触地抑制。下方起飞次数可点，回到离地前 250 ms。

- 首页默认现场计算全图脉冲、局部回路和自由关节身体。首次需要约 49 MB 的连接图数据。CPU 即可，计算速度可能显著低于实速。气温按钮旁显示实际进度。
- 顶部气温菜单可以改变温度、温差、相对湿度、气压、风和阵风，切换气味切片。空气密度和黏度由气体状态计算。更改中腿跳肌、前方视觉、初始能量或食量时会用相同种子重开。界面左边显示内在状态，右边显示神经活动。
- 方向键每步 10 ms，回看最近 60 秒。Shift 加方向键可逐个查看最近 6 秒的 0.5 ms 关节姿态。神经与激素保留各自采样精度。说明面板可导出当前帧。
- [省去全图](https://megagimen.github.io/Cyber-Fruitfly/classic.html?mode=body&vision=static)仍计算关节、平衡棒和空气动力。另有[旧版轻量模式](https://megagimen.github.io/Cyber-Fruitfly/classic.html?mode=fast&vision=static)。

该试验能检验模型是否会自主重复起飞。自发起飞上游的神经增益和若干连接的功能还需实验证实。真实果蝇的起飞频率受场地、状态和品系影响，不能从这 12 秒推断。见[证据和未解决问题](essay.md)、[按回路查论文](results/world/references.md)、[求解方法](observe/WORLD.md)和[全部试验](results/world/)。

### 落在食源上之后

打开[进食对照回放](https://megagimen.github.io/Cyber-Fruitfly/meal.html?event=taste)，点“触液”看唇瓣和咽泵，点“餐后”继续观察。果面范围相同，只改可吸取的初始体积。下面两行使用相同初态，均无外加暗影。

| 单侧果香 · 24 秒 | 首次吞咽 | 随后离地 |
|---|---:|---|
| [0.01 单位，喝完](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=fruit&seed=495&portion=0.01&scent=1&vision=static) | 6.48 s | 8.29、12.32、18.64、21.81 s |
| [0.10 单位，有剩余](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=fruit&seed=495&portion=0.10&scent=1&vision=static) | 6.66 s | 观察结束前没有再次离地 |

![同一初态的两种食量与胸部高度变化](results/world/after-meal.svg)

**继续观察到 75 秒，结论会变。** [看它自己离开的过程](https://megagimen.github.io/Cyber-Fruitfly/late.html?event=after)。同一只模拟果蝇在 0.10 单位条件下继续活动，52.10 s 吸尽余量，52.21 s 吞完，**53.02 s 再次起飞**。这次没有人工撤食。前 24 s 与短记录一致。整个 75 s 里，0.10 单位组飞了 3 次，0.01 单位组飞了 19 次。

这是一个模型个例，食物量、感受器输入和体内状态都在变化。点左侧的吞咽次数能回看最近一次吞咽。想单独试试撤食，可以从[有剩余的初态](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=fruit&seed=495&portion=0.10&scent=1&vision=static)开始，吞咽后打开气温菜单，点“撤走食源”。点“放回食源”会把原来的余量放回。另有[相同摄入量的撤食试验和六个新初态](results/world/replication.md)。

旧口器在原来那段间歇触液下没有吞咽。换用前视适应后，路线变化使它连续触液 1.08 秒，吞了 7 次。[零摄入的预测没有复现](results/world/oral-contact.md)。以上摄食回放仍保存原来的前视与口器设置。

### 已经吃进去的量相同，移走食物还有影响吗？

打开[撤食对照回放](https://megagimen.github.io/Cyber-Fruitfly/meal.html?access=remove&event=after)。左上角可在同一时刻切换三组记录。三组都从 0.10 单位起步，前 8 秒已吞入 0.02158 单位，姿态相同。

| 外部条件 | 第 8 秒至第 24 秒 |
|---|---|
| [保留余量](https://megagimen.github.io/Cyber-Fruitfly/meal.html?access=keep&at=9.9) | 没有再次离地。 |
| [第 8 秒撤走](https://megagimen.github.io/Cyber-Fruitfly/meal.html?access=remove&at=9.9) | 第 9.79 秒复飞，此后又飞了 4 次。 |
| [第 8 秒撤走，第 10 秒放回](https://megagimen.github.io/Cyber-Fruitfly/meal.html?access=return&at=14.15) | 第 9.79 秒复飞。放回后又吃了两口，至 14.15 秒吞完整滴。 |

![相同食量的三种食源处理](results/world/food-access.svg)

定时改变食源只用于这组记录。现场页面的“撤走食源”由你操作。[逐帧比对程序](observe/world/check-recording.mjs)核对了放回前两组 20,000 帧关节姿态。

### 落地后一直沿墙走

打开[近壁视觉的 3D 对照](https://megagimen.github.io/Cyber-Fruitfly/vision.html?event=after)，左上角切换两组。前 60 s 的关节记录相同。此时果蝇已经靠墙很久，正前方一直能感到墙。持续响应组直到第 75 秒也没再飞。另一组从第 60 秒开始让局部视觉响应逐渐适应，**68.81 s 再次离地**。点“60 秒”可以从两组分开前回看抑制量如何变化。

这里的 60 秒由实验者选择，只切换感觉模型。之后不安排动作。视觉适应采用 R1–R6 到 L2 的 6,202 个真实突触接触和[钙信号时间尺度](results/world/contrast-reference.json)。从这一路到探索起飞群的作用属于假说。想从第 1 帧试，可以打开[持续响应](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=4064653977&vision=static)或[L2 视觉适应](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=4064653977&vision=l2)，观察右侧“前视”。[完整试验](results/world/contrast.md)另外保留了未参与选择模型的初态。

### 碰到边界后翻倒

[碰壁与翻身的 3D 对照](https://megagimen.github.io/Cyber-Fruitfly/righting.html?event=impact)来自另一个种子。基础模型在第十次离地后撞到边界，50.39 s 倒地，最后 24.62 s 一直仰卧。接入[前后足负荷反馈](motor/traction.mjs)后，从同一初态重算，51.49 s 站稳，53.53 s 再次离地，之后还有四次飞行。把后足 15B 候选运动池对额外抓附的读出单独关掉，又未能翻正。三组都通过关节自行运动。

这个失败参与过修正。额外反馈使用 15B 候选运动池和实际腿部感觉，招募阈值与肌肉协同仍需估计。对照、其他翻倒案例和另一批新初态见[实验报告](results/world/support.md)。现场重开可选择[基础抓附](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=2901033527&grip=basic&vision=static)或[默认反馈](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=2901033527&vision=static)。不同浏览器的长期接触轨迹会有差别。

### 换一个更大的飞行空间

可以打开[36 厘米飞行箱 · 素色墙](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=495&habitat=cube)或[同一箱体 · 横纹墙](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=495&habitat=bands)。空白对照和自由活动场景都能在气温菜单更换场地。横纹固定在墙上，果蝇上升时会接收到向下的视流。右侧“飞行”能看到 DNa10 和翼幅，[飞行箱实验](results/world/chamber.md)另算远离墙壁和顶盖的飞行时间。

### 一段飞行能持续多久

[开放地面对照](results/world/duration.md)保留地面、空气和重力，只移除侧壁和顶盖。单段时长中位数从 0.55 秒变为 0.83 秒，最长一段仍不到 1 秒。全图里的 PAM13、PAM14 和 MBON10 在这批试验中都没有发放。

另有[候选 PAM 慢调制](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=495&jump=tdt&vision=static&cut=slowPAM)。在右侧点“PAM”，可以查看上一个窗口的 OA 脉冲、PAM 占据代理、MBON10 去抑制以及传给起飞群的最大输入量。这项假说可能增加飞行时间或碰撞，默认关闭。[拍幅作用次序](results/world/transmission.md)和[断路、增益和新种子试验](results/world/maintenance.md)保留了所有结果。

## 飞行中的姿态控制实验

打开[横滚试验](https://megagimen.github.io/Cyber-Fruitfly/physics.html?trial=roll)，点“最大偏离”，再切换“切断平衡棒”。同一帧可以看两侧翅膀怎样分开调节。切换回完整回路，点“回正时刻”可定位到 28 ms。按“看平衡棒”能放大观察实际摆动的关节。

[自己试](https://megagimen.github.io/Cyber-Fruitfly/physics.html?trial=lab)在浏览器里从地面开始运行神经回路和 MuJoCo。选方向、力矩、时刻、时长和局部干预。按“开始计算”后会同时生成无冲击对照。负值可以反向施力。支持逐帧和导出。首次计算按需加载约 3 MB 的额外组件，和实时观察室分开。

在 8 组新初态下，64 次常规横滚及俯仰冲击都能回正。切断平衡棒的 16 次均失败。更强的 ±38 nN·m 冲击有 12 次未达到严格标准。具体刺激、不同回路对照、失败案例和证据来源见[飞行平衡实验](native_fly/BALANCE.md)。

## 可以自己试的对照

| 实验 | 建议观察 |
|---|---|
| [温度梯度](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=heat&seed=495) | 交换南北温差符号，再抑制温度感觉，比较左右触角和转向。 |
| [低温空场](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=8191&temperature=18) | 观察 8 秒，再用[同一初态的暗影](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=loom&seed=8191&temperature=18)，区分主动起飞与受刺激起飞。 |
| [低气压](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=loom&pressure=85&seed=495) | 对比“关闭翼负荷补偿”，查看翼振荡和实际离地的区别。 |
| [风中飞行](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=gust&seed=495) | 比较机械侧风、阵风和关闭触角风感。 |
| [单侧果香](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=fruit&seed=495&scent=1) | 先看气味扩散，再用口器特写检查唇瓣接触和吞咽。 |
| [头部落尘](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=dust&seed=495) | 观察前足接触头部，比较关闭清洁回路。 |
| [仰卧试验](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&mode=body&jump=tdt&seed=381&roll=180&grip=basic&cut=noRightingWing) | 关闭主动翻身展翅，比较[加强足端抓附](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&mode=body&jump=tdt&seed=381&roll=180&grip=firm&cut=noRightingWing)。气温菜单可改初态。足部增强是实验设置，仍保留被动翼面接触。 |
| [双墙后水果](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=8&seed=495&scent=1) | 比较完整回路与关闭下视野调节后的越障和吞咽。 |
| [矮墙后水果](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=wall&seed=495) | 切换右侧“完整回路”为“移除空气”或“阻断飞行肌”。同一种子下能起跳多久，能不能越过墙？ |
| [移动暗点](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=chase&seed=71) | 对比 AOTU019 和 AOTU025。目标距离中线远近不同时，哪条干预影响更大？ |
| [仅靠触觉](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=touch&seed=495) | 关闭 MDN，观察第一次碰壁后的反应。 |
| [静风靠墙](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=blank&seed=4064653977&vision=static) | 对比[同初态微风](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=free&seed=4064653977&vision=static)。[延长试验](results/world/edge.md)单独考查正前方视觉、AVLP476 和一次暗影。 |
| [逆风循香](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=plume&seed=42) | 风从右向左吹。切换至“定向”查看 EPG、hΔC 和 FC2，试试抑制 EPG。 |
| [双味学习](https://megagimen.github.io/Cyber-Fruitfly/classic.html?scene=memory&seed=495) | 等到实际进食并出现权重变化后，点“保留并对调”，再启动。只有突触系数延续，位置、能量和即时神经活动复位。 |
| [唇瓣与咽泵](https://megagimen.github.io/Cyber-Fruitfly/physics.html?trial=odor) | 把进度拉到约 2.3 秒，比较移除前腿屈曲辅助、阻断 MN11 后的唇瓣高度与累计摄入。 |

选择干预会回到同一个初态，常规重置会换随机种子。手动拖动目标会改变输入历史。“身体实验”的预计算记录每帧 0.5 ms，自选冲击的本机计算每帧 0.25 ms。专项实验有独立的初态和参数。

## 神经数据和模型边界

- [MaleCNS v1.0](https://male-cns.janelia.org/) 的 Traced 子图保留 165,122 个细胞、25,563,197 条有向边和 124,025,046 个突触接触。原始接触数仍在，正负号依据递质预测。受体、时间常数和有效强度大多需要估计。
- 全图是一层脉冲网络。感觉电流和已知局部中继活动输入其中，运动池的放电调制腿、翼、吻突和脉冲模型中的跳肌。局部回路仍提供大部分驱动。模型包含共享细胞和分组输入，不能把两层数量相加。全图有多少细胞实际放过电，取决于刺激和模型参数。
- L2 视觉适应下局部表覆盖 14,598 个雄蝇 ID，包含 6,514 个分成 128 组的 T4/T5 细胞。双味学习时合计 17,944 个去重 ID。持续响应对照的两个数分别为 14,342 和 17,688。[FlyWire v783](https://flywire.ai/guidelines) 另补 78 个雌蝇 ID。两种标本只按功能衔接。左侧平衡棒使用 FANC 的 1,158 个突触接触，右侧采用镜像。
- 身体使用 FlyBody，主场地与专项平衡实验共用关节和反射求解代码。48 个节律细胞、381 个腿部运动神经元、10 个 DLM 和 14 个 DVM 模型连接到身体。部分翼拍和腿部肌肉协同来自拟合模板，步态耦合、激素动力学、热交换和气味传输也用到工程假设。

[运动与视觉数据](motor/) · [早期配对干预](results/motor/) · [独立图对照](native_fly/README.md)

## 本地运行

预构建页面随仓库提供。只需 Python 静态服务和支持 WebGL 2、Worker、DecompressionStream 的浏览器。无须 CUDA 或服务端图形卡。

```bash
python3 -m http.server 8866 --bind 0.0.0.0 --directory docs
```

打开 [本机 8866](http://127.0.0.1:8866/)。上述命令监听全部网卡。旧版观察室的完整模式要求浏览器支持 WebAssembly。直接打开 classic.html 会进入轻量模式，单独下载 flight.html 或 meal.html 可离线看普通帧。要同时离线查看高速子帧，见[单文件打包命令](observe/WORLD.md)。

使用 `python3 native_fly/compare.py --recorded` 可直接核对仓库内 72 条物理试验结果和 12 份回放。另用 `python3 native_fly/verify_balance.py` 核对 311 条扰动及断路记录和 11 份平衡回放。两条命令都只用 Python 标准库。

### 从源码构建

使用 Node.js 24 和 Python 3.11，在仓库根目录执行。

```bash
npm ci --ignore-scripts
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
npm run build
npm test
npm run bench
```

GitHub Pages 发布 main 分支的 docs 目录。仓库包含已压缩的连接图与前端需要的所有表。`npm run test:world` 核对模型、连接计数和实验记录。旧口器预测会显示未复现，测试要求两组实测值和 64 个感觉输入对照可复核。[复查方法](results/world/oral-contact.md)包含原始零摄入判据。`npm run research:world` 在 CPU 上重算观察室试验、体姿和回放，需要较长时间。

论文附件的独立复核需要额外下载公开数据与 PDF。以下是这次使用的版本。

```bash
python3 -m pip install openpyxl==3.0.10 PyMuPDF==1.28.0
python3 tools/literature.py --check
python3 tools/contrast_reference.py --check
```

**小内存 Linux 主机。** 浏览器端可选[局部回路与关节模式](https://megagimen.github.io/Cyber-Fruitfly/classic.html?mode=body)省去整图。需要在 Node.js 上同时重算全图试验时，可以让进程共享磁盘上的解码边表。可选步骤需要 C 编译器和 Node.js 头文件，缓存约 98 MiB。避免在有其他重任务的主机上同时启动多批长试验。

```bash
npm run prepare:memory
npm run test:memory
export CYBER_CNS_MMAP=1
export NODE_OPTIONS="--expose-gc --max-old-space-size=384 --max-semi-space-size=8"
TRIAL_DIR=/tmp/fly-check node observe/world/study.mjs --tdt --adapt scene-4
```

映射文件与每个压缩分片逐边核对，`npm ci` 后要重新生成。内存参数只限制部分 V8 堆，MuJoCo 和缓冲区等还有额外开销。两种加载方式的核对方法见[计算说明](observe/WORLD.md)。

下列命令重跑独立的局部回路、MuJoCo 转移、平衡与前腿网络试验。

```bash
npm run research
npm run research:balance
python3 tools/data.py --foreleg
python3 native_fly/foreleg.py
```

`npm run test:balance` 可只检查飞行平衡。重算平衡棒投射或用真实果蝇的原始运动记录复查，需要另行下载实验输入，见[复现实验步骤](native_fly/BALANCE.md)。

### 可选的原始数据

以下步骤针对完整图和重新提取局部表，会下载超过 1 GB 的原始材料并校验 SHA-256。独立脉冲实验使用 g++，已在 Linux x86-64 CPU 环境测试。

```bash
export OPENBLAS_NUM_THREADS=1
python3 tools/data.py
python3 native_fly/build.py
python3 doomfly/doom/build_gcc_local.py
python3 native_fly/verify.py
```

如需重建观察室的全部输入，先构建上面的图，再按顺序执行。

```bash
python3 tools/data.py --all
python3 native_fly/pursuit_map.py
python3 native_fly/cord.py
python3 ecology/map.py
python3 endocrine/connect.py
python3 endocrine/extract_feeding.py
python3 motor/extract.py
python3 motor/retina.py
python3 motor/compass.py
python3 motor/periphery.py
python3 motor/initiation.py
python3 motor/grooming.py
python3 motor/recovery.py
python3 motor/traction.py
python3 motor/oral.py
python3 motor/thermal.py
python3 motor/front.py
python3 tools/duration_report.py
node tools/lift-paths.mjs --write
python3 tools/pack_cns.py
python3 learning/extract.py
node observe/brain-data.mjs
node observe/lod.mjs
python3 tools/audit.py
npm run build
```

## 来源与许可

请阅读 [数据与第三方许可](NOTICE.md)。FlyWire 数据及衍生部分保留非商业限制。DoOR 响应数据保留相同方式共享要求。
