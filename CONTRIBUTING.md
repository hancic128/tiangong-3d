# 贡献指南

感谢你愿意给这个项目加一件器物，或者指出某处史实错误。

这个项目最看重两件事：

1. **史实准确**——原文要逐字，引证要能查；
2. **数字与画面自洽**——模型里的每一个数都能推出来，每一个位置都能从常量推出来。

---

## 环境

```bash
git clone https://github.com/hancic128/tiangong-3d.git
cd tiangong-3d
npm install
npm run serve     # → http://127.0.0.1:8123
```

Node 18+。没有构建步骤。

---

## 贡献一：加一件器物

完整契约见 **[docs/新增器物指南.md](docs/新增器物指南.md)**。摘要：

```bash
cp -r template src/artifacts/<id>    # <id> 用拼音小写
```

你要写 4 个文件 + 1 份测试：

```
src/artifacts/<id>/index.js    器物契约：id / title / chapter / views / clip
src/artifacts/<id>/data.js     原文、部件、证据等级、参数、读数、题目、史料
src/artifacts/<id>/sim.js      仿真（纯逻辑，Node 可直接跑）
src/artifacts/<id>/build.js    three.js 场景
test/<id>.test.mjs             自检断言
```

然后登记两处：

- `src/artifacts/index.js` —— import 并加进 `ARTIFACTS` 数组
- `src/catalog.js` —— 加一条目录项，`status` 改成 `'ready'`，填 `preview: 'assets/previews/<id>.jpg'`

最后生成预览图：

```bash
node tools/make-preview.mjs <id>
```

### 五条规矩

1. **凡数字必标来源。** 证据等级 A–E；非史料原载的量一律标 E，界面上要写明「复原值」。
2. **3D 只做 3D 才能做的事**：剖切、参数因果、物料链。阅读类内容交给 2D。
3. **不用 AI 生成文物图像。** 插图只用公有领域原刊本 + 可署名来源，并署名。
4. **先写断言再写公式。** 自检至少验量纲、单调性、非单调性（驼峰 / 窗口）、守恒。
5. **画面必须和数值自洽。** 几何里每个位置都要能从 `CONST` 推出来，不是摆出来的。

### 提交前必跑

```bash
npm test                   # 全部仿真自检
node test/render.test.mjs  # 渲染冒烟测试（需要本机 Chromium）
```

---

## 贡献二：指出史实错误

**这是最有价值的贡献，比写代码更重要。**

如果你发现某件器物的原文引错、比例不对、结论有问题，请开
[Issue](https://github.com/hancic128/tiangong-3d/issues/new)，哪怕只写一句「这里不对」。
请尽量附上：

- 器物名与位置（哪条原文 / 哪个部件 / 哪道题）；
- 你认为错在哪；
- 你的依据（哪本书、哪一版、哪条方志、哪件实物）。

史实讨论一律走 Issue，不在 PR 里讨论——这样讨论记录能留下来，后人查得到。

---

## 贡献三：修 bug / 改界面

- 跑 `npm test` 确认没坏东西；
- 改 `styles.css` / `catalog.css` 时保持既有配色变量（`--gold` / `--vermilion` / `--paper`…），
  不要引入新的硬编码色值；
- 界面控件不用原生外观（下拉、开关、滑块都自己画，见 `src/widgets.js`），保持跨平台一致；
- 改完顺手在 Issue 里留一句「浏览器 + 版本 + 现象」，方便复现。

---

## 提交规范

- 一个 PR 做一件事；
- commit message 用中文，动词开头，例如 `feat(fan): 矾石 3D 教具`、`fix(ui): 倍速下拉在 Safari 下不展开`；
- PR 描述里写清楚：**改了什么、为什么、怎么验证的**。

---

## 代码约定

- ES Module，无构建步骤，浏览器直接跑；
- 注释与界面文案用中文；
- 仿真逻辑（`sim.js`）必须能在 Node 里跑，**不许 import three.js**；
- 场景（`build.js`）里的几何常量一律从 `data.js` 的 `CONST` 取，不要写死数字；
- 缩进 2 空格，分号结尾，单引号优先。

---

## 行为准则

参与即同意 [Code of Conduct](CODE_OF_CONDUCT.md)。
