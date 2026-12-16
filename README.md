# Cyber-Fruitfly · 数字果蝇观察室

[启动 3D 观察室](https://megagimen.github.io/Cyber-Fruitfly/) · [墙后觅食](https://megagimen.github.io/Cyber-Fruitfly/?scene=wall) · [激素干预](https://megagimen.github.io/Cyber-Fruitfly/hormones.html) · [嗅觉学习](https://megagimen.github.io/Cyber-Fruitfly/learning.html)

如果把食物放在墙后，果蝇会越过墙、绕行，还是一直碰壁？把视觉、嗅觉、饥饿和运动回路接入同一模拟环境，再逐条切断它们，观察行为怎样变化。

打开观察室，选择“矮墙后水果”，按启动。用左右方向键前后移动 10 毫秒，滚轮放大，点击小地图切换视角。左侧显示激素和内在状态，右侧显示神经活动。重置会抽取新随机种子。可在 [essay.md](essay.md) 查阅每条回路的证据、假设和断路结果。

## 模型实际读取什么

| 层次 | 数据与用途 |
|---|---|
| 实时观察室 | 从 [MaleCNS v1.0](https://male-cns.janelia.org/) 提取涉及 1,124 个雄蝇神经元 ID 的局部投射。另从 [FlyWire v783](https://flywire.ai/guidelines) 提取 26 个雌性细胞的生殖相关投射。部分按群计算。两份标本的 ID 独立 |
| 结构与活动 | [观察室](observe/) 对 165,122 个神经元的骨架数据做空间抽样，背景有 52,628 个点。335 个映射位置显示当前局部细胞或细胞群的相对响应 |
| 条件化 | [学习实验](learning/) 从 DoOR 读取气味响应，在 1,342 个 Kenyon 细胞到 4 个蘑菇体输出细胞的 2,725 条已有连接上改变传递系数。只在学习实验中开启 |
| 完整图与物理 | [独立 CPU 实验](native_fly/) 使用 165,122 节点和 25,563,197 条有向连接，含 124,025,046 个突触接触。只在本地按需构建 |

例如左右触角各自采样，74 个 ORN_DM1 对两个 DM1_lPN 的投射按接触数加权。随后两条候选中继路径把这对信号传至 DNa02。能量经胰岛素样信号、AKH、酪胺等变量影响神经增益。左右转向差控制简化身体，运动后的新位置改变下一次采样。

**研究边界**　电镜提供解剖连接与接触数。递质符号部分来自预测，生理效能、受体响应、增益、步态协调、飞行稳定和发育时间含人工假设。真实接线不保证行为机制已得到生物学验证。运行时的行为名来自事后分类。完整图尚未稳定复现局部回路的追踪和学习表现。

## 运行与验证

已构建的三个页面都在 [docs](docs/) 中，可直接下载使用。建议使用启用 WebGL 2 的现代浏览器。所有仿真在浏览器本地执行，无需账户或服务端 GPU。

使用 Node.js 24 和 Python 3.11 从仓库根目录执行以下命令。

```bash
npm ci --ignore-scripts
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
npm run build
npm test
npm start
```

浏览器访问 http://127.0.0.1:8866/ 。GitHub Pages 发布 main 分支的 /docs 目录。修改前端后请重新构建并一起提交 docs 文件。

更多验证包括 [激素与断路](endocrine/README.md)、[运动](native_fly/MOTION.md)、[追踪](native_fly/PURSUIT.md)、[学习](learning/README.md) 和 [墙体实验数据](results/walls/)。

### 可选的完整图

下面的命令会下载超过 1 GB 的公开数据，校验 SHA-256，在本地构建完整图并运行神经与身体对照。需 g++，已在 Linux x86-64 测试。建议顺序运行。

```bash
export OPENBLAS_NUM_THREADS=1
python3 tools/data.py
python3 native_fly/build.py
python3 doomfly/doom/build_gcc_local.py
python3 native_fly/verify.py
```

如需重新提取全部局部图、视野和骨架数据，先完成上面的完整图构建，然后运行以下命令。已有的局部表可直接用于前端，无需重复提取。

```bash
python3 tools/data.py --all
python3 native_fly/pursuit_map.py
python3 native_fly/cord.py
python3 ecology/map.py
python3 endocrine/connect.py
python3 learning/extract.py
node observe/brain-data.mjs
node observe/lod.mjs
npm run build
```

## 来源与许可

请阅读 [数据与第三方许可](NOTICE.md)。特别注意 FlyWire 数据的非商业限制和 DoOR 响应数据的相同方式共享要求。各项许可随对应材料保留。
