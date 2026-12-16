# 从连接表到身体

本目录面向复查和改动模型的人。生物学证据、参数依据和负结果见 [essay.md](../essay.md)。[环境](../endocrine/life.mjs)采样并统一推进时间。[神经模块](../endocrine/brain.mjs)整合不同支路。动作标签不会回送给控制器。

## 文件与数据约定

| 文件 | 用途 |
|---|---|
| extract.py、projections.json | 选取 MaleCNS 的 125 个投射块，外加 48 细胞递归节律图。稀疏块按目标索引、源索引、接触数的顺序，每三项表示一条有向边。索引在对应细胞组内解释 |
| connect.mjs | 按细胞组索引定位到同一标本的 CSR 序号和 bodyId。保留原始接触数，运行时加入预测的递质符号。PSI 的低置信度符号按兴奋性生理证据单独覆盖。侧别 1、2 对应左、右，段编号 0–2 对应 T1–T3 |
| retina.py、retina.json | 两侧复眼的列坐标和估计视轴。T4/T5 仅保留对目标细胞有投射的组员。在分箱内共享输入的前提下，先按符号求和可保持加权和。各块附带原始有向三元组的 SHA-256 |
| retina.mjs、pursuit.mjs | 相邻视野的时空对比、LC4 等群体的局部膨胀、目标角度与仰角、社交增益及 AOTU 两条支路 |
| compass.py、compass.json、compass.mjs | EPG、Δ7、PFNa、hΔC、FC2、PFL 网络。此表的三元组已含符号。非零风场中左右触角投影不同，气味和风向输入在 hΔC 汇合 |
| legs.mjs | 48 个细胞每 1 ms 更新，运动池每 5 ms 更新。额外相邻耦合来自 I1 活动变化及负重。足部运动由 E1 相位和运动池调制决定。相位锁定评分仅在测试脚本中使用 |
| flight.mjs、dlm.mjs | 每毫秒生成 24 个脉冲位。10 个 DLM 运动神经元内部用 0.1 ms RK4 和 0.01 mV 间隔的线性插值表，14 个 DVM 用简化积分模型 |
| body.mjs | 以毫米、秒、毫克和微牛顿为单位的约化动力学。中腿伸展、双翼、重力、阻尼和接触改变运动。没有设定目标高度。返回的读数包括两个振幅和累计拍数 |
| proboscis.mjs、../endocrine/feeding.mjs | 伸展口器、吸入、吞咽、嗉囊储存、营养吸收与内分泌。FlyWire 根 ID 全程按字符串保留，避免 JavaScript 的整数精度损失 |

传递到身体的脉冲用 10 个整数表示，每个整数的低 24 位与 ifm 组的顺序一致。足部的 6 个量是接触期局部相对运动的读出。中腿姿态、伸肌、翼转向肌和口器另有输出。没有把坐标差或果实身份当作神经输入。外界仍包含规则化的投影、感受器和几何碰撞。

## 实验入口

从仓库根目录运行。带 `--save` 时会更新 results/motor 中对应的文件。

| 命令 | 检查 |
|---|---|
| `node motor/verify.mjs` | 方向刺激、起跳、飞行、步态、触碰、咽泵、糖营养和性肽干预 |
| `node motor/conductance-test.mjs` | 三个电耦合强度、四组初始相位、两个步长的 DLM 电流钳 |
| `node motor/weights.mjs` | 重建旧投射，保持非零位置和权重分布的置换测试 |
| `node motor/navigation-test.mjs` | 方向相位、断味、两种能量、24 个风向和断路对照 |
| `node motor/heldout.mjs` | 24 条移动轨迹和 32 个不同布局的墙后觅食 |
| `node motor/eccentricity.mjs` | 左右各 8 组远离目标，3 个起始偏角和 5 种回路条件 |
| `node observe/touch-trials.mjs` | 20 秒内部墙体触碰对照 |
| `node learning/live-test.mjs --full` | 8 个种子、2 种学习气味及位置交换，关闭读出或奖赏作对照 |
| `python3 native_fly/compare.py` | MuJoCo 关节动力学、6 个种子和 12 种条件。可以用 `--seed 42` 限定一次，再用 `--check` 核对完整批次 |

数据提取需要原始表，见[复现说明](../README.md)。模型原有的完整脉冲网络与这些局部速率、电导回路并存。它们有不同的神经假设，不能把输出拼成一次完整全脑实验。
