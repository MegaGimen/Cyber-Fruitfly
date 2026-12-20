# 数据、代码与使用范围

本项目用于非商业研究和教学。仓库公开可见，各组成部分分别保留其许可。未为本项目原创部分另行授予通用开源许可。

- [Janelia FlyEM、Google Research 及合作者，MaleCNS v1.0](https://male-cns.janelia.org/)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。参见 [Berg 等](https://doi.org/10.1016/j.cell.2026.08.015)。本项目按 Traced 身份构图，提取带符号的局部接触计数、视轴估计和神经骨架采样。标本 ID 和派生权重的对应见 ecology/circuits.json 和 endocrine/extra.json。[全图包](docs/cns/index.json)保留 Traced 子图和原始突触接触数。基于 Lulzx/fly-brain 的节点排序和递质符号估计，按目的索引重排，分块差分压缩。脑图用简化骨架中心与线段采样表示细胞。[提取程序](tools/pack_cns.py)和[核对程序](observe/world/audit.mjs)记录处理方式。
- [Janelia FlyEM、Cambridge 和合作者，MANC v1.0](https://janelia.org/project-team/flyem/manc-connectome)，CC BY。依据 Gautham 等扩展数据 8、12 选取腹神经节细胞，另提取突触接触与传出神经候选，见 [reproduction/abdominal.json](reproduction/abdominal.json)。
- [Bates 等，BANC v888](https://doi.org/10.7910/DVN/7WTH1N)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。感谢 BANC 成像、重建和校订团队。根据发布的 v3 简化边表和细胞注释提取[雌蝇生殖子图](reproduction/banc.json)。按模型需要重排边与指定响应符号，原预测另列。
- [FlyWire Consortium，FAFB v783](https://flywire.ai/guidelines)，[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)。感谢 FlyWire Consortium、参与 FAFB 重建的标注者及原始成像团队。[Dorkenwald 等](https://doi.org/10.1038/s41586-024-07558-y)、[Schlegel 等](https://doi.org/10.1038/s41586-024-07686-5)。依照 [类型注释](https://github.com/flyconnectome/flywire_annotations/tree/a83b2776d60d5764cef36b927f5f9679c16c47a2) 和 [Shiu 与 Spiller 的模型表](https://github.com/philshiu/Drosophila_brain_model/tree/91bdd1e7dcf193f3e7ca5a8933497fcef63b7960) 匹配并筛选雌性回路，重新排列矩阵。保留其 [MIT 文本](Drosophila_brain_model/LICENSE)。FlyWire 数据及其派生内容保留非商业限制。
- [DoOR.data](https://github.com/ropensci/DoOR.data/tree/db323a496577c4b4a72b5c2fcd1859e07521ffb5)，Münch 与 Galizia，[DoOR 2.0](https://doi.org/10.1038/srep21841)。results/learning 中的原表及 learning/mushroom.json 中的选择、扣除基线和合并后的气味数据采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。
- [Lulzx/fly-brain](https://github.com/Lulzx/fly-brain/tree/ba0b4f815c00e81a2ef1f36165df2b1891e5e39c)，[MIT](fly-brain/LICENSE)。保留选用的表面着色、骨架解码、体表网格、映射和拟合步态。展示使用重采样骨架、简化网格和自建的局部仿真。此目录是依赖子集。
- [FlyBody](https://github.com/TuragaLab/flybody/tree/d015e9bfe441bd90ae431bac24c55cb74bdbce26)，[Apache 2.0](flybody/LICENSE)。采用上游简化的身体资产，前端提取关节轴和范围。翼拍数据经 [FlySuite](https://github.com/TuragaLab/FlySuite) 提供，保留 [MPL 2.0](licenses/FlySuite.txt) 与原始 wing_pattern_fmech.npy，网页对其抽样。
- [nftechie/doomfly](https://github.com/nftechie/doomfly/tree/71ecf53d78eaffaf1a57ed7b0ccf5d458abc9f33)，[MIT](doomfly/LICENSE)。使用 C++ 神经内核和输入校验清单，编译脚本适配 g++。未包含游戏资源。
- 实时渲染使用 Three.js 和 meshoptimizer，相关 MIT 许可在构建的页面中。更多论据与复现实验见 [essay.md](essay.md)。

## 新增材料与转换

- [Pugliese 等的配套材料](https://github.com/smpuglie/Pugliese_2026/tree/10e7661bf414ba7b4c2edf795cd36d0f878c17c0) 提供 MANC、mCNS 前腿突触矩阵和注释。仓库按需下载该版本，独立编写 CPU 对照程序，保存汇总统计。完整实验方法见[原论文](https://www.nature.com/articles/s41586-026-11195-y)。
- [Cui 等，2026，补充表 4](https://www.nature.com/articles/s41586-026-11315-8#MOESM5) 提供 4 个 IN1 身份与候选感觉神经元列表。[Giakoumas 等的代码与细胞清单](https://github.com/ZepengYao-Lab/Giakoumas-et-al/tree/9a82bcc1877e1285ac3a6db3c2417b8bb507d161/input/PhN) 用于匹配两组 StN 感觉纤维。依照 [FlyWire 条款](https://flywire.ai/guidelines)，在本项目中将 v783 表按身份筛选、分组、重排为接触矩阵。
- [Hürkey 等的电导模型](https://www.nature.com/articles/s41586-023-06099-0) 及补充表 2–4 提供膜参数。我们独立实现电流方程、插值及数值积分。应用于 10 个 DLM 运动神经元的输入映射来自本项目。
- [MaleCNS 视觉系统论文](https://www.nature.com/articles/s41586-025-08746-0) 和[列坐标约定](https://github.com/reiserlab/male-drosophila-visual-system-connectome-code/blob/main/docs/coordinate-systems.md) 用于建立近似视野。实时模型按 MaleCNS 列注释和上游接触数估计视轴。独立旧实验仍使用从 fly-brain 获取的 FlyVis 坐标资料。
- [MuJoCo](https://github.com/google-deepmind/mujoco) 用于本地力学计算及网页自选冲击。物理页的关节记录由本项目脚本生成，重放使用本仓库所列 FlyBody 与 fly-brain 资产。其余引用和参数区别见 [essay.md](essay.md)。

## 飞行平衡实验

- [Dhawan、Huang、Dickerson](https://doi.org/10.1016/j.cub.2025.12.024) 及 FANC 参与者。基于[作者的左侧感觉纤维与转向肌运动神经元接触表](https://github.com/serene-da1/Dhawan-et-al-2025-/tree/970feb58f6ab28435340958df1c429fbc031758e/Data/Synapse%20Tables)，按形态群计算总数。完整表按需从作者仓库获取。镜像右侧、相位响应、肌肉增益和跨标本对应均由本项目设定。
- [Teoh 等](https://doi.org/10.1371/journal.pbio.3003565) 的补充表 C 提供俯仰行为拟合系数，应用时做平滑插值与关节坐标换算。本项目独立实现了灵敏度和断路试验。
- B. Kemper Ludlow 等，[A multi-muscular, redundant strategy for free-flight roll stability behavioral data archive](https://doi.org/10.48324/dandi.001851/0.260521.0237)，DANDI 001851 v0.260521.0237，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。[论文](https://doi.org/10.7554/eLife.112125.1)为同行评议预印本。按固定时间窗计算角度统计并保留不完整试次。文件清单的标识、存储对象及 SHA-256 来自 DANDI API 及其[对应版本校验记录](https://github.com/dandisets/001851/tree/39b71a6a477bce4d7baa7cb4c9ae6dbb606b450e)。不分发原始录像。
- [Google DeepMind MuJoCo JavaScript bindings 3.7.0](https://github.com/google-deepmind/mujoco/tree/3.7.0/wasm)，[Apache 2.0](licenses/MuJoCo.txt)。网页加载器来自 npm 发布包并规范化空白字符，WebAssembly 二进制只做 gzip 压缩。程序与 FlyBody 物理资源分别保留原始许可。


## 主观察室的数值与回放

- [近壁视觉回放](docs/vision.html)、[飞行箱回放](docs/hall.html)和[75 秒起落回放](docs/long.html)为本项目生成的 3D 运动和神经信号。果蝇网格、骨骼和模型来源与其他回放相同。

- [Ketkar 等，2022，图 2A](https://doi.org/10.7554/eLife.74937)按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)发布。本项目从已发表的 L2 群体平均曲线读取四个降光响应的半衰时间，提取方法和小量汇总数值见[校验脚本](tools/contrast_reference.py)和[测量表](results/world/contrast-reference.json)。前方投影使用已有的复眼近似方位及 MaleCNS 触点，后续调制是本项目的假说。

- [Szlachcic 等](https://doi.org/10.3390/biology10090861)的翼频工作簿与 [Kathman 等](https://doi.org/10.1038/s41467-026-75945-2)的导航源数据用于重算汇总统计。[热感觉实验](https://doi.org/10.1038/s41467-023-42864-5)的图 4g、h 对应源数据提供温变与峰值放电率汇总。[脚本](tools/literature.py)记录下载网址与哈希，仓库保留[汇总结果](results/world/literature.json)。没有重新打包作者的整份工作簿。
- [Nayal 等](https://doi.org/10.1242/jeb.247752)图 2 和图 4 提供体水和干燥失水的量级。[NIST Chemistry WebBook](https://webbook.nist.gov/cgi/cbook.cgi?ID=C123922&Mask=4)提供参考挥发物的汽化焓。应用方式与近似见 [观察室方法](observe/WORLD.md)。
- [空场记录](docs/flight.html)、[果液对照](docs/meal.html)、[75 秒取食记录](docs/late.html)和[翻身记录](docs/righting.html)由本项目的神经与力学模型生成，采用相同的 FlyBody、FlySuite、fly-brain 和 Three.js 资产。脚本保存关节姿态，回放页面读取这些姿态。图中时刻表示仿真时间，数据不含活体录像。
