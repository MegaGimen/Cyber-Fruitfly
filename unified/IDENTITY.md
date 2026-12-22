# 复核雄性社交神经分支

[观察三蝇接触](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactA) · [触碰到神经传递](../results/unified/identity/README.md) · [细胞身份](../results/unified/identity/IDENTITY.md) · [电位与断路](../results/unified/identity/CIRCUITS.md) · [实验计划和新增条件](social-identity-plan.md)

网页只包含初态、身体几何、感觉映射和神经模型。多只同场时还需加载同源的 docs/cns 图数据。实验中的细胞直接刺激、断路、强度测试、膜电位基线比较和形态排名不进观察室。日常复查不需要下载显微镜原图。

## 日常验证

在仓库根目录，使用 Node 24、Python 3.11 和仓库的 npm 依赖。按顺序运行，避免同时常驻多份全图。

```bash
npm run test:identity
npm run test:community
```

前者重算驱动线、基线、翅肌来源和一部分固定条件重放，检查全部归档。后者复核网页中的打包程序、现版 25 种初态及另存的 21 种历史初态、回放、发育、历史实验和文献索引。完整复算需要更长时间。下面的命令会替换相应的结果文件，建议在独立副本执行。

```bash
node unified/driver_assay.mjs
node unified/candidate_screen.mjs
node unified/tutu_assay.mjs
node unified/wing_origin.mjs
node unified/rival_test.mjs
node unified/tarsal_assay.mjs
node unified/feedback.mjs
python3 tools/identity_report.py
python3 tools/pair_page.py --community
```

全图使用已追踪子图，读数表只挑选要显示的细胞。历史翅肌输入用 `legacy` 参数关闭后来新增的 7-T 电流，和 abbb3e2 保持同口径。本页电流记录使用 8dac804 的输入。[当前嗅觉输入](ANTENNA.md)另行复验。没有把旧版的人工 CAP 或 MAP 控制器带回试验。tarsal_assay 和 feedback 独立捕获相同场景，其中一次无干预重放必须逐组匹配现场放电。干预只作用于离线原始图副本。对需要恢复的长任务可设置 CYBER_FEEDBACK_PROGRESS 为可写的临时文件路径，重试用同一份代码、同一份输入加 `--resume`。

## 核对解剖与实验来源

先按照[全图重建说明](../native_fly/README.md)准备 MaleCNS v1.0 公开原始表、native_fly/graph 及上游身体数据。电镜骨架来自 [Janelia FlyEM、Google Research 和合作者](https://male-cns.janelia.org/download/)，许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。公开的是提取的类型、编号、组合、接触计数、统计和结果。其余大文件按来源下载。需要 numpy、pandas、pyarrow、scipy、opencv-python、openpyxl、h5py、PyAV、MuJoCo 3.3.7 以及 Poppler 的 pdfimages。

```bash
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
export CYBER_MORPH=/tmp/fruitfly-skeletons CYBER_FLYLIGHT=/tmp/fruitfly-stacks
python3 tools/social_identity.py --skeletons --check
python3 tools/identity_shape.py --check
python3 tools/identity_stacks.py --check
python3 tools/identity_tables.py --check
python3 tools/tutu_data.py --check
python3 tools/leg_contact_data.py --check
python3 tools/leg_oracle.py --check
```

两个缓存目录共需约 600 MiB 额外空间，具体大小取决于上游文件。显微体数据逐通道解码。identity_stacks 可以用 `--resume` 重用相同程序和文件的已解码评分。输入包括 [FlyLight 数据集](https://registry.opendata.aws/janelia-flylight/)、[Chiu 等论文图 2](https://authors.library.caltech.edu/records/tsgdb-exq24)、[Rubin 等正文和补充资料](https://doi.org/10.1016/j.cub.2026.08.013)与 [Schretter 等扩展数据](https://doi.org/10.1038/s41586-024-08255-6)。补充视频的文件名由人工在指定秒数读取，清单在 [rubin_video.json](../results/unified/identity/rubin_video.json) 内，脚本只核对编号和本地类型。

形态试验使用统一模板原坐标。每个信号通道以 2 × 4 × 4 个 z、y、x 体素为单元取最大值，做 log(1+x) 变换后相减两种高斯平滑结果，标准差分别为 1.5 和 5 个单元。沿骨架按弧长采样，测试各轴 0 或正负两个单元的平移。另存反转 z 轴的负对照。原始通道索引、比例尺、筛选和文件散列随记录保留。单独命中一个亲本标记，或者在候选池内得分第一，都不能确认特定遗传交集。
