# 可复现的复眼与起跳试验

[观察室](https://megagimen.github.io/Cyber-Fruitfly/?scene=loomLeft) · [完整数据和阴性结果](../results/unified/radial/) · [试验次序与假设](PLAN.md) · [论文](../essay.md#radial)

## 现场运行

[场景](scenes.mjs)只保存动物和环境初态。运行中的[记录器](record.mjs)仅把同一份参数传给 [LensRoom](active.mjs)，旁路采样供页面使用。右侧选「复眼与起跳」，可以对比暗盘、静止和移动球、遮挡和横移，其他初态也能随时切换读数。两侧局部最大活动和胞体脉冲不是同一单位。亮度图每个视柱记录一个字节，显示时按当前头部坐标展开，灰色为没有匹配视柱的方向。

运动、代谢、生殖和学习仍在统一果园的 10 ms 步长上同时更新。振翅动力肌每 1 ms 记录脉冲，膜电导以 0.1 ms 子步积分。简化身体不运行逐关节 MuJoCo。身体参考点、关节坐标和感受器位置可离线与 MuJoCo 核对。雄蝇有同伴时额外运行 MaleCNS 全图的社交支路。孤立个体与雌蝇没有另起对应的全图脉冲模拟。其余运动与内分泌模块使用局部解剖及估计量。

## 快速复查

在仓库根目录按主说明安装 Node.js 依赖并准备 MaleCNS。运行需要 CPU。网页访问不需要重建原始连接表，复算神经实验需要。用 Node.js 24 和 Python 3.11，逐个运行即可。Python 报告脚本需要 NumPy 和 SciPy。

```bash
npm run test:radial
npm run test:observation
npm run test:contact-page
npm run test:archive
```

第一项核查打包、校准、感受器、单足、动力肌、历史结果结构和对应的部分重算。第二项执行打包计算程序和独立源程序的逐帧比对，比对 39 个场景，耗时较长。后两项分别核查保留的 27 场景和 21 场景版本。程序不需要 CUDA。一个场景一个实例，关闭模拟前先暂停可释放浏览器计算时间。

## 重做身体实验

常规的 `--check` 会检查全部结果条目并选择登记条件做数值重放。对下列支持该选项的脚本，同时加 `--check --all` 可比对每一组。去掉检查标记会直接生成对应实验记录，宜在工作副本中进行。

```bash
node radial/coupled_probe.mjs --check --all
node radial/coupled_probe.mjs --ventral --check --all
node radial/coupled_probe.mjs --posterior --check --all
node radial/power_probe.mjs --check --all
node radial/stance_probe.mjs --check --all
node radial/stance_probe.mjs --unloaded --check --all
node radial/stance_probe.mjs --active --check --all
node radial/drink.mjs --check --all
node radial/living.mjs --check
node radial/living.mjs --free --check
node radial/living.mjs --active --check
```

分钟对照各 44 场。最后三条的检查会复算部分开头并核对所有已存条目的初态及完整性。它们分别是固定基线、换中足与翅肌、合并视觉的三个版本。长试验按场保存中间结果，`CYBER_COMPOUND_PROGRESS` 只用于分钟对照，其余使用 `CYBER_DISK_PROGRESS`。需要继续同一个任务时传原来的进度文件和 `--resume`，不同版本和试验应使用各自的路径。

## 从原始解剖重建

先完成[视柱和眼位](../unified/OPTIC.md)中的原始数据重建，沿用相同的 `CYBER_OPTIC` 和 `CYBER_ANTENNA` 缓存。采集器只下载用到的标注范围。复算需要 mmh3、PyArrow、Requests、openpyxl、Pillow、PyMuPDF 及其它在原始重建中使用的库。身体配准另需 MuJoCo。原始投射、反馈回路和研究资料缓存留在仓库之外。建议限制 BLAS 线程，依次运行，避免同时保留两套大的中间矩阵。

```bash
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
python3 tools/radial_data.py --check
python3 tools/radial_bench.py --check
python3 tools/radial_sites.py --check
python3 tools/radial_loom.py --check
python3 tools/radial_dendrite.py --check
python3 tools/radial_pack.py --check
python3 tools/radial_cross.py --check
python3 tools/radial_launch.py --check
python3 tools/radial_head.py --check
node radial/sweep.mjs --check
node radial/indicator.mjs --check
python3 tools/radial_scale.py --check
python3 tools/radial_velocity.py --check
python3 tools/velocity_bench.py --check
python3 tools/velocity_pack.py --check
python3 tools/giant_paths.py --check
python3 tools/ventral_contact.py --check
python3 tools/stance_source.py --check
export CYBER_POSE_SAMPLES="$CYBER_OPTIC/pose-check.json"
node radial/stance_check.mjs --check
python3 tools/stance_match.py
CYBER_STANCE_SEED=538251 node radial/stance_check.mjs --stress
python3 tools/stance_match.py
```

[LC4 区室和成像](../results/unified/radial/LC4.md)另外使用以下步骤。先生成中间矩阵，再运行 JavaScript 比对实时模型。刺激文件约 101 MiB，不向观察室提供记录。

```bash
python3 tools/loom_sites.py --check
python3 tools/loom_reference.py --check
python3 tools/loom_transfer.py --left-unit --check
python3 tools/loom_transfer.py --check
python3 tools/loom_columnar.py --check
python3 tools/loom_cells.py --binary --check
python3 tools/loom_cells.py --check
python3 tools/loom_endings.py --check
python3 tools/loom_loop.py --check
python3 tools/loom_merged.py --check
python3 tools/loom_view.py --check
node radial/calibrate.mjs --check
python3 tools/loom_frames.py "$CYBER_OPTIC/fig3.bin"
node radial/retinogram.mjs "$CYBER_OPTIC/fig3.bin" --check --all
```
