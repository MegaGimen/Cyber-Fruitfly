# 对比度变化与转动补偿

[分析方案](PLAN.md) · [输入响应](../results/life/retinal.md)

这一项验证在暂时没有果蝇身体、只有一面条纹时，暗度变化可否和观察者自身的转动分开。主要条件的时间滤波来自 Tm1 和 Tm2。L2 的钙信号半衰期只作第二种解释。前级活动到视觉投射的感受野和增益仍是计算假设。

复查输入用 `node retinal/bench.mjs --check` 和 `python3 tools/retinal_report.py --check`。自由运动用 `node --max-old-space-size=102 --max-semi-space-size=2 retinal/trials.mjs --resume`，随后 `python3 tools/retinal_report.py --body`。每场继续到 30 秒以核查和原密集视野对照相同条件下的轨迹。登记的开发评分只取首次 6.4 秒，不在后面延长时间找成功。
