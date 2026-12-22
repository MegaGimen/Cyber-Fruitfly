# 复眼和视叶输入的核对

[解剖与光轴](../results/unified/optic/README.md) · [时间响应](../results/unified/optic/TIMING.md) · [运动目标尺寸](../results/unified/optic/TUNING.md) · [实验记录](optic-plan.md) · [论文](../essay.md#optic)

这组试验检查真实视柱、通路权重的符号、分级膜电位与局部反馈。数据只在眼部显示器与神经模型之间传递。单元是视柱光强、相对电位或估算突触传递量，不能用来替代全图中的放电次数。LC10a 尺寸偏好没有通过，此处没有按目标位置、宽高或求偶效果去拟合网络。

## 日常核对

`npm run test:optic` 只用 Python 标准库，交叉检查所有成绩表、抽样数、公开记录及报告。没有联网重算电镜坐标或重启实验。

## 用原始数据复算

先按[连接组说明](../native_fly/README.md)准备 MaleCNS v1.0 的 Traced 图、原注释和同顺序递质表。需 Python 3.11、NumPy、SciPy、PyArrow、openpyxl、requests、mmh3、rdata、Pillow、PyMuPDF。试验使用 CPU，不需要 PyTorch、CUDA 或训练。公开的电镜出处、许可及衍生物说明见 [NOTICE](../NOTICE.md)。光轴和补表文件版本及校验值见[来源清单](../results/unified/optic/axes.json)，只有摘要和提取数值进入仓库。原始期刊图、论文和 R 文件留在本机。

以下命令按顺序运行。最后的空间反馈验证耗时最长。本地单任务重算时，投射分区阶段峰值常驻约 651 MiB。缓存目录同时保存 R、L 两侧的中间矩阵，预计需几百 MiB，加上重建所需的原始连接图另计。

```bash
export CYBER_OPTIC=/tmp/fruitfly-optic
export CYBER_ANTENNA="$CYBER_OPTIC/positions"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
python3 tools/optic_columns.py --check
python3 tools/optic_axes.py --check
python3 tools/optic_flow.py --check
python3 tools/optic_lamina.py --check
python3 tools/optic_reference.py --check
python3 tools/optic_fields.py --check
python3 tools/optic_feedback.py --check
python3 tools/optic_feedback.py --left --check
python3 tools/optic_terminal.py --check
python3 tools/optic_returns.py --check
python3 tools/optic_motion.py --check
python3 tools/optic_branch.py --check
python3 tools/optic_profile.py --check
python3 tools/optic_spatial.py --check
python3 tools/optic_spatial.py --all --check
python3 tools/optic_report.py --check
```

去掉 `--check` 会更新本地的公开记录。在独立目录复算时，应保持当前版源码和输入一致。最后一组可在首次运行前设置 CYBER_RETINAL_PROGRESS 指向临时进度文件。用相同版本加 `--resume` 后会恢复已完整完成的组。没有将未来神经活动或身体状态加载到观察室。

## 解释范围

- Hoeller 等的分层结果来自右侧，在左侧复用层次结构。细胞、实际突触与侧别仍分别来自本地标本。
- 只有部分 R1–R6 和内感光细胞能对到已追踪连接。直接给 L1–L3 视柱亮度变化是一个标明边界的输入条件。右侧和左侧的感光覆盖度不同，不能以补列后的反应宣称已经补回原生受器。
- 在同一张光轴表内留出的插值误差，比两份不同实蝇资料之间的角度差小得多。相同标本的接触数、成像实验与统计代理分开。
- 方向吻合的上游反应仍可能推不出正确的尺寸或全身行为。以 7 个解剖索引初筛，在其余细胞验证。两边的结果都在报告中。
