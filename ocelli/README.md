# 照度突变时的单眼与复眼投射

[原有方法](PROTOCOL.md) · [全部结果](../results/night/ocelli.md) · [共识字段核查](../results/night/nt-source.md) · [论文和局限](../essay.md#951-关灯后制动单眼能否传到转向肌)

正向假设来自另一种双翅目昆虫，反相信号只用于检查模型对极性假设有多敏感。这个目录的脚本给亮度信号，不给定偏航或制动。试验的两种极性都没有用于正式生存批次。无附加输入时，与相同控制器的飞行逐样本核对。

核查公开数据使用 `npm run test:ocelli`。重新提取还需[完整本地输入](../README.md)和 Python 的 numpy、pyarrow。执行下列命令可按相同的细胞编号和方向重建对照。

```bash
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
python3 tools/verify_nt_source.py --check
python3 ocelli/extract.py --check
node --max-old-space-size=82 ocelli/bench.mjs --check
node --max-old-space-size=84 ocelli/steps.mjs
python3 tools/ocelli_report.py --steps --check
```

神经响应和身体运动的重复计算不比较实际运行时长与进程内存是否相同。每个对照使用单独的初态副本。中断时加 `--resume` 继续尚未完成的场次。

## 复眼的全视野亮度扰动

[预先规定的条件](COMPOUND.md) · [18 个电流对照和 33 场自由飞行](../results/night/facets.md)

由独立提取的复眼亚图算电流。关灯前、阻断后的物理采样和起落记录均与单眼试验中的原模型逐场核对。先保存单眼数据再运行带身体的试验。复核命令如下。

```bash
OPENBLAS_NUM_THREADS=1 python3 ocelli/compound.py --check
node --max-old-space-size=100 ocelli/facet-test.mjs --check
node --max-old-space-size=100 ocelli/facet-test.mjs --flight --check
python3 tools/facet_report.py --check
```

去掉后三行中的 `--check` 可重建对应数据。计时与内存随硬件而改变。
