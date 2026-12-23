# 复核感官、形态与脑活动

[雄性寻水](README.md) · [短时活动](ACTIVITY.md) · [项目的原始数据说明](../../../README.md#可选的原始数据)

从仓库根目录运行。生成报告可以只用已有结果。下列完整复核使用 Python 3.11、Node.js 24.22.1 和 CPU。各脚本有独立的输出检查，不会把报告中的活动或行为加载为仿真输入。只在确实重建某项记录时省略相应的 `--check`。也可以仅复核关心的部分。

```bash
python3 tools/thirst_report.py --check
```

## 一次性准备

[依赖版本](../../../requirements-observation.txt)记录了这里使用的环境。图像、骨架和单细胞测定文件保留在本地的可重用缓存。所有输入及派生指标的许可仍依各原始来源。运行本节会下载超过 1 GB 数据。首次构图后，分批读取指定神经元的突触坐标，无需加载完整点集。RAM 较小的机器不宜同时运行多个全图提取器。

```bash
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
export CYBER_OPTIC="$HOME/.cache/cyber-fly/optic"
export CYBER_ANTENNA="$CYBER_OPTIC/positions"
export CYBER_SS45730="$HOME/.cache/cyber-fly/SS45730"
export CYBER_FRU="$HOME/.cache/cyber-fly/fru"
export CYBER_WET="$HOME/.cache/cyber-fly/humidity"
python3 -m pip install -r requirements-observation.txt
python3 tools/data.py --all
python3 native_fly/build.py
```

## 候选身份

坐标来自 [MaleCNS v1.0](https://male-cns.janelia.org/download/) 的已追踪图和体素间距 8 nm 的突触点集，分区可能含未追踪伙伴。雌蝇连线和注释用 [FlyWire v783 及相应注释的固定下载版本](../../../tools/inputs.json)。不可混合数值 ID。形态比较用 [FlyLight](https://registry.opendata.aws/janelia-flylight/) 的 SS45730 及 [Sterne 等的补充骨架](https://elifesciences.org/articles/71679)。不将原始堆栈重新打包到网页。

```bash
python3 tools/npf_areas.py --check
python3 tools/npf_shape.py --check
python3 tools/npf_network.py --check
python3 tools/npf_landmarks.py --check
python3 tools/npf_imaging.py --check
python3 tools/npf_skeleton.py --check
python3 tools/npf_skeleton.py --wide --check
python3 tools/npf_registration.py --check
python3 tools/npf_registration.py --wide --check
python3 tools/npf_trogon.py --check
python3 tools/npf_female.py --check
python3 tools/npf_proximity.py --check
python3 tools/npf_convergence.py --check
```

图像比较若中断，可用相同命令并加 `--resume` 使用已经计算的信号通道。要从信号原片开始独立计算，不加这个参数。

## 电位和候选通路

```bash
node --max-old-space-size=125 --max-semi-space-size=2 unified/p1_measure.mjs --bridge --check
```

常规检查读取整套记录，核对投射对数和接触数，重跑果园和接触 A 的完整窗口。再加 `--all` 会重算 13 个释放条件。当前的全图未给内源肽定义新的释放位点、靶点或效力。
