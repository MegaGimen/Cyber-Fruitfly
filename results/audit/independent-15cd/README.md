# 15CD 独立验收 · 2026-12-30

验收 HEAD 3b9873e。对比 234ffc4，执行方修改了测量脚本、结果与文档。动物控制器未变。运行时使用 Node 24.22.1，单进程、低优先级。既有 tools/observation_check.mjs 修改未参与模拟。未重新发布观察室。

## 求偶因果检查

在同一 CandidateRoom 的 orchard 场景运行三次各 30 秒。[独立脚本](p1.mjs)只在实验实例中截取雄性 brain.P1 的读写。高值组在读取时返回旧版报告峰值 0.9639，不改各细胞的状态。整组断路用已有 cut.P1。对照组的原细胞值、发声和夹持峰值与交付吻合。[三组原始记录](p1.json)含采样到的读取位置、时间和逐帧摘要。

| 干预 | 148 颗 pC1 的实际均值峰值 | pIP10 峰值 | 发声输出峰值 | 夹持峰值 | 雌性开口峰值 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 完整 | 0.02333 | 0.09592 | 0.09811 | 0.02067 | 0.11637 |
| 仅把 P1 汇总读数固定为高值 | 0.02332 | 0.09602 | 0.09826 | 0.04181 | 0.11640 |
| P1 断路 | 0 | 0.00202 | 0.000063 | 0.01047 | 0 |

三组接合均为零。断路强烈削弱发声。单抬汇总值改变了夹持，但不足以恢复发声和接合。该对照没有重新激活整个神经元群，不能排除特定细胞募集不足。两个不同控制器的峰值比不能定位单一病因。旧版 IntegratedRoom 的 peakP1MaxCell 填零是脚本缺失值，不能当成细胞静默。

[社会回路](../../../thirst_circuit/social.mjs)中，最大值在 156 颗细胞上计算，均值的分母为 148。均值峰值在 720 ms，最强单细胞峰值在 750 ms，此时只有三颗高于 0.5。最强细胞 519297（pC1_2a）在当前 social.json 中有一个直接到 pip 的突触，直接到 engage 的计数为零，另有到 pc、relay 等的间接路径。13 颗 pc16 中最高值为 0.0112。下游使用分细胞投射，标量另有间接反馈。不能直接用最大值替换均值。

## 飞行对照

交付的 [14 个分支](landing.json)全部复现。另在每种环境自身的 2710 ms 存档上做[短暂断开与复接](window.mjs)，比较[六组结果](window.json)。270 ms 按升台完整对照的支撑时长选用，仅作诊断。记录到 7000 ms，翼幅首次小于 0.01 计首次停振。

| 条件 | 不干预 | 断 270 ms 后复接 | 持续断到试验结束 |
| --- | --- | --- | --- |
| 19 mm 升台 | 未停振 | 未停振 | 3710 ms 停振 |
| 静止地面 | 未停振 | 未停振 | 3980 ms 停振 |

升台短断组累计支撑 300 ms，2980 ms 动力肌运动神经元平均活动 0.257，3100 ms 已回到 1.107，翼幅一直未降至停振。持续断开会同时改变飞行和接触历史。现有证据支持翅反馈有助于持续振翅，不能据此断定正常着陆只缺这一条反馈，也未实现停稳后复飞。

## 读数、谱系与生存

- [口器](oral.json)两组 30 帧时间和高度已恢复，与交付结果吻合。head、rostrum、haustellum 仍各有 30 个空值。应使用 labella/placement.mjs 的 parameters(j.pose) 读取解算角度。
- 本轮未另跑 60 秒谱系。核对新脚本摘要、阳性夹具实现和[交付记录](../phase15cd_lineage.json)，与[上一轮同控制器实测](../independent-15cc/physical.json)的接触、夹持、羽化和结束时间一致。阳性夹具验证读数，未配对组无接合或精子转移。预受精子代有移动但未摄入。transferMap.sourceWorld.fertilized 在落盘结果缺失，不能当作已验证的受精记录。
- [三组检查点盘点](inventory.json)与原报告按房间名逐项一致，包含文件哈希。用副本从 900 s 恢复到 900.36 s，三组均存活且无非数值。正常组体水超量 136.63 nL，撤独立水源组为 144.92 nL。三组均无飞行或纯水摄入。仅验证恢复能力和早期对照。未重跑最初 15 分钟或启动长测。

## 复现方式

在仓库根运行 `python results/audit/independent-15cd/verify.py` 可核对归档。复跑使用 3b9873e 同版源码，R 指向保留的验收目录。确认与 EEG 项目错峰，检查点须为 900 秒副本。临时结果单独写入 D。

```bash
R=$(realpath results/audit/independent-15cd)
D=$(mktemp -d)
P=/home/research/NNN/phase15/test15cc
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
function check_cd() {
  nice -n 15 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs "$@"
}
cp "$R"/{p1.mjs,window.mjs,verify.py} "$D/"
node audit/animal_inventory.mjs "$P"/matched_* > "$D/inventory.json"
bash "$R/resume.sh" "$P" "$D/resume"
check_cd audit/oral_pose_budget.mjs "$D/oral.json"
check_cd audit/landing_an19_study.mjs "$D/landing.json"
check_cd "$D/p1.mjs" "$D/p1.json"
check_cd "$D/window.mjs" "$D/window.json"
python "$D/verify.py"
```
