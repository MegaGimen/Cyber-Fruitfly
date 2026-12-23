# 第三批跨昼夜重跑

[第三批 1-01 正常初态](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=v3-1-01-normal) · [实际测量时间轴](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-01-normal&s=94500) · [42 份登记初态](../../results/survival3/frozen.json) · [评分](../../results/survival3/)

重跑入口使用 `v3-` 加登记场次编号。新加入的 42 份初态共用第三批的湿度、咽部输入、动力学和天气程序。实时页面只有初态与外界事件，不读取已完成的轨迹或终点。时间轴另外读取完成后的五分钟样本，无中间轨迹插值。没有相应记录时显示缺失提示。

用 `python3 tools/pair_page.py --adult --check`、`node tools/check-pressure-worker.mjs` 和 `python3 tools/life_page.py --check` 复核。对第三批所有 42 场逐场比较网页程序与源程序的前 450 步，包括双体和剥夺对照。每步核对位置、近地气流对身体的支持力、食液和饮水量。完整两昼夜由独立的批量程序核对。

# 在观察室复测

[持续暗处](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=floor-dark) · [暗处去掉近地力](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=floor-noGround) · [暗处断开振翅维持调制](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=floor-noCoupling) · [第 4 秒关灯](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=floor-transition)

选择场景，点启动。暂停后用左右键逐步回看，滚轮缩放。左侧选第几种初态和静风或阵风。切换处理会重新开始。页面运行独立 CPU 求解器，不读取之前的实测轨迹。复飞计数要求真实承重记录。画面上的腿和翅根据长时身体的相位和姿态显示，关节接触另在[绕行试验](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html)检查。

**三组入口**

- 原有的 42 个两昼夜初态始终使用原参数。另有五个 75 秒的明暗开发条件保留供回查。
- 近地力飞行复测从[冻结参数](../../wake/registration.json)构造 11 种处理各 12 场，包含[第二轮](../../results/night/floor1/)的全部 132 个配置。十个 150 秒处理的同一编号对应同一个种子。75 秒明室回归用的是另一组种子。左侧显示触角偏转、竖直气动力、足端支撑和复飞次数。躯体上托只列近地影响中的躯体分量，最高增力列截至该时刻的翼和躯体总附加量最大值。去掉近地力对照保留被动估算的尾流，关闭它对实际受力的作用。
- [场地一](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=life-floor-1)、[场地二](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=life-floor-2)和[场地三](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=life-floor-3)是近地力模型各自的第 12 号初态。它们从原始设置进入 48 小时实验，有食物、纯水、障碍、温湿度和外部刺激。它们一直和原 42 场分开判读。启动空白场景时不会导入既有计算进度。

**重现**

```bash
python3 tools/pair_page.py --adult
npm run test:adult
node --max-old-space-size=102 --max-semi-space-size=2 tools/check-pressure-worker.mjs --full
```

常规检查逐一核对所有预登记条件，另将压缩后的浏览器程序在每种处理运行 5 秒，与原始数值记录对齐。加 `--full` 会在每种处理选一个预定条件运行到底。加 `--all` 重新运行所有 132 场，CPU 用时更长。还会比较三个跨昼夜场景与独立代码从零开始的相同步数。没有在浏览器中重复全部 48 小时。长时运行仅在前台继续，内存中只存最近 1,201 个数值步，拖动历史时间轴不会恢复旧的物理状态再向前积分。
