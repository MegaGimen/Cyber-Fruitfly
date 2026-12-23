# 同伴感觉试验的复算顺序

[主报告](README.md) · [依赖与图谱准备](../thirst/REPRODUCE.md) · [项目的原始材料说明](../../../README.md#可选的原始数据)

从仓库根目录运行。同一机器上可顺序执行，仿真只需要 CPU。若只检查表格与文字，从已经提交的结果运行 `python3 tools/central_report.py --check`。更细的复核按下列顺序。不要将原始文件复制成另一个标本的编号表。

## 原始生理记录、配准和嗅觉

[frulhns](https://github.com/jefferis/frulhns) 的原始二进制文件依其原有许可单独下载，由脚本核对哈希。需要复用 [VFB 模板](template.json)的 176 个分块及索引。图谱坐标检查分块读取，单个掩模处理后释放。单细胞电镜骨架以弧长压缩到约 2 μm 的格子，只缓存于本地。先按形态匹配，再读活动作比较。

```bash
python3 tools/fru_recordings.py --check
python3 tools/fru_identities.py --check
python3 tools/fru_landmarks.py --check
python3 tools/fru_swc.py --check
python3 tools/fru_shapes.py --check
node --max-old-space-size=125 --max-semi-space-size=2 unified/fru_assay.mjs --check --all
node --max-old-space-size=125 --max-semi-space-size=2 unified/fru_assay.mjs --timing --check --all
python3 tools/fru_comparison.py --check
```

## 化学输入与整身轨迹

```bash
python3 tools/song_inputs.py --check
node unified/p1_measure.mjs --check
node unified/song_capture.mjs --check
node unified/song_compare.mjs --check
node unified/song_body.mjs --check
```

`p1_measure` 和 `song_capture` 常规复核各重跑两个窗口。`song_body` 核对全部成对恢复和投射，同时重算四个条件。上述三个程序可附加 `--all` 独立重放所有场次，时间较长。原始运动持续回馈感受器，只有 `song_compare` 使用固定的放电序列。

## 翅缘和腿的独立输入

```bash
python3 tools/ir52_identify.py --check
python3 tools/ir52_shapes.py --check
python3 tools/ir52_oracle.py --check
node unified/ir52_assay.mjs --check --all
node unified/ir52_body.mjs --check
node unified/ir52_delta.mjs --check
node perception/signal.mjs --check
python3 tools/central_report.py --check
```

`ir52_body` 的常规检查读取完整 117 场并重跑四场。`ir52_delta` 重算第一个配对，附加 `--all` 可重新运行全部。观察室在多个条件间共享只读解剖图，每只活跃的雄蝇保留独立的状态、电流和延迟队列。不同进程各自载入一份图，内存有限时宜串行运行。
