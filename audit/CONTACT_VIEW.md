# 口器与触觉的逐帧复核

在[研究版](http://127.0.0.1:8867/research-2f1d8aa.html?scene=life&channel=contactCells)按启动，或先用[糖液小滴](http://127.0.0.1:8867/research-2f1d8aa.html?scene=dropHalf&channel=contactCells)看近景。点击口器可切换相机。暂停后方向键左右逐帧，切换至「吞咽与吸收」可查累计量。读数来自选中个体的同一帧，左侧的激素不会跨帧刷新。每一步是 10 毫秒。

1. 左右触毛按各自实际采样位置计数，旁边的唇端接触是组织网格接触。两者无须同时出现。只有唇端与同一来源在运动前后都保持实际接触，口器和泵允许时才会吸入。
2. 本步取液按该个体从相应来源取走的差额计算。吞入是泵排出到消化道的量。口中余液是该步末的实际存量。剧烈动作后也可能没有新的取液而仍能吞入。
3. GNG054、GNG252、GNG094 和 GNG108 的膜活动显示同一类型在局部图中的均值。前两者涉及[停食的急性干预](MOUTH_TOUCH.md)。单个读数不足以标记饥饿、停食或饱足。下方从运动神经读出伸喙、中间关节、伸唇和左右外展。
4. [显示示例](../results/audit/phase15bv_contactDrop.png)的糖滴第 122 帧只有左侧接触，取到约 0.097 nL，当前步尚未咽入，口中仍存 0.172 nL。累计摄入的 8.41 nL 是此前许多步的结果。

[2f1d8aa 研究包](../results/audit/phase15bv_worker.json) SHA-256 为 47fcd9e19256e148bb44c6d27ba8ffef025e9cf918fb4cad967e2cf165ff32dc，63 个场景启动。水池仅 3.9479 nL，未通过原 30 nL 标准。保留原先公开页和默认页。[Chromium](../results/audit/phase15bv_browser.json)启动、相机、暂停、逐帧往返、9 个场景的三个栏目和 3 个直达链接经过检查。1220×780 视口中末行完整可见。不能外推为所有屏幕。与 7163f8d 的[从零生活 18000 步](../results/audit/phase15bt_packed-exact-life-18000.json)及另六个场景共 20000 步比对。旧字段、轨迹和摄入全部一致，新增读数由独立状态向量和液体账本校核。新增的两次深度重放均包含撤回和恢复，不能把两次运行的步数相加冒充一个个体的时间。

用干净的 2f1d8aa 工作树 D，当前目录含审计脚本，U 为测试输出目录。六个短试验依次为 landLight、landShade、landStop 各 200 步，loomFast 500 步，dropHalf、dropSip 各 450 步。第七个为 life 18000 步。

```sh
mkdir -p "$U"
(cd "$D" && python tools/pair_page.py --community --integrated --out "$U/index.html")
node audit/living_parity.mjs raw --root "$D" --scene life --steps 18000 --out "$U/raw.json"
node audit/living_parity.mjs packed --root "$D" --html "$U/index.html" --scene life --steps 18000 --ref "$U/raw.json" --out "$U/packed.json"
(cd "$D" && node audit/worker_verify.mjs --html "$U/index.html" --require-local --require-dsk --require-water-state --require-air-state --require-compartments --require-contact-state --out "$U/worker.json")
```

最后一条会保留水池失败并返回非零。测试输入和输出没有参与动作产生。场景启动和面板复核分别计入。
