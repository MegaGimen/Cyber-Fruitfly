# 用实测小眼方向重算暗轮廓

[光轴标定与电流](../results/life/aperture.md) · [原试验与判据](PROTOCOL.md) · [原有视觉投射](../steering/README.md)

这里把理想的均匀六边形采样与另一只实蝇的微型 CT 光轴做对照。原有 339 枚视觉投射和下游接触表保持不变。只有感受器模块读取外界表面。用 2.5° 分辨率积分可见的角度，按高斯响应展宽，之后再由各标本视柱采样。视野最靠近极点时以有限水平核近似。相同三维投影中外箱作为中性背景。只有一块从地面升起的内墙，不覆盖有透光率、颜色或复杂遮挡的场景。

**数据。** [研究论文](https://www.nature.com/articles/s41586-025-09276-5)的作者提供了 [eyemap_T4](https://github.com/reiserlab/eyemap_T4/tree/99d2a43123db636cedb55af9ff31a59657e7d17e) 和 [GPL-3.0 许可](https://github.com/reiserlab/eyemap_T4/blob/99d2a43123db636cedb55af9ff31a59657e7d17e/LICENSE)。这里另写计算程序，只提交拟合统计、参数和边界。源表由外部下载，校验值见 [geometry.json](geometry.json)。在坐标对应上使用眼网格的 p、q 及[雄性视柱坐标](https://github.com/reiserlab/male-drosophila-visual-system-connectome-code/blob/main/docs/coordinate-systems.md)。跨标本的中心对应是模型假设。明暗适应宽度取自[光感受器电压测量图 7 补充图 2](https://doi.org/10.7554/eLife.26117)。每一帧的图像变化仍属于简化光学，没有模拟动态视网膜移动。

**复查。** 普通检查不需要下载大脑数据，运行 `npm run test:aperture`。从原始论文表开始可用 NumPy 和 rdata 1.1.0。示例如下。

```bash
curl -fL 'https://raw.githubusercontent.com/reiserlab/eyemap_T4/99d2a43123db636cedb55af9ff31a59657e7d17e/data/eyemap.RData' -o /tmp/eyemap.RData
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 aperture/fit.py /tmp/eyemap.RData --check
node --max-old-space-size=86 aperture/test.mjs --check
python3 tools/aperture_report.py --check
```

自由运动记录按种子和侧别分成小文件。运行 `node --max-old-space-size=87 aperture/trials.mjs --resume` 重建开发对照，附加 `--held` 重建新初态。已保存的场次会先核对条件和源代码指纹。需要独立从头运行时使用另一份目录并去掉 `--resume`。汇总分别用 `python3 tools/aperture_report.py --initial` 和 `python3 tools/aperture_report.py --held`。每组摄入口径一致，按判据记录碰撞、清空远侧、口器实际摄入的先后。
