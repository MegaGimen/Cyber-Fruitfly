# 15CE 独立验收 · 2026-12-30

被测 HEAD 4a4b046，功能提交 a6698c4，测量修订 db0adcb。保留已有无关修改，未改变控制器。独立验收覆盖以下部分，未重跑全部 24 组、谱系全段、长程生活或浏览器。

## 新增局部投射

[图数据核对](graph.json)逐对读取 native_fly/graph 原图的方向和接触数，核对源符号与 ntsign.bin 一致，并重新统计目标总入度。正向 5552 对、29913 个接触，反向 46031 对、311369 个接触。两方向合计 51583 对，内部没有重复。抽查 social、display、court_inputs、direction 中可解析的标准三元组，未见重合。不保证所有工程路径都无重复。符号与数据文件一致，不能推断每个受体都做过生理实测。

有一处报告与实现不符。launch_court.mjs 在 targetKey 为 engage 时用 raw 分支，257 对、2984 个接触直接按带符号的接触量传入。engagement.mjs 和 release_bank.mjs 后续以接触量及放电尺度积分。该单位有其用途，和 pc、pip、pmp 的 fullIn 归一化不同。不能按文档机械再除一次。

## 因果与可重复性

[原 4 项测试](test.log)通过。原脚本 orchard_restore 是同一初态的完整重跑，哈希取样间隔 100 ms 并补末帧。它没有验证断路后恢复。[独立配对](paired.json)在 orchard 运行 30 秒，完整组与整桥断路组分别复现交付的神经、身体哈希。峰值与事件如下。

| 条件 | 发声 | 夹持 | 雌性开口 | aSP22 脉冲 | 接合 |
|---|---:|---:|---:|---:|---:|
| 新连接启用 | 0.0408 | 0.0105 | 0.0866 | 1 | 0 |
| 新连接断开 | 0.0981 | 0.0207 | 0.1164 | 3 | 0 |

另将同一个体的双向投射在 500 ms 关闭，800 ms 恢复，在临时缓冲区从当时神经状态重算正向 pc 输入与反向 launch 输入。各方向累计绝对输入均由正变零，再变为正。早期轨迹与未干预分支不同。可确认通路有效，不能宣称恢复后轨迹逐位等同于从未断开。交付中的 court 场景发声增强，与 orchard 方向相反，不要求所有个体行为一致。

## 其余项目

[口器重放](oral.json)完整匹配两个分支，30 帧姿态与三个角度齐全。三份 [180 秒存档](inventory.json)与新交付逐项一致，[副本](resume/)分别恢复至 180.36 秒。只验证存档和短时恢复，未重新跑满初始三分钟。已核对谱系和停翅脚本摘要及交付记录。预受精母体产卵不能代替未配对亲代繁殖。短断翼感反馈后仍反弹。15 分钟体水超量是旧版记录。

## 复现

从果蝇仓库根运行 python results/audit/independent-15ce/verify.py 核对归档。要复跑，在同版源代码上按顺序执行，先确认 EEG 项目资源空闲。R 指向本目录，P 为保留的 180 秒检查点目录。

```bash
R=$(realpath results/audit/independent-15ce)
D=$(mktemp -d)
P=/home/research/NNN/phase15/test15ce
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
function check_ce() {
  nice -n 15 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs "$@"
}
cp "$R"/{graph.py,paired.mjs,drink.mjs,verify.py} "$D/"
node audit/animal_inventory.mjs "$P"/matched_* > "$D/inventory.json"
bash results/audit/independent-15cc/resume.sh "$P" "$D/resume"
check_ce audit/oral_pose_budget.mjs "$D/oral.json"
check_ce --test --test-isolation=none audit/launch_court.test.mjs > "$D/test.log"
python "$D/graph.py" "$D/graph.json"
check_ce "$D/paired.mjs" "$D/paired.json"
check_ce "$D/drink.mjs" "$D/drink.json"
python "$D/verify.py"
```

## 4119 饮水回归

[独处口渴 60 秒](drink.json)中，新版进右糖盘区 6 次，最长连续停留 19.29 秒，三次进入水盘区，实际唇触水 420 ms，第 26.07 秒首次吞水。实际纯水摄入 3.9812 nL、糖液 66.9466 nL，终末体水 0.60216。关闭新增连接时分别为 4.0905、67.0080 nL 和 0.60225。两组盘面减量与吞入及口内余量平衡。保留自主喝水能力，未证明普遍改善。
