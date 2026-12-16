# Cyber-Fruitfly · 数字果蝇观察室

[启动观察室](https://megagimen.github.io/Cyber-Fruitfly/) · [身体物理回放](https://megagimen.github.io/Cyber-Fruitfly/physics.html) · [激素干预](https://megagimen.github.io/Cyber-Fruitfly/hormones.html) · [条件化实验](https://megagimen.github.io/Cyber-Fruitfly/learning.html)

把水果放在墙后，能靠果蝇的感觉和运动回路找到它吗？观察室每 10 毫秒重新采样。果蝇没有预定路线，行为名称在身体更新后才生成。画面左边显示内在状态，右边显示神经信号。滚轮放大，左右键逐帧检查。在说明中可以导出当前帧的细胞 ID、信号和飞行肌运动神经元的放电时刻。

## 可以自己试的对照

| 实验 | 建议观察 |
|---|---|
| [矮墙后水果](https://megagimen.github.io/Cyber-Fruitfly/?scene=wall&seed=495) | 切换右侧“完整回路”为“移除空气”或“阻断飞行肌”。同一种子下能起跳多久，能不能越过墙？ |
| [移动暗点](https://megagimen.github.io/Cyber-Fruitfly/?scene=chase&seed=71) | 对比 AOTU019 和 AOTU025。目标距离中线远近不同时，哪条干预影响更大？ |
| [仅靠触觉](https://megagimen.github.io/Cyber-Fruitfly/?scene=touch&seed=495) | 关闭 MDN，观察第一次碰壁后的反应。 |
| [逆风循香](https://megagimen.github.io/Cyber-Fruitfly/?scene=plume&seed=42) | 风从右向左吹。切换至“定向”查看 EPG、hΔC 和 FC2，试试抑制 EPG。 |
| [双味学习](https://megagimen.github.io/Cyber-Fruitfly/?scene=memory&seed=495) | 等到实际进食并出现权重变化后，点“保留并对调”，再启动。只有突触系数延续，位置、能量和即时神经活动复位。 |
| [唇瓣与咽泵](https://megagimen.github.io/Cyber-Fruitfly/physics.html?trial=odor) | 把进度拉到约 2.3 秒，比较移除前腿屈曲辅助、阻断 MN11 后的唇瓣高度与累计摄入。 |

选择干预会回到同一个初态，常规重置会换随机种子。若手动拖动目标，输入历史也会变。“身体实验”按 0.5 ms 步进显示离线求解的 MuJoCo 关节记录。实时观察室不加载这些记录。

## 神经数据和模型边界

- [MaleCNS v1.0](https://male-cns.janelia.org/) 的局部数据涉及 11,173 个去重雄蝇神经元 ID。[FlyWire v783](https://flywire.ai/guidelines) 另有 78 个雌蝇 ID，补充摄食和生殖回路。两份标本按功能连接。这个总数包括共享输入的感觉细胞，不能当成独立放电模型数。
- 6,514 个 T4/T5 视觉细胞按 128 个输入组计算。脑图以 165,122 个神经元的骨架抽样为背景，其中 803 个映射位置有活动读数。双味场景接通蘑菇体后，雄蝇数据共涉及 14,519 个去重 ID。其他主场景不启用气味学习。
- 六腿采用 48 细胞节律网络、运动前中继和 381 个腿部运动神经元。10 个 DLM 运动神经元用电导方程，14 个 DVM 运动神经元用简化脉冲模型。动作由足部作用力、跳肌、翼肌激活、左右翼振幅和接触反馈共同决定。
- 生理增益、部分招募信号、激素时间尺度、腿间耦合、肌肉和空气动力学都含建模假设。MuJoCo 仍依赖姿态辅助。网页没有逐细胞模拟整个中枢，局部模型的表现也不能外推到完整连接图。

实验依据、参数来源和失败案例见 [essay.md](essay.md)。[运动与视觉数据](motor/) · [配对干预结果](results/motor/) · [完整图对照](native_fly/README.md)

## 本地运行

预构建页面随仓库提供。只需 Python 静态服务和支持 WebGL 2、Worker、DecompressionStream 的浏览器。无须 CUDA 或服务端图形卡。

```bash
python3 -m http.server 8866 --directory docs
```

打开 http://127.0.0.1:8866/ 。物理回放按需加载同站点的关节数据，直接双击本地文件可能受浏览器跨文件访问限制。

使用 `python3 native_fly/compare.py --recorded` 可直接核对仓库内 72 条物理试验结果和 12 份回放。复现实验和验证录制文件的方法见[身体物理说明](native_fly/PHYSICS.md)。

### 从源码构建

使用 Node.js 24 和 Python 3.11，在仓库根目录执行。

```bash
npm ci --ignore-scripts
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
npm run build
npm test
npm run bench
```

GitHub Pages 发布 main 分支的 docs 目录。页面构建直接使用仓库中的局部表。修改模型后，另用以下命令重跑浏览器模型实验、MuJoCo 转移实验和前腿网络对照。后两项独立运行，时间较长。

```bash
npm run research
python3 native_fly/compare.py
python3 tools/data.py --foreleg
python3 native_fly/foreleg.py
```

### 可选的原始数据

以下步骤针对完整图和重新提取局部表，会下载超过 1 GB 的原始材料并校验 SHA-256。独立脉冲实验使用 g++，已在 Linux x86-64 CPU 环境测试。

```bash
export OPENBLAS_NUM_THREADS=1
python3 tools/data.py
python3 native_fly/build.py
python3 doomfly/doom/build_gcc_local.py
python3 native_fly/verify.py
```

如需重建观察室的全部输入，先构建上面的图，再按顺序执行。

```bash
python3 tools/data.py --all
python3 native_fly/pursuit_map.py
python3 native_fly/cord.py
python3 ecology/map.py
python3 endocrine/connect.py
python3 endocrine/extract_feeding.py
python3 motor/extract.py
python3 motor/retina.py
python3 motor/compass.py
python3 learning/extract.py
node observe/brain-data.mjs
node observe/lod.mjs
python3 tools/audit.py
npm run build
```

## 来源与许可

请阅读 [数据与第三方许可](NOTICE.md)。FlyWire 数据及衍生部分保留非商业限制。DoOR 响应数据保留相同方式共享要求。
