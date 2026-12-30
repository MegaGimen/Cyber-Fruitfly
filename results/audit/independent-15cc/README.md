# 15CC 独立复核 · 2026-12-30

对照 860fd9f 至 b610418，模拟路径只改了 candidate.mjs 注释。代码提交 ce9813f 的主要增量是实验与统计。下列复核未改模拟实现，未启动长测或发布网页。

## 验收范围

- 重跑[口器](oral.json)、[飞行](landing.json)、[繁殖](lineage.json)交付脚本。除元数据外逐项匹配，四份实验报告的脚本摘要均与提交一致。检查六个饮食案例的访问次数、时长和液体收支。独立复跑全水组 60 秒，三盘都无甜味、蛋白或香味，实际唇触 430 ms，纯水盘减少与摄入均为 3.820788 nL，食物 0。其余五例没有全部重算。
- [存档盘点](inventory.json)直接读取三份 180 秒存档，核对解压摘要和体内收支。正常组从糖液吞入水 103.630 nL、吸收 41.443 nL，无独立水源组相应为 104.242 与 41.124 nL。无食物组未摄入。纯水摄入、飞行和体水溢出均为零。三组均在副本上通过版本校验，从 180 秒续至 180.36 秒。只验证恢复能力。原检查点保留在本机 phase15/test15cc。
- [口器原始姿态](independent.json)显示，590 ms 步读取 580 ms 姿态，唇最低点 0.24335 mm，600 ms 步读取 590 ms 姿态，唇最低点 0.26012 mm，已高于 0.25 mm 液面。交付的接触变化时刻正确，但两组共 30 行 poseAt、lipLowMm 均为 null。实际使用 jaw.last.at、jaw.last.low 和 jaw.last.pose。不能拿同一步神经更新后的 hinge 代替采样姿态。

## 繁殖结果

[只读逐帧记录](physical.json)随原脚本同一次执行。求偶组从零精子开始。3.13 秒是中心距小于 3 mm 的时长，雄蝇足端记录到来自雌蝇的接触点共 1.15 秒，其中前足 1.12 秒。0.52 秒是 songMotor 大于 0.1 的时间。实际肌肉输出与听觉输入另有读数，不能把运动驱动当作已发出特定歌声的时长。

`w.link`、雄蝇 `reproductive.tract` 和 `stats.transfers` 在该场景不存在。交付脚本默认回零，无法可靠检出成功。复核改读 `w.links[0].seal`，clasp 峰值 0.0208、engaged 0 ms、事件 0。雄性 store.ejected 和雌性 tract.spermReceived 都为零。雌性开口峰值 0.120。当前模型接合条件包含夹持大于 0.56 和开口大于 0.46，见 reproduction/coupling.mjs。这些仅是模型条件。

预受精组 23710 ms 产卵，转移到另一环境后只推进发育时钟。子代首个成虫步之前的时间为 921580385 ms，交付字段 emergenceMs 实际为 60 秒观察结束的 921640385 ms。子代移动 455.02 mm，未摄入。母子在各自世界的局部编号均为 1，需要跨世界唯一标识或转移映射。产卵本身不能证明交配、精子转移或受精。

## 触地与停振

使用相同视觉刺激和 38 mm 箱体，分别为[升高 19 mm 的平台](independent.json)与[静止地面](free/free.json)在 2710 ms 存档，各组在自身同一状态分叉。首次停振定义为翼幅首次低于 0.01。首轮记录到 4800 ms。因静止地面组尚未停振，两组 raiseToPower 均从头复跑至 7000 ms，原七个采样点完全一致。见[静止延长](more/extra0.json)和[升台延长](more/extra19.json)。

| 干预 | 升台首获支撑 | 升台首次停振 | 静止地面首获支撑 | 静止地面首次停振 |
| --- | ---: | ---: | ---: | ---: |
| 无 | 2720 ms | 未见 | 未见 | 未见 |
| wingCS | 2730 ms | 3520 ms | 3120 ms | 3520 ms |
| raiseToPower | 2720 ms | 3910 ms | 4330 ms | 5590 ms |

升台时单独断 moon 或 noWingGABA 也没有停振。两条件触地时刻不同，raiseToPower 断开后从首次支撑到停振分别为 1190 和 1260 ms。该差异只作为下一轮检验线索，不能排除机械负载和不同运动轨迹的影响。两组都是外部干预。未观察到完整自然着陆与复飞。

原报告 uIfm 包含多个上游来源，已由 wing_power.mjs 的 receive 加入反馈。elevator.mjs 的 musclePool 对其按细胞归一化后再加入其它输入。fbIfm 不能与 uIfm 重复相加。不同场景、时刻的原始输入比值不能当作单条投射的贡献比例。

## 复现

在果蝇仓库根运行 `python results/audit/independent-15cc/verify.py` 可检查归档。复跑需保留此目录，并在 b610418 同版源码上按下列顺序串行执行，避开 EEG 重任务。R 指向归档的绝对路径，D 是新的输出目录。

```bash
R=$(realpath results/audit/independent-15cc)
D=$(mktemp -d)
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
function check_cc() {
  nice -n 15 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs "$@"
}
cp "$R"/{check.mjs,lineage-check.mjs,verify.py} "$D/"
check_cc audit/oral_pose_budget.mjs "$D/oral.json"
check_cc audit/landing_budget.mjs "$D/landing.json"
check_cc "$D/lineage-check.mjs" "$D/lineage.json" "$D/physical.json"
P=/home/research/NNN/phase15/test15cc
node audit/animal_inventory.mjs "$P"/matched_* > "$D/inventory.json"
bash "$R/resume.sh" "$P" "$D/resume"
check_cc "$D/check.mjs" "$D/independent.json"
bash "$R/free-control.sh" "$D/free"
bash "$R/extend.sh" "$D/more"
python "$D/verify.py"
```
