# 天工开物 · 3D 交互教具系列

> 把《天工开物》里的工艺，做成能剖切、能调参、能对答案的交互教具。
> 每件器物 = 一个模块；外壳、证据等级体系、测试流水线共用。
> **线上：<https://tg.hancic.site/>** ｜ 目录页（分类 + 预览）｜ 已上线 **24 件**：水碓、筒车、水排、龙骨水车、造竹纸、花机、风车（扬谷）、窑（陶埏）、井盐、舟车（漕舫）、造白糖、《观象》缺卷、《乐律》缺卷、墨、曲糵、燔石、冶铸、治丝、锤锻、海盐、膏液（榨油）、彰施（染色）、珠玉、佳兵（弓弩）

**页面结构**：`index.html` = 目录页（分类筛选 + 预览卡片）→ 点卡片进入 `viewer.html?a=<id>`（3D 器物页）。
新增器物时在 `src/catalog.js` 加一条目录项，在 `src/artifacts/index.js` 登记模块。
反馈入口：目录页页头/页脚 + 器物页顶栏（GitHub Issue 预填 / 邮件）。

[![线上截图](docs/live.png)](https://tg.hancic.site/)

源码：<https://github.com/hancic128/tiangong-3d>

系列结构：

```
src/
├── main.js                  入口：从注册表取器物
├── ui.js                    共享外壳（参数 / 读数 / 原文 / 插图 / 史料 / 思考题）
├── engine/evidence.js       共享证据等级字典（A–E）
└── artifacts/
    ├── index.js             ★ 注册表：加一件 = 登记一行
    ├── shuidui/             ← 第一件：水碓
    │   ├── index.js         器物契约
    │   ├── data.js          原文、部件、参数、题目、史料
    │   ├── sim.js           仿真（纯逻辑，Node 可跑）
    │   └── build.js         three.js 场景
    └── <下一件>/ ...        ← template/ 复制改名即可
```

新增一件器物：`cp -r template src/artifacts/<id>`，填 `data.js` + 改 `sim.js` / `build.js`，
在 `src/artifacts/index.js` 登记一行，然后 `?a=<id>` 即可访问。详见 [template/README.md](template/README.md) 与 [ROADMAP.md](ROADMAP.md)。

---

## 一、这是什么

一个浏览器里的实时 3D 教具，把明崇祯十年《天工开物》所载的**水碓**复原成可操作、可剖切、可调参的机构模型，
并把宋应星的原文、现代研究文献、实物测绘数据与地方志实绩逐项挂到模型上。

三条设计红线：

1. **凡数字必标来源。** 每一个尺寸、转速、产量都要能说清出自哪里，分五级（A 一手文献 / B 实物同期 / C 今人研究 / D 地方志 / E 本项目复原）。
   非史料原载的量，界面上标注「复原值」。
2. **3D 只做 3D 才能做的事。** 阅读、释义、答题全部走 2D DOM；3D 只负责**剖切**、**参数因果**、**物料链**三件事。
3. **不用 AI 生成文物图像。** 插图用书格（shuge.org）数字化涂本，CC BY 4.0，已署名。

---

## 二、跑起来

```bash
npm install          # 只装 three 与 playwright-core（测试用）
npm run serve        # http://127.0.0.1:8123
```

无需构建步骤。`three` 已 vendor 到 `vendor/`，离线可跑。
（若直接用 `file://` 打开会因 ES Module 的 CORS 限制失败，请用上面的静态服务器。）

### 测试

```bash
npm test                  # 仿真自检（纯 Node，8 组断言）
node test/render.test.mjs # 无头 Chromium 渲染冒烟测试 + 自动截图
```

`test/shots/` 下会生成 overview / wheel / cam / pestle / section 五张截图。

---

## 三、机构模型

### 3.1 几何反推（全部自洽）

| 量 | 值 | 来源 |
|---|---|---|
| 轮轴中心高 | 1.55 m | E 复原 |
| 拨板尖端回转半径 | 0.58 m | C（《中国科学技术史·机械卷》） |
| 拨板转至最低点时的高度 | 1.55 − 0.58 = **0.97 m** | 推得 |
| 碓杆尾端台面静止高度 | 0.97 + 0.225 = **1.195 m** | 推得 |
| 尾端受力臂 / 头端受力臂 | 0.80 m / 2.20 m | C（复原值） |
| 拨板压下行程 | 0.225 m | C/E |
| 石杵抬升高度 | 0.225 × 2.2/0.8 = **0.6188 m** | 推得 |
| 自由落体时间 | √(2h/g) = **0.355 s** | 推得 |
| 单次冲击能 | 45 kg × 9.81 × 0.6188 = **273 J** | E |
| 石臼口高度 | 1.195 − 0.745 = **0.45 m** | 推得 |

**关键约束**：石杵在最低点时杵底恰好落在臼口；拨板转到最低点时恰好把尾端台面压到 0.225 m。
画面里看到的每一个位置，都由这张表推出来，不是摆出来的。

### 3.2 拨板作凸轮：相位是这台机器的定时器

《中国科学技术史·机械卷》第五节记：

> 水碓长轴上的拨板是起凸轮作用的机件……现在见到的传统水碓，拨板多为四组，带动四副碓，每组也是四个拨板。
> 各组拨板在圆轴上的安置有一定的方位要求。如四组拨板在装置时，要使每组之前一组落后 22.5 度，
> 这样在圆周上彼此错开，力量可得到较均匀的分布。

推论并已在本教具中实现：

- 4 组 × 每组 4 块 = **16 块拨板**，沿圆周每 **22.5°** 一块，全周均布；
- 单块拨板接合角取 22.5°，使 16 个接合窗口恰好铺满整圈，负荷最均匀；
- 每转舂击 **16 次**（4 副碓 × 每副 4 次）。

「四组各落后 22.5°」不是装饰，是这台机器能连续运转的前提。

### 3.3 功率配平：宋应星那句「设臼多寡不一」的机械含义

| 参量 | 含义 |
|---|---|
| `τ_max = ρQvR` | 射流动量流率给出的**最大**转矩。低于拨板压杵所需，轮子推不动。 |
| `τ_peak = m·g·(L头/L尾)·r_cam` | 拨板压住一杵所需的峰值负载转矩。 |
| `τ_avg = n_cams·W/(2π)` | 平均负载转矩，`W = mgh` 为抬起一杵的功。 |
| `duty = n_cams·22.5°/360°` | 接合占空比。 |
| `τ_water = min(P/max(ω,ε), τ_max)` | 水轮转矩：低速受动量上限约束，高速受功率上限约束。 |

由此得到本教具最重要的教学结论：

> **水少就少设臼。** 减少碓数 → 拨板总数减少 → 平均负载转矩下降 → 同样大小的水也能带动。
> 这正是《天工开物》「值流水少而地窄者，或两三臼；流水洪而地室宽者，即并列十臼无忧也」的工程含义。

### 3.4 产量的矛盾——留给学生的题

- 本模型的理论日产可达**数十吨**量级（能量上完全够）。
- 《龙胜县志》记「水碓日夜加工稻谷约 40～80 斤」（20～40 kg）。
- 差 100 倍以上。

差距不在能量，在**「砻—扇—筛—回砻」的人工链条**与实际水量。
教具用「每次舂击脱壳量」滑杆把这条链显式化，让学生自己把它调回地方志的数字。

---

## 四、目录

```
tiangong-3d/
├── index.html                 目录页（分类 + 预览）
├── viewer.html                3D 器物页（原 index.html）
├── catalog.css                目录页样式
├── styles.css                 器物页样式
├── vendor/                    three.js r188（three.module.js / three.core.js / OrbitControls.js）
├── src/
│   ├── catalog.js             目录数据（分类 / 预览 / 规划项）
│   ├── catalog-page.js        目录页渲染
│   ├── data.js                ★ 数据层：原文、部件、证据等级、参数、思考题、史料
│   ├── sim.js                 仿真引擎（纯逻辑，可 Node 直跑）
│   ├── build.js               三维场景构建
│   ├── ui.js                  界面层
│   └── main.js                入口
├── assets/
│   ├── logo.svg / logo-lockup.svg  ★ 标志
│   ├── favicon.ico / favicon-*.png 站点图标
│   ├── previews/shuidui.jpg   目录预览图
│   └── shuidui-tiangong.png   涂本水碓图（书格 CC BY 4.0）
├── docs/
│   ├── hero.png               主视觉
│   ├── 水碓-学案.md             课堂学案（含预测题与答案）
│   └── 水碓-录屏脚本.md         90 秒短视频脚本
├── template/                  新增器物的骨架与契约
├── scripts/deploy-static.sh   同步到 hancic-nginx 静态目录
├── test/
│   ├── sim.test.mjs           仿真自检
│   ├── render.test.mjs        无头渲染冒烟测试
│   └── shots/                 自动截图（不入库）
├── tools/serve.mjs            静态服务器
├── ROADMAP.md                 系列路线图
└── LICENSE                    MIT（插图属书格 CC BY 4.0，另注）
```

### 数据 schema（下一件直接照抄）

`src/data.js` 导出：

- `EVIDENCE` —— 五级证据等级字典（`key / label / short / color`）
- `META` —— 书目信息、插图与署名、免责说明
- `PASSAGE[]` —— 原文分句：`{id, sec, text, note, ev}`
- `PARTS[]` —— 部件：`{id, name, alias, group, ev, basis, role, tech, highlight}`
- `CONST` —— 机构与物理常量，每项带 `ev`
- `PARAM_DEFS[]` —— 可调参数：`{id, name, unit, min, max, step, def, hint, discrete?, derived?}`
- `QUESTIONS[]` —— 预测题：`{id, q, a, why}`
- `HISTORICAL[]` / `SOURCES[]` —— 史料对照与引用文献

**新增一件器物时**：`cp -r template src/artifacts/<id>`，改 `data.js` / `sim.js` / `build.js`，
并在 `src/artifacts/index.js` 登记一行。界面外壳与证据等级体系完全复用。

---

## 五、交互

访问 `/?` 进目录页，访问 `/viewer.html?a=shuidui` 进 3D 器物页；旧链接 `/?a=shuidui` 会自动跳转。

| 操作 | 说明 |
|---|---|
| 拖拽 / 滚轮 / 右键平移 | 轨道相机 |
| `1`–`5` | 视角预设：全景 / 水轮 / 拨板 / 碓与臼 / 剖视 |
| `空格` | 播放 / 暂停 |
| `C` | 剖切开关 |
| `L` | 标记显隐 |
| 点击金色标记 | 打开该部件的原文、依据与模型说明 |
| 底部「剖切」+ 滑块 | 沿机器纵剖面切开（只剖机器，水与岸不剖） |
| 顶部「屋顶」 | 显隐碓棚顶，便于观察机构 |

---

## 六、迁移说明（WebGPU）

本项目**刻意保留 `WebGLRenderer`**，未迁移到 `WebGPURenderer`：

- three r186 起官方文档默认 WebGPU + TSL（Three Shading Language）；
- r186 起 3D Gaussian Splatting 为 WebGPU-only 特性；
- **自定义 GLSL `ShaderMaterial` 在 `WebGPURenderer` 上不渲染**——迁移意味着整段着色器改写为 TSL，不是换个 flag。

本教具的水面用了自写 GLSL（顶点波纹 + 片元噪声流纹），因此走 WebGL2 路径以保证开箱即用。
若要迁移，参考 [three.js r180–r183 迁移清单](https://github.com/zebbern/claude-code-guide/blob/master/skills/three-best-practices/rules/migration-checklist.md)，
重点是：`ShaderMaterial` → `nodeMaterial`，uniform → `uniform()` 节点。

---

## 七、部署

线上静态站挂在 `hancic-nginx` 镜像的 `static/tg/` 下（与 `swim.hancic.site` 同一套机制）：

```bash
npm run deploy:static     # 把 index.html/styles.css/src/vendor/assets 同步到 ../hancic-nginx/static/tg
cd ../hancic-nginx && git add -A && git commit -m 'feat(tg): ...' && git tag vX.Y.Z && git push origin main vX.Y.Z
```

- nginx 侧：`templates/site.conf.template` 有 `tg.hancic.site` 的 server 块（纯静态，无 ORIGIN 变量）
- 打 tag → hancic-nginx CI 构建镜像 → app-deploy 部署到 bj / usa
- DNS：`tg.hancic.site` A 记录指向 `49.232.168.161`
- 本地核对：`curl -s https://tg.hancic.site/ | head`

## 八、授权与署名

- **插图**：《天工开物》水碓图，明崇祯十年涂绍煃刊本。数字化自
  [书格 shuge.org](https://www.shuge.org/ebook/tian-gong-kai-wu/)（藏本：法国国家图书馆），授权 **CC BY 4.0**。
  本项目已在界面「插图」页署名。
- **文字**：公有领域。
- **代码**：MIT。
- **引用文献**：见界面「史料」页或 `src/data.js` 的 `SOURCES`。

---

## 九、已知局限（诚实清单）

1. **复原值不是史料。** 轮径、轴高、杵重等均为 E 级复原，界面已逐项标注，但引用时不可当史料。
2. **单块拨板接合角 22.5°** 是由「四组各落后 22.5°」反推的合理设定，未经实物验证。
3. **流量与闸板开度按线性处理**，未建闸孔出流的完整水力学关系。
4. **剖切不封盖**，切口面是空心的（未做 capping），部分视角会看到筒状空心断面。
5. **未做动态水花与真实流体**，水花为粒子近似。
6. 桩、臼的木石材质为程序化生成，不对应具体出土实物。

---

## 十、下一件怎么开

1. `cp -r template src/artifacts/<id>`，按 `template/README.md` 的契约填 `data.js`；
2. 改 `sim.js`（物理公式 + 自检断言）与 `build.js`（几何）；
3. 在 `src/artifacts/index.js` 登记一行；
4. 界面与样式完全不用动（外壳读 `data` 的字段）。

建议的下一件：**筒车**（与《天工开物》原文互为注脚，共用水轮与闸板模型，成本最低）。
详见 [ROADMAP.md](ROADMAP.md)。
