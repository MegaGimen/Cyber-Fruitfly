# 近地流场的补充试验

[开发条件](PROTOCOL.md) · [第一轮空室与暗处的失败](../results/night/round1/) · [第二轮独立试验](VALIDATION.md) · [估计与测量的界限](../essay.md#950-近地气动力与神经反馈要分开核查)

`field.mjs` 计算同一次翼拍在不同高度下估计的垂直力变化。神经系统不读地面距离。躯体受压与翅本身受力分别计算，传给原力学积分器的是共用水平分量的合力。近地外推只覆盖底板，不能模拟完整的障碍绕流。气动能量核查量是增量估计，没有回补代谢储备。

`feedback.mjs` 用受压对应的等效气流扰动去改变触角读数，是另一个假设。完整的[第二轮登记](registration.json)不含这一增补。生存试验不使用这些结果调整资源。

## 从记录复核

```bash
npm run test:wake
node --max-old-space-size=96 night/extended.mjs --floor --check
```

## 从初态重新计算

```bash
python3 wake/geometry.py
node --max-old-space-size=85 wake/bench.mjs
node --max-old-space-size=96 wake/study.mjs first
node --max-old-space-size=96 wake/study.mjs control
node --max-old-space-size=96 wake/study.mjs sensitivity
node --max-old-space-size=96 wake/sensation.mjs
python3 tools/wake_report.py --all
```

第一步需要打包的 `docs/lab/body.gz`。已有进度可在神经与力学试验的命令后加 `--resume`。按[预留流程](VALIDATION.md)完成独立短窗试验。若短窗通过，再用下列命令核查三个跨昼夜额外初态。每轮最多连续 48 小时。每半小时保存一个仅限本机同版本使用的状态树，异常中断时重新运行同一命令。所有正式结果保存为普通 JSON。

```bash
node --max-old-space-size=112 night/extended.mjs --floor 1-12-normal 2-12-normal 3-12-normal
python3 tools/night_long_report.py --floor --complete
python3 tools/night_long_report.py --floor --complete --check
```
