# 15CB 独立验收记录 · 2026-12-30

被测 HEAD 为 6f36b24，模拟代码来自 8eb40d5，饮食脚本来自 79c1e4c。仅有已知无关观察室检查工具存在已跟踪改动，未加载该工具。没有改动模拟。结论限于下列场景，未重跑全部 166 项、27 例饮食、跨昼夜、繁殖或打包页。

## 结论与证据

**饮水改善可以复现。** [干预数据](review.json)来自独处口渴 4119 的两条轨迹。在接触纯水前的第 24 秒分别存档，保留每一条轨迹原来的位置、朝向、其他身体状态和神经状态。每个存档单独派生两组，只在其中一组移入另一条轨迹的感受器适应状态 wetFast 和 wetSlow。干预只用于检验机制。记录到第 30 秒。此时两种配方在 1 M 糖盘和纯水盘外没有其他液体浓度。

| 轨迹 | 感受器状态 | 首次强水味足部信号 | 唇部强水味时长 | 纯水吞入 nL |
| --- | --- | ---: | ---: | ---: |
| 旧曲线 | 保留 | 25.97 s | 0 ms | 0 |
| 旧曲线 | 换入新版 | 25.97 s | 430 ms | 3.9849 |
| 新曲线 | 保留 | 25.70 s | 460 ms | 4.0905 |
| 新曲线 | 换入旧版 | 25.70 s | 0 ms | 0 |

强水味以信号大于 0.5 计，足与唇分开测量。纯水盘实际减少量与吞入量逐组吻合。独立单测另含 35 秒原场景。四个分支支持该模型在这一次接近水源时受到水味适应影响，未区分快慢分量的各自贡献，也无法据此确定活体阈值。

[Cameron 等 2010，图 1e](https://pmc.ncbi.nlm.nih.gov/articles/PMC2865571/pdf/#page=9)支持溶质浓度升高时水响应减弱，文中未给出 0.4 M 蔗糖使通道完全关闭的测量结论。神经群体钙成像量不能直接等同于单个通道的电流。正确索引为 [PMID 20364123](https://pubmed.ncbi.nlm.nih.gov/20364123/)。新曲线还重新缩放了低浓度段，0.2 M 从约 0.138 变为约 0.103。该参数化应标注为受研究约束的假设，不能根据一次成功觅水认定参数真实。

**绕圈与误分类。** 319421 独立跑满 60 秒，实际饮纯水 3.7721 nL、糖液 95.6811 nL。用原判据（盘缘外 4 mm，离地小于 1 mm）逐次展开方向角，右糖盘五段里最大的连续角范围为 0.5765 圈。各段方向偏好很强，但没有一段绕足一圈。全程合并方向性 0.989 无法证明连续绕圈。另直接构造两种全水配置。传 pure 时前两盘仍有甜度 1、蛋白 0.7、香味 1。传 water 时三盘均为纯水。该对照仅验初始化，不能将原来 4.082 nL 的食物记录直接改名为水。

**接触几何。** [七个分支](pool.json)的初次断唇与摄入量重跑一致。[逐步回放](timing.json)采用相同 500 ms 存档，独立核对每次采样的实际网格命中。第 600 ms 步采样的姿态标记为 590 ms。唇最低点从前一步的 0.2433 升至 0.2601 mm，超过 0.25 mm 液面。用这一步的姿态离线重建，只换回基准姿态的 head 和 rostrum 角度会恢复接触，只换 haustellum 角度仍不接触。该结果仅定位瞬时几何，未闭环改变关节，不能确定上游唯一因果。断咽部侧支后，第 850 ms 首次断唇、900 ms 再接触、1350 ms 再断开，1460 ms 才满足交付脚本的 hinge 小于 0.75。不能把阈值时刻当成持续接触时长。

**飞行与存档。** [动力肌](ifm.json)、[着陆](landing.json)及水池报告去掉版本、时间等元数据后与原报告一致。翅应变急性切断组于 2380 ms 获支撑，支撑持续 3620 ms，2820 ms 停振。0.9699 是干预后 IFM 峰值，归零的峰值是翼应变输入。19 mm 平台有支撑但翅未停。动力肌复接后读数恢复，未见真正停稳复飞。[单测](unit.log)为 13/14，220 ms 含液恢复通过，420 ms 旧断言仍失败。

## 复现

在 6f36b24 的果蝇项目根目录运行，R 指向保留本目录的绝对路径。遵守与 EEG 项目的错峰安排。三个报告和两个自编探针分别存到新目录。脚本 verify.py 还可直接检查本目录已归档数据。

```bash
R=$(realpath results/audit/independent-15cb)
D=$(mktemp -d)
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MALLOC_ARENA_MAX=1 MKL_NUM_THREADS=1
function run_cb_audit() {
  nice -n 15 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs "$@"
}
cp "$R"/{review.mjs,timing.mjs,verify.py} "$D/"
run_cb_audit audit/pool_causal_audit.mjs "$D/pool.json"
run_cb_audit audit/ifm_diagnosis.mjs "$D/ifm.json"
run_cb_audit --test --test-isolation=none audit/ppk28_osmolarity.test.mjs audit/ifm_force.test.mjs audit/oral_motifs.test.mjs >"$D/unit.log" 2>&1 || echo "test exit $?"
run_cb_audit audit/landing_reflight_summary.mjs "$D/landing.json"
run_cb_audit "$D/review.mjs" "$D/review.json"
run_cb_audit "$D/timing.mjs" "$D/timing.json"
python "$D/verify.py"
```
