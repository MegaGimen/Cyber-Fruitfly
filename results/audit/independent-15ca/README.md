# 15CA 独立复核 · 2026-12-30

从仓库根运行。被测 HEAD 为 c239bad，模拟与验收代码与 a95380d 一致。主工作树保留已有的观察室工具改动和未跟踪文件，本次探针不加载这些文件。未重新冻结源码。未改动物模型、未重跑全部 162 项或全部 20 个饮食条件，未查验公开部署。

- [test.log](test.log) 两组共 9/10。动力肌 5/5。历史固定时刻的 `volumeNL > 0` 断言仍失败，测试未执行到其后全部恢复比较。
- [diagnosis.json](diagnosis.json) 和 [landing.json](landing.json) 为交付脚本独立重跑。除生成时间与提交元数据外，与上级目录同名主题的 phase15ca 文件数值一致。复现脚本输出不等同于认可指标含义。
- [review.json](review.json) 以相同场景对照未干预、`wingFeedback`、`airFeedback`。trace 是逐 10 ms 的位置、朝向、翼幅、动力肌上游 wingCS 与 24 个钙池的 SHA-256。只对这些量声明一致。`airFeedback` 会影响多条通路，不能从这组试验单独归因于某一颗神经元。口器的 observationsMs 只记录出现过的信号，缺键计零。唇部水味、足端糖味用左右最大值，开唇使用两侧平均，保留原检测阈值。触觉、味觉、实际摄入分开。盘区沿用盘边外 4 mm、离地小于 1 mm。
- [scope.json](scope.json) 在原 38 mm 箱中升高 19 mm 平台，记录飞行后支撑、反力和是否停翅。对原 pool 将纯水盘中心 x 分别置于 1 至 5 mm，其他条件固定，各 3 秒。hunger 用属性读取栈采样两种场景头 60 步，不改变读取值。只用于识别活跃代码，不能证明长程没有影响。
- [pulse.json](pulse.json) 跟踪初次脉冲差异与每组肌纤维的钙池。idx 从零开始，时间沿用原脚本的外层 w.ms 标签。actual 按解算器原式从四组信号与当时制动量复算，reported 是交付脚本的读数。

复现时使用独立输出目录，先确认资源空闲。测试预期有一项失败，保留退出码并继续其余独立检查。

```bash
R=results/audit/independent-15ca
D=$(mktemp -d)
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
function run_independent_ca() {
  nice -n 15 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs "$@"
}
run_independent_ca --test --test-isolation=none audit/ifm_force.test.mjs audit/oral_motifs.test.mjs >"$D/test.log" 2>&1 || echo "test exit $?"
run_independent_ca audit/ifm_diagnosis.mjs "$D/diagnosis.json"
run_independent_ca audit/landing_reflight_summary.mjs "$D/landing.json"
for test_name in review scope pulse; do
  run_independent_ca "$R/$test_name.mjs" "$D/$test_name.json"
done
```
