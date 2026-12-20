# 固定墙、局部风与气味

[稳态场与通量核查](../results/life/ventilation/) · [假设和比较条件](PLAN.md)

求解器给出空气和单种挥发物的空间分布。两侧触角在当前位置取样。实验中的果蝇无法接触计算网格、物体编号或食源位置。身体当前位置的风参与热交换、气动与风向感受。只更换气味的控制保持入口的均匀风速。正式生存组和原始关节试验未复用这些固定场。

**模型边界。** 入口风、温压和湿度不变。高墙和宽墙接近贯穿整个竖直方向。气流计算使用二维水平截面，表面反弹近似无滑移。边界施加均匀平衡分布。面速度的守恒投影修复残余散度，固体面法向速度保持零。浓度使用三维网格，表层按本项目的参考释放率交换，其他单元只有平流、扩散和背景损失。浓度迭代是求稳态的计算方法，不能把迭代次数解释为实际放气时长。稳态解只用于相同几何和持续的源。没有真实空气中的混合物成分或绝对气体浓度预测。

**文件。** [六个网格](../results/life/ventilation/)分别有 JSON 参数和校验值及 gzip 数据。解压后的数组按 x 最快、y 次之、z 最慢排列，前四个平面为水平与纵向分量、东面法向速度、北面法向速度。随后是 nz 个浓度平面。以上都是小端 32 位浮点数。最后一个单字节平面表示是否在固体内。反向场用相同求解结果，取反 y 坐标和对应风速分量。

**复算。** 正常检查命令为 `npm run test:ventilation`。从零生成后再对照需要小端平台上的 C++17 编译器、Python 3 和与项目一致的 Node。默认使用单进程和一个网格。编译器和数学库可能影响末位，故同时提供从发布场独立重算收支的程序。

```bash
python3 ventilation/build.py --check
node --max-old-space-size=85 --max-semi-space-size=2 ventilation/check.mjs --check
python3 tools/ventilation_report.py --check
node --max-old-space-size=98 --max-semi-space-size=2 ventilation/trials.mjs --resume
```

前两行去掉 `--check` 可以更新场和审核资料。每个身体试验保留到 30 秒，在 6.4 秒另做同一时刻的判读。需要同时复核气味和摄食行为时，待各组全部结束再运行 `python3 tools/ventilation_report.py --body`。
