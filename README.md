<div align="center">

# 天工开物 · 3D 工坊

**把 1637 年的《天工开物》，做成能剖切、能调参、能对答案的 3D 交互教具。**

[![演示](docs/demo.gif)](https://github.com/hancic128/tiangong-3d)

[![license](https://img.shields.io/badge/license-MIT-c9523c.svg)](LICENSE)
[![CI](https://github.com/hancic128/tiangong-3d/actions/workflows/ci.yml/badge.svg)](https://github.com/hancic128/tiangong-3d/actions/workflows/ci.yml)
[![three](https://img.shields.io/badge/three.js-r188-000000.svg)](https://threejs.org/)
[![no build](https://img.shields.io/badge/build-none%20required-7fa87f.svg)](package.json)
[![stars](https://img.shields.io/github/stars/hancic128/tiangong-3d?style=social)](https://github.com/hancic128/tiangong-3d)
[![PRs](https://img.shields.io/badge/PRs-welcome-7fa87f.svg)](CONTRIBUTING.md)

[在线试玩](https://tg.hancic.site/) · [目录页](https://tg.hancic.site/) · [Issue 反馈](https://github.com/hancic128/tiangong-3d/issues/new) · [中文文档](#中文文档)

</div>

---

## 目录

- [这是什么](#这是什么)
- [快速开始](#快速开始)
- [已上线的 44 件器物](#已上线的-44-件器物)
- [怎么玩](#怎么玩)
- [这个项目的三条设计红线](#这个项目的三条设计红线)
- [一个例子：水碓是怎么算出来的](#一个例子水碓是怎么算出来的)
- [项目结构](#项目结构)
- [新增一件器物](#新增一件器物)
- [测试](#测试)
- [部署](#部署)
- [授权与署名](#授权与署名)
- [已知局限（诚实清单）](#已知局限诚实清单)
- [路线图](#路线图)
- [参与贡献](#参与贡献)
- [引用](#引用)

---

## 这是什么

明崇祯十年（1637），宋应星写下《天工开物》。三百多年后，它的插图我们能看，
文字我们能读，但**当时的机器长什么样、怎么转、为什么这么设计，已经没法直接看见了**。

这个项目把《天工开物》里的工艺一件件复原成**浏览器里的实时 3D 机构模型**：

- 能**剖切**——沿纵剖面把机器切开，看齿轮怎么咬合、水怎么走；
- 能**调参**——流量、温度、含水率、配比……滑杆一动，机器立刻变；
- 能**对答案**——每个数字都标了出处，分五级证据等级（A 一手文献 / B 实物 / C 今人研究 / D 地方志 / E 本项目复原）。

**44 件器物，覆盖《天工开物》十八卷里的水利、粮食、纺织、陶埏、五金、杀青、作咸、舟车、燔石、曲糵、膏液、佳兵、珠玉，以及两卷「临梓删去」的缺卷。**

不装任何东西、不跑构建、不用后端：克隆下来 `npm run serve`，浏览器打开就行。

---

## 快速开始

```bash
git clone https://github.com/hancic128/tiangong-3d.git
cd tiangong-3d

npm install     # 只装 three 与 playwright-core（后者仅测试用）
npm run serve   # → http://127.0.0.1:8123
```

> 没有构建步骤。`three` 已经 vendor 到 `vendor/`，**离线也能跑**。
> （直接用 `file://` 打开会因为 ES Module 的 CORS 限制失败，请用上面的静态服务器。）

需要 Node 18+。任何静态服务器都可以，例如：

```bash
python3 -m http.server 8123      # 或 npx serve . / php -S 127.0.0.1:8123
```

### 目录

- `index.html` —— 目录页（分类筛选 + 预览卡片）
- `viewer.html?a=<id>` —— 3D 器物页（`id` 见下表）

---

## 已上线的 44 件器物

| # | 器物 | 卷 | 教具里最值得看的一件事 |
|---|---|---|---|
| 01 | [水碓](https://tg.hancic.site/viewer.html?a=shuidui) | 粹精第四 · 攻稻 | 拨板作凸轮，四组各落后 22.5°，16 个接合窗口铺满整圈 |
| 02 | [筒车](https://tg.hancic.site/viewer.html?a=tongche) | 乃粒第一 · 水利 | 「装填时间」：轮转太快反而装不满 |
| 03 | [水排](https://tg.hancic.site/viewer.html?a=shuipai) | 五金第十四 · 铁 | 水轮 → 凸轮 → 木扇风箱 → 炉温，风量决定炉温 |
| 04 | [龙骨水车](https://tg.hancic.site/viewer.html?a=longgushuiche) | 乃粒第一 · 水利 | 链式提水，充水系数与打滑的非单调 |
| 05 | [造竹纸](https://tg.hancic.site/viewer.html?a=zaozhu) | 杀青第十三 | 漂塘 → 煮楻 → 抄纸 → 压榨 → 焙干，成浆率随时长非单调 |
| 06 | [花机](https://tg.hancic.site/viewer.html?a=huaji) | 乃服第二 | 花本 = 0/1 矩阵程序，换花本即换图案 |
| 07 | [风车（扬谷）](https://tg.hancic.site/viewer.html?a=fengche) | 粹精第四 · 攻稻 | 有效分离率是驼峰：风小分不净、风大损谷 |
| 08 | [窑（陶埏）](https://tg.hancic.site/viewer.html?a=yao) | 陶埏第七 | 温度窗口非单调，燃料 × 风量 |
| 09 | [井盐](https://tg.hancic.site/viewer.html?a=jingyan) | 作咸第五 | 深井双重代价：进尺递减 + 提卤功率上升 |
| 10 | [舟车（漕舫）](https://tg.hancic.site/viewer.html?a=zhouche) | 舟车第九 | 浮力、吃水、超载；阻力 ∝ v²、功率 ∝ v³ |
| 11 | [造白糖](https://tg.hancic.site/viewer.html?a=zaotang) | 甘嗜第六 | 火候窗口：过则焦、不及则稀；黄泥水是独立分岔 |
| 12 | [《观象》缺卷](https://tg.hancic.site/viewer.html?a=guanxiang) | 序言 · 临梓删去 | 岁差 50.29″/年、二十八宿；原刊本无图，现代重建 C/E 级 |
| 13 | [《乐律》缺卷](https://tg.hancic.site/viewer.html?a=yuelv) | 序言 · 临梓删去 | 十二律管、三分损益、音分偏差 23.46，可选 Web Audio 发声 |
| 14 | [墨](https://tg.hancic.site/viewer.html?a=mo) | 丹青第十六 | 胶比 18% 最佳；杵数边际递减；晾架是瓶颈 |
| 15 | [曲糵](https://tg.hancic.site/viewer.html?a=qunie) | 曲糵第十七 | 温度窗口 30 °C 峰、40 °C 起烧曲 |
| 16 | [燔石（石灰窑）](https://tg.hancic.site/viewer.html?a=fanshi) | 燔石第十一 | CaCO₃ → CaO + CO₂ 质量守恒，燃料 × 风量 |
| 17 | [冶铸（铸钟）](https://tg.hancic.site/viewer.html?a=yezhu) | 冶铸第八 | 铜锡配比、炉温窗口、范含水 / 浇速 / 冷却非单调 |
| 18 | [治丝](https://tg.hancic.site/viewer.html?a=zhisi) | 乃服第二 · 治丝 | 投茧数 → 旦数 / 日产量；转速-断头率 U 形 |
| 19 | [锤锻](https://tg.hancic.site/viewer.html?a=chuiduan) | 锤锻第十 | ½mv² 蓄能；锤次边际递减；淬火 / 退火硬韧取舍 |
| 20 | [海盐](https://tg.hancic.site/viewer.html?a=haiyan) | 作咸第五 | 卤水浓度 → 耗柴；日晒省柴但受天气限制 |
| 21 | [膏液（榨油）](https://tg.hancic.site/viewer.html?a=gaoye) | 膏液第十二 | 楔子力学：小力换大压、功守恒；压力收益递减 |
| 22 | [彰施（染色）](https://tg.hancic.site/viewer.html?a=zhangshi) | 彰施第三 | 蓝草沤靛 → 浸染 → 媒染 → 氧化；浸染次数收益递减 |
| 23 | [珠玉](https://tg.hancic.site/viewer.html?a=zhuyu) | 珠玉第十八 | 年数-珠径/珠层/光泽递减、风险不递减；薄膜干涉 |
| 24 | [佳兵（弓弩）](https://tg.hancic.site/viewer.html?a=jiabing) | 佳兵第十五 | ½kx² 蓄能；箭重-阻力最优；火药配比支线 |
| 25 | [砖瓦](https://tg.hancic.site/viewer.html?a=zhuanwa) | 陶埏第七 | 含水率 / 窑温双窗口；瓦薄更怕温度不匀 |
| 26 | [砻（脱壳）](https://tg.hancic.site/viewer.html?a=long) | 粹精第四 · 攻稻 | 只脱壳不去膜；木砻 / 土砻权衡 |
| 27 | [车](https://tg.hancic.site/viewer.html?a=che) | 舟车第九 · 车 | 滚阻 / 轴摩擦 / 坡阻；大轮省力但重心高 |
| 28 | [炼铁（生熟铁炉）](https://tg.hancic.site/viewer.html?a=liantie) | 五金第十四 · 铁 | 炉温 = 燃料 × 风量；矿炭比平台；炒炼时间窗口 |
| 29 | [饴饧（麦芽糖）](https://tg.hancic.site/viewer.html?a=yixi) | 甘嗜第六 · 饴饧 | 酶量递减；糖化温 / 时双窗口 |
| 30 | [蚕桑](https://tg.hancic.site/viewer.html?a=cansang) | 乃服第二 · 蚕种 | 温度窗口；桑叶饱和；老熟 / 过老不可逆 |
| 31 | [火药](https://tg.hancic.site/viewer.html?a=huoyao) | 佳兵第十五 · 火药料 | 硝石提纯递减；配比木桶效应；细度 / 受潮影响燃速 |
| 32 | [朱（朱砂）](https://tg.hancic.site/viewer.html?a=zhu) | 丹青第十六 · 朱 | Stokes 水飞分级；研磨-纯度非单调；银朱支线 |
| 33 | [池盐](https://tg.hancic.site/viewer.html?a=chiyan) | 作咸第五 · 池盐 | 天然盐湖卤水 → 畦陇日晒；面积 / 日照 / 风决定蒸发 |
| 34 | [桔槔](https://tg.hancic.site/viewer.html?a=jiegao) | 乃粒第一 · 水利 | 杠杆 + 配重：省力不省功，日灌田 3.9 亩 |
| 35 | [造皮纸](https://tg.hancic.site/viewer.html?a=zaozhipi) | 杀青第十三 · 造皮纸 | 纤维长 → 拉力；打浆窗口；与竹纸对照 |
| 36 | [针](https://tg.hancic.site/viewer.html?a=zhen) | 锤锻第十 · 针 | 拉丝递减与断线风险；针鼻合格率；淬火硬韧取舍 |
| 37 | [海舟](https://tg.hancic.site/viewer.html?a=haizhou) | 舟车第九 · 海舟 | 隔舱 / 压舱稳性；帆-风-速度三次方 |
| 38 | [铸钱](https://tg.hancic.site/viewer.html?a=zhuqian) | 冶铸第八 · 钱 | 五个「不是越多越好」；母钱-铜液-砂箱互相咬住 |
| 39 | [煤炭](https://tg.hancic.site/viewer.html?a=meitan) | 燔石第十一 · 煤炭 | 四环相乘；临界井深；通风窗口 |
| 40 | [银](https://tg.hancic.site/viewer.html?a=yin) | 五金第十四 · 银 | 灰吹法；成色与产量对吹炼时间非单调 |
| 41 | [矾](https://tg.hancic.site/viewer.html?a=fan) | 燔石第十一 · 矾石 | 白矾也是「燔石而成」：煅烧 → 浸解 → 煎炼 → 结晶分品 |
| 42 | [红花](https://tg.hancic.site/viewer.html?a=honghua) | 彰施第三 · 红花 | 「黄汁净尽，而真红乃现也」：淘洗与绞挤都有最优点 |
| 43 | [石碾](https://tg.hancic.site/viewer.html?a=shinian) | 粹精第四 · 攻稻 | 「必极燥之谷，稍润则碎断」：含水率双侧驼峰 |
| 44 | [铜](https://tg.hancic.site/viewer.html?a=tong) | 五金第十四 · 铜 | 高低二孔分质；倭铅每见烈火必耗四分之一 |

> 每一件都有：**原文引证** · **可调参数** · **实时读数** · **思考题**（可当场验证）· **史料对照** · **部件热点**。
> 44 件已全部上线（原计划里最后 4 件——矾、红花、石碾、铜——已补齐）。想提名下一件？看 [ROADMAP.md](ROADMAP.md)。

---

## 怎么玩

| 操作 | 说明 |
|---|---|
| 拖拽 / 滚轮 / 右键平移 | 轨道相机 |
| `1`–`5`（或顶栏按钮） | 视角预设：全景 / 机构细部 / 剖视……每件器物不同 |
| `空格` | 播放 / 暂停 |
| `C` | 剖切开关 |
| `L` | 标记显隐 |
| 点击金色标记 | 打开该部件的原文、依据与模型说明 |
| 底部「剖切」+ 滑块 | 沿纵剖面切开（只剖机器，水与岸不剖） |
| 底部倍速 | 0.1× / 0.25× / 0.5× / 1× |
| 右侧「思考」页 | 先预测，再点开答案对照——题目都能在教具里当场验证 |

每件器物的**传送链**会把物料一步步点亮，瓶颈环节用朱砂色标出来：这一格的瓶颈，可能是下一件器物的入口。

---

## 这个项目的三条设计红线

### 一、凡数字必标来源

每一个尺寸、转速、产量都要能说清出自哪里，分五级：

| 级 | 含义 | 例子 |
|---|---|---|
| **A** | 一手文献 | 宋本原载的「昼夜不息，百亩无忧」 |
| **B** | 实物 / 同期 | 实地测绘的柱础尺寸 |
| **C** | 今人研究 | 《中国科学技术史·机械卷》的复原 |
| **D** | 统计 / 地方志 | 《龙胜县志》的「日夜加工稻谷 40–80 斤」 |
| **E** | 本项目复原 | 本项目推算的轮径、轴高、转速 |

界面上标 E 的复原值会写明「复原值」。**这是这个项目最重要的纪律**：复原值不是史料。

### 二、3D 只做 3D 才能做的事

阅读、释义、答题全部走 2D DOM；3D 只负责三件事：

1. **剖切**——只有三维才能看见内部的咬合与流路；
2. **参数因果**——拖一根滑杆，机构当场改变形状与速度；
3. **物料链**——粉变成浆、浆变成纸，看得见中间在哪一环卡住。

### 三、不用 AI 生成文物图像

插图只用公有领域的原刊本木刻（明崇祯十年涂绍煃刊本），数字化自
[书格 shuge.org](https://www.shuge.org/ebook/tian-gong-kai-wu/)，授权 **CC BY 4.0**，已在每个页面署名。
**不生成、不修图、不美化**——一旦被质疑造假，口碑归零。

---

## 一个例子：水碓是怎么算出来的

这是全系列的第一件，也是「数字自洽」最好的示范。

| 量 | 值 | 来源 |
|---|---|---|
| 轮轴中心高 | 1.55 m | E 复原 |
| 拨板尖端回转半径 | 0.58 m | C（《中国科学技术史·机械卷》） |
| 拨板转至最低点时的高度 | 1.55 − 0.58 = **0.97 m** | 推得 |
| 碓杆尾端台面静止高度 | 0.97 + 0.225 = **1.195 m** | 推得 |
| 尾端受力臂 / 头端受力臂 | 0.80 m / 2.20 m | C（复原值） |
| 石杵抬升高度 | 0.225 × 2.2/0.8 = **0.6188 m** | 推得 |
| 自由落体时间 | √(2h/g) = **0.355 s** | 推得 |
| 单次冲击能 | 45 kg × 9.81 × 0.6188 = **273 J** | E |

**关键约束**：石杵在最低点时杵底恰好落在臼口；拨板转到最低点时恰好把尾端台面压到 0.225 m。
画面里看到的每一个位置，都由这张表推出来，不是摆出来的。

《中国科学技术史·机械卷》记：「四组拨板在装置时，要使每组之前一组落后 22.5 度。」
本教具据此推出：**4 组 × 每组 4 块 = 16 块拨板，沿圆周每 22.5° 一块**，单块接合角取 22.5°，
16 个接合窗口恰好铺满整圈——这正是这台机器能连续运转的前提。

而功率配平给出全系列最重要的一条工程结论：

> **水少就少设臼。** 减少碓数 → 拨板总数减少 → 平均负载转矩下降 → 同样大小的水也能带动。
> 这正是《天工开物》「值流水少而地窄者，或两三臼；流水洪而地室宽者，即并列十臼无忧也」的机械含义。

---

## 项目结构

```
tiangong-3d/
├── index.html                 目录页（分类 + 预览）
├── viewer.html                3D 器物页
├── catalog.css / styles.css   目录页 / 器物页样式
├── vendor/                    three.js r188（离线可跑）
├── src/
│   ├── main.js                入口：渲染器、场景、相机、交互、主循环
│   ├── ui.js                  共享外壳（参数 / 读数 / 原文 / 插图 / 史料 / 思考题）
│   ├── widgets.js             自定义控件（下拉 / 开关 / 滑块填充）
│   ├── catalog.js             目录数据（分类 / 预览 / 规划项）
│   ├── catalog-page.js        目录页渲染
│   ├── engine/
│   │   ├── evidence.js        共享证据等级字典（A–E）
│   │   └── three-kit.js       共享贴图与几何辅助
│   └── artifacts/
│       ├── index.js           ★ 注册表：加一件 = 登记一行
│       ├── shuidui/           ← 第一件：水碓
│       │   ├── index.js       器物契约
│       │   ├── data.js        原文、部件、参数、题目、史料
│       │   ├── sim.js         仿真（纯逻辑，Node 可跑）
│       │   └── build.js       three.js 场景
│       └── <下一件>/ ...      ← template/ 复制改名即可
├── assets/                    标志、图标、预览图、涂本插图
├── docs/                      学案、录屏脚本、贡献指南
├── template/                  新增器物的骨架与契约
├── test/                      仿真自检 + 渲染冒烟测试
├── tools/                     静态服务器、预览图生成、浏览器探测
├── ROADMAP.md                 系列路线图
└── LICENSE                    MIT（插图属书格 CC BY 4.0，另注）
```

**架构特点**：外壳、证据等级体系、测试流水线全部共用。
加一件器物 = 实现 4 个文件 + 1 份自检，界面与样式一行都不用动。

---

## 新增一件器物

```bash
cp -r template src/artifacts/<id>
```

改三处（`index.js` / `data.js` + `sim.js` / `build.js`），在 `src/artifacts/index.js` 和
`src/catalog.js` 各登记一行，`?a=<id>` 就能访问。

**完整契约、数据 schema、五条规矩、测试清单** → [docs/新增器物指南.md](docs/新增器物指南.md)

---

## 测试

```bash
npm test                   # 全部仿真自检（纯 Node，无浏览器）
node test/render.test.mjs  # 无头 Chromium 渲染冒烟测试 + 自动截图
```

- 每件器物一份自检：量纲、单调性、**非单调性**（驼峰 / 窗口）、守恒、边界工况、数据契约。
- 渲染测试：载入无报错、场景有内容、参数联动生效、剖切生效、热点可拾取、逐件器物页无运行时错误。
- 截图落在 `test/shots/`（不入库）。

> 渲染测试需要本机 Chromium。`tools/chrome.mjs` 会自动找 playwright 缓存里的浏览器、
> 系统装的 Chrome / Chromium / Edge；也可以用 `CHROME=/path/to/chrome` 指定。

---

## 部署

纯静态站点，`index.html` + `viewer.html` + `src/` + `vendor/` + `assets/` 一起丢到任意静态托管即可
（GitHub Pages、Netlify、Vercel、对象存储、Nginx……都行）。

```bash
# 例：同步到本机 Nginx 静态目录
npm run deploy:static /var/www/tiangong-3d
```

没有构建步骤，没有后端，没有数据库。

> 仓库里的 `scripts/deploy-static.sh` 默认同步到 `./dist`，你可以传任意目标目录或改脚本。

---

## 授权与署名

| 部分 | 授权 |
|---|---|
| **代码** | [MIT](LICENSE) |
| **《天工开物》文字** | 公有领域（明崇祯十年刊本） |
| **《天工开物》木刻插图** | 数字化自 [书格 shuge.org](https://www.shuge.org/ebook/tian-gong-kai-wu/)（藏本：法国国家图书馆），**CC BY 4.0** |
| **引用的现代研究** | 仅作引用，各器物页「史料」页列出完整出处 |

CC BY 4.0 要求署名，因此每个器物页的「插图」页都写了来源与授权，并注明了公有领域声明。

---

## 已知局限（诚实清单）

1. **复原值不是史料。** 轮径、轴高、杵重等均为 E 级复原，界面已逐项标注，但引用时不可当史料。
2. **单块拨板接合角 22.5°** 是由「四组各落后 22.5°」反推的合理设定，未经实物验证。
3. **流量与闸板开度按线性处理**，未建闸孔出流的完整水力学关系。
4. **剖切不封盖**，切口面是空心的（未做 capping），部分视角会看到筒状空心断面。
5. **未做动态水花与真实流体**，水花为粒子近似。
6. **桩、臼的木石材质为程序化生成**，不对应具体出土实物。
7. **教学模型不是考古复原。** 它追求的是「数字与画面自洽 + 出处可查」，不是「与某台真实古机器逐毫米一致」。

---

## 路线图

见 [ROADMAP.md](ROADMAP.md)。44 件已上线，原候选池已清空。

**明确不做的**：全 18 卷 130 项技能全部数字化（多人年工作量）；VR / MR 版本（硬件门槛）；
AI 生成文物插图（一旦被质疑造假，口碑归零）。

---

## 参与贡献

欢迎。完整指南见 [CONTRIBUTING.md](CONTRIBUTING.md)。

最省事的贡献方式：**挑一件你熟悉的器物，照 [docs/新增器物指南.md](docs/新增器物指南.md) 加进来**。
每件器物大概需要：

- 原文引证（逐字，注明卷次与版本）；
- 物理模型（纯逻辑，`sim.js` 可在 Node 里直接跑）；
- 自检断言（量纲 / 单调性 / 非单调性 / 守恒）；
- 思考题（答案必须能用模型当场验证）。

**史实错误比代码 bug 更要紧**——如果你发现某件器物的原文、比例或结论有问题，
请开 [Issue](https://github.com/hancic128/tiangong-3d/issues/new)，哪怕只有一句「这里不对」。

---

## 引用

如果你在论文、课件或文章里用到这个项目，请这样写：

```bibtex
@misc{tiangong3d,
  title  = {天工开物 · 3D 工坊：宋应星工艺的浏览器内 3D 交互教具},
  author = {{hancic128}},
  year   = {2026},
  url    = {https://github.com/hancic128/tiangong-3d},
  note   = {MIT License；插图源自书格（CC BY 4.0）}
}
```

---

## 中文文档

- [新增器物指南](docs/新增器物指南.md)
- [路线图](ROADMAP.md)
- [学案与录屏脚本](docs/)（每件器物一份学案、一份 90 秒录屏脚本）
- [推广文与发布清单](docs/推广/)

<p align="center">
  <sub>本项目与宋应星、涂绍煃无关；是对《天工开物》的一次技术性致敬。文字属公有领域，插图依 CC BY 4.0 使用并已署名。</sub>
</p>
