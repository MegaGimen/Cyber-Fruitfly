# 气流会通过触角改变起飞吗

## 对照与结果

[系留测量](https://pmc.ncbi.nlm.nih.gov/articles/PMC5555410/)图 3 使用 500 ms 气流脉冲，野生型背纵肌的发放频率在脉冲期间高于其后持续飞行。实验给出喷口和距离，未给出触角处实际风速。这里胸部固定在 5 mm，高度不参与飞行计数。比较 0、100、300、反向 300 mm/s 的均匀风场，后两者均在观察室环境量程内。空气脉冲持续 500 ms，之前静置 500 ms，之后继续 1500 ms。两个自由地面组单独保留。这个测试不包含喷口湍流、突发触毛振动或特定声音。不能把气流直接赋值给起飞神经元。

- [32ef540](../results/audit/phase15az_puff.json) 的 300 mm/s 逆风 JO 峰值 0.712。切断 JO 风感后接收器归零，起飞相关神经信号逐帧摘要不变，所有条件翼肌沉默。与无风的差异不能归因于 JO。
- [62926d5](../results/audit/phase15ba_puff.json) 中，无风、逆风、顺风和去风感在启动神经读数上可区分。但该差异很小。动力池输入峰值逆风 0.149167，切断 JO 后 0.149164，所有条件均无动力肌放电。完整回接旧路径的逆风神经轨迹与 32ef540 相同。[地面组](../results/audit/phase15ba_environment.json)也未证明气流诱发持续飞行。机理部分通过，功能复现未通过。
- [低能量 60 秒](../results/audit/phase15ba_depleted60.json)中两腿各一次承重收缩，不能连续飞行。[普通能量 60 秒](../results/audit/phase15ba_open60.json)无飞行。两组未改变外部风。自身运动仍会影响气流。[视觉逼近](../results/audit/phase15ba_disk.json)和[短启动](../results/audit/phase15ba_launch.json)分别报告。

## 连接和负荷

[提取器](../tools/build_wind_collaterals.py)复用同一标本的 335 枚 JO-C/E 和 99 枚中继。保留原来的气流相对速度、触角机械投影、左右灵敏度和 12 枚触角运动单元。8 枚 AMMC010/036 采用机翼中继膜，3 枚 WED069/004 采用温度网络现有膜，外周运动反馈读取前一步状态。DNa04 的 5 个接触只使用已有机翼中继投射。新增 2336 对、12025 个接触，指向 396 个已有受体。对新增支路按受体总输入和相应开放量归一化。与行为相关的实际神经电导和放电时间未知。

[JO 分组研究](https://doi.org/10.1038/nature07843)支持对持续偏转和振动进行区分。C/E 感觉不能代表全部触角和头部触毛输入。模型中的听觉和风感不应当互相替代。[5-羟色胺研究](https://doi.org/10.1371/journal.pone.0046405)提示有关神经活动参与气流诱发飞行。没有直接假定哪一个神经元的电导因此改变，试验中也没有加入神经刺激。

## 复现

```bash
python tools/build_wind_collaterals.py --check
node --test audit/wind_collaterals.test.mjs audit/takeoff_pool.test.mjs
node --expose-gc audit/air_pulse.mjs "$D" "$out/puff.json" project
node --expose-gc audit/air_pulse.mjs "$D" "$out/environment.json" free
node audit/ifm_input.mjs "$D" "$out/ifmPrev.json" depleted 22 noWindCollaterals
```

62926d5 初次单测 [75/76](../results/audit/phase15ba_unit_before.txt)，原源码逐字对照要求上游与未接入风感的历史文件相同。8a56aaa 将新的四处风感调用和位置逐条列入预期，保留其余全部历史语句。用新测试单独读取同一个冻结树并运行原清单，[76/76](../results/audit/phase15ba_unit.txt)。同时对照 [22 秒回接](../results/audit/phase15ba_ifmPrev.json)与[旧版原始输出](../results/audit/phase15az_ifmControl.json)的逐帧摘要。原气流行为验收仍失败。
