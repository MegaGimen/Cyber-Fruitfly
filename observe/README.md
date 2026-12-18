# 果蝇观察室

[现场观察](https://megagimen.github.io/Cyber-Fruitfly/) · [12 秒空场记录](https://megagimen.github.io/Cyber-Fruitfly/flight.html) · [75 秒自主起落](https://megagimen.github.io/Cyber-Fruitfly/long.html?event=again) · [飞行箱控高](https://megagimen.github.io/Cyber-Fruitfly/hall.html?event=flight) · [近壁复飞](https://megagimen.github.io/Cyber-Fruitfly/vision.html?event=after) · [计算方法](WORLD.md) · [证据和限制](../essay.md) · [构建步骤](../README.md)

## 先看一次重新起飞

网页默认使用 L2 视觉适应。可打开[新初态比较](../results/world/contrast.md)查看每次飞行。下面列出的空场、翻身和摄食示例沿用持续响应，链接附有相应参数。在气温菜单切换“前方视觉”，右侧点“前视”即可比较正面占据和起飞抑制。

[空白对照，种子 495](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=495&vision=static)只保留物理环境与个体自身反馈。选择右侧“起飞”，按启动。在保存的 TDT 试验中，0.79 s 第一次离地，4.47 s 和 8.14 s 又起飞。时间指仿真秒。运行速度由本机处理器和渲染开销决定。点击下方的起飞次数会暂停并回到本次离地前 250 ms，方便检查抬翼与中腿的准备动作。

可以用同一个种子换成“关闭探索起飞支路”。飞行系统仍能响应外加暗影。换成“移除空气”，比较胸部振荡和实际升空。换成“断开全图输出”，比较脉冲网络的运动池调制对身体的影响。常规重置会换种子，切换断路会保留种子重开。

也可以比较[一口果液](https://megagimen.github.io/Cyber-Fruitfly/?scene=fruit&seed=495&jump=tdt&portion=0.01&scent=1&vision=static)和[有余量的果液](https://megagimen.github.io/Cyber-Fruitfly/?scene=fruit&seed=495&jump=tdt&portion=0.1&scent=1&vision=static)。两次运行都以静风和同样的食源范围开始，只改初始可吸取体积。左侧“吞咽次数”可点，能回到最近一次吞咽前 250 ms 的口器特写。也可直接看[24 秒配对记录](https://megagimen.github.io/Cyber-Fruitfly/meal.html?event=taste)，用左上角按钮切换食量。

**它留在食源旁是不是因为脚下还有果液？** 用 0.10 单位的食量启动。第一次吞咽后点气温，在余量旁选“撤走食源”。足部会失去甜味，空气里的气味需要时间散去。点“放回食源”可以把原来的余量放回。按左右键回看时，先返回最新一帧再做实验。也可以打开[撤食回放](https://megagimen.github.io/Cyber-Fruitfly/meal.html?access=return&event=after)。在左上角切换“保留”“撤走”和“放回”，会停在同一个时刻。两组撤食对照的差异见[实验结果](../results/world/replication.md)。

[75 秒食源记录](https://megagimen.github.io/Cyber-Fruitfly/late.html?event=after)保留初始 0.10 单位果液直到被吸尽。点“吸尽”慢看最后几口，点“复飞”直接回到它离开之前。观察室现场计算没有指定这个起飞时间。

## 操作

- 初始场景“自由活动”有轻微变风。空白对照为静风。逼近阴影和风中飞行各有一次外部暗影刺激。其他场景可提供食物、同伴、墙体、暗点、温度梯度或头部落尘。按下启动只推进时间，视线与触角会在新的位置重新采样。
- 拖动旋转，滚轮放大，点击小地图切换跟随与全景。带墙试验另有观察整个试验区的视角。暗点可拖动，移动暗点拖动后改为手动。点击左侧个体列更换跟随对象。点击“口器特写”观察进食。
- 顶部的气温按钮可调温度、湿度、气压、南北温差和水平风。气体状态变化会改变接下来的物理步，胸温有滞后。改变初始能量、食量、中腿跳肌或起始姿态会从相同种子重新运行。展开“初始姿态与翻身试验”可以测试仰卧，比较负荷反馈、基础抓附和直接加强三种条件。气味图为离地 1 mm 的浓度切片。它不参与渲染以外的控制。
- 空格暂停或继续。左右方向键后退或前进 10 ms，缓存保留最近 60 个仿真秒。关节模式还可按 Shift 加左右键，查看最近 6 秒每隔 0.5 ms 记录的姿态。此时激素和神经读数对应这段 10 ms 的采样窗口。回看已有记录不会再次计算或改变记忆。拖动目标和修改气候需先回到最新帧。
- 双味学习中，A 为乙酸异戊酯，B 为 1-己醇。可以保留局部突触变化重试，或对调左右气味。切断回路、重置及重新打开链接会清空记忆。
- 说明面板提供实验链接和本帧 JSON。链接保留场景、种子、神经干预、跳肌模型、初始能量、食量和当前气候。手动改变环境的历史、外加暗影和拖动轨迹需要另外记录。

## 从碰壁到翻身

[三组同步回放](https://megagimen.github.io/Cyber-Fruitfly/righting.html?event=impact)截取长试验的 48 至 60 秒。左上角切换基础抓附、负荷反馈和关闭后足 15B 读出，时间与视角保持不变。可直接对比[第 51.60 秒](https://megagimen.github.io/Cyber-Fruitfly/righting.html?at=51.60)的胸部姿态。曲线上方表示背侧朝上，负值表示背侧朝下。面板只给出现有姿态与测量信号，完整的 75 秒结果见[记录](../results/world/support.md)。

## 怎样读面板

左边的能量与内分泌信号为相对量，体温为摄氏度，水分为模型储水容量的百分比。右边“全图脉冲”显示最近 10 ms 的模拟放电，青色为感觉细胞，橙色为运动细胞，淡黄色为其余细胞。拖动可以旋转。点击“全图脉冲”切换局部骨架活动。下面的分组读数来自局部模型。

| 读数组 | 四项指标 |
|---|---|
| 回路 | LC10a 峰值、DM1 响应、足节律招募、飞行肌运动群活动 |
| 飞行 | DNa10、胸部频率、左右翼相对振幅。低振幅时可能已有胸部振荡但翅膀尚未拍动 |
| 进食 | MN9、吞咽、IN1、嗉囊入口开放程度 |
| 更多 | MDN、后退运动池、跳肌信号、胰岛素分泌细胞 |
| 定向 | EPG、hΔC、FC2 方向记忆强度、转向差 |
| 温湿 | VP2 热、VP3 冷、VP4 干、VP5 湿 |
| 起飞 | 章鱼胺唤醒代理、AN19B001 抬翼支路、中腿 TTMn、触地抑制 |

`responses` 是映射位置的相对信号。`spikes` 单列局部 24 个翼动力肌运动神经元，编号 0–9 代表 10 个 1 ms 时间窗。`network` 记录全图模型在该 10 ms 窗口内放电的 bodyId、次数和分类。未列出的全图细胞当窗没有放电。同一生物 ID 在两个模型中可以有不同数值。`pose.qpos` 给出当前关节构型，`pose.cns` 给出完整脉冲层的累计和当窗指标。单个 10 ms 窗口不能直接估计长期放电率。

左侧“口中液量”是吸入后还未排入前肠的体积。吞咽次数只在压缩和真实液体转移同时发生时增加。JSON 中的 `counts.swallows` 汇总实际吞咽，而旧字段 `counts.meals` 统计平滑摄入速率上穿 0.06 的事件。小口摄入可能只有吞咽计数。TDT 模式下，右侧“起飞”的跳肌值是双侧肌肉激活平均值，“更多”还可读取局部跳肌运动神经信号。

右侧“翻身”显示两侧背部压力的最大值、恢复回路的当前驱动、来自候选 15B 运动池的滤波信号及抓附增强比例。这些都是相对量。图上的正立、翻转和起飞标签只用于读数。

## 其他实验

[身体实验](https://megagimen.github.io/Cyber-Fruitfly/physics.html)保留先前的步行、起飞、摄食和平衡试验。它们和现场观察室有不同参数与初始条件。[自选冲击](https://megagimen.github.io/Cyber-Fruitfly/physics.html?trial=lab)可设置方向、力矩和持续时间。解剖输入、场地单位、采样间隔、接触判定与模型简化见[计算方法](WORLD.md)。

[新的自动核对](world/tests.mjs)与[多条件试验](world/study.mjs)使用浏览器同一份 WASM。旧版的 `node observe/check-history.mjs` 和 `node observe/verify.mjs` 仍检查局部模型的历史、刺激、随机数和全运动静默对照。
