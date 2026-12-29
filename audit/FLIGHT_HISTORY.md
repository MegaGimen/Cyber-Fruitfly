# 旧 48 小时里出现的 590 次飞行

[524c0f7 连续记录](../results/audit/survival-phase15/normal-48/run_48h.json)的 192 个 15 分钟窗口中，只有 13 个窗口有新增飞行。它们覆盖 27.25–30.50 小时。每次飞行按离地、持续时间、离地位移和气动力判定。图中出现过飞行与复飞。它们能否由这版局部回路独立产生，需要另做干预。

## 成对复跑

| 独立的一分钟 | 原有指令 | 切掉旧的 tonic 输出 |
|---|---|---|
| 从第 30 小时恢复 524c0f7 | [3 次飞行，DLM 648、DVM 448 次放电](../results/audit/phase15oldflight_ring.json) | [0 次飞行，DLM 229、DVM 10 次放电](../results/audit/phase15oldflight_silence.json) |
| 按第 29.5 小时身体条件新建 524c0f7 | [5 次飞行，DLM 990、DVM 712 次放电](../results/audit/phase15oldflight_fresh.json) | [0 次飞行，DLM 292、DVM 6 次放电](../results/audit/phase15oldflight_oldNoCommand.json) |

1. 保存的起飞时刻只留最后 120 条。首个 29.5 小时[恢复试跑](../results/audit/phase15oldflight_restore.json)出现 7 次飞行，读取 30.5 小时的尾部记录做对照时，其时间段已被覆盖。该旧文件的 identicalStarts=false 缺少有效参照，不能据此指认重放漂移。当前检查器在无覆盖时给出 null。
2. 第 30 小时的 60 秒属于可核对范围。完整版本的三次起始步 10800062、10801678、10803034 和 30.5 小时存档完全一致。仅禁用 tonic 后，仍有 13 次左跳肌收缩和 4 次右跳肌收缩。这次干预没有切断跳肌或强迫落地。
3. 旧的运动合成见 524c0f7 的 motor/flight.mjs 中 Flight.recruit。它把多种信号合成为一个数值，再用固定系数激励 DNg02、DNa08、DNp31。干预截断这一整个数值的全部读取，不能精确分离其中某一种感觉的作用。这项依赖只在表内两个片段得到验证。当前局部控制器没有恢复旧公式。
4. 新建实验只复制时间、位置、朝向、能量、体水及剩余资源，不复制神经活动、睡眠压力、激素、随机数历史或肠道内容物。最初复制液量时继承了原始未消耗库存，守恒检查在首步拒绝了这次装载。已把新试验期初库存改成实际剩余量，原始收支检查保持不变。
5. 使用 280ef8e 的[相同身体条件](../results/audit/phase15bd_oldBody.json)，该个体 60 秒喝纯水 167.73 nL，未飞行。旧版同条件没有喝水。[仅保留能量和体水、改用初始位置](../results/audit/phase15bd_oldNeeds.json)也未飞行。不同控制器中的行为可能互相影响，不能把跨版差异全归因于某一个变量。以上都不是新增的 48 小时续跑。

## 复现

D0 和 D1 分别是 524c0f7 与 280ef8e 的干净源码目录，out 是空目录。使用支持 524c0f7 检查点的 Node.js。原始录像的时间索引单位为 10 ms。脚本只读取已提交的检查点。

```bash
node audit/flight_history.mjs "$D0" "$out/ring.json" 30 history 60
node audit/flight_history.mjs "$D0" "$out/silence.json" 30 history 60 silenceTonic
node audit/flight_history.mjs "$D0" "$out/fresh.json" 29.5 body 60
node audit/flight_history.mjs "$D0" "$out/oldNoCommand.json" 29.5 body 60 silenceTonic
node audit/flight_history.mjs "$D1" "$out/oldBody.json" 29.5 body 60
node audit/flight_history.mjs "$D1" "$out/oldNeeds.json" 29.5 needs 60
```
