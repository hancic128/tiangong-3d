# 新增一件器物

```bash
cp -r template src/artifacts/<id>     # <id> 用拼音小写，如 tongche
```

改三处：

1. `index.js` —— id / title / chapter，并把 `MySim` / `buildWorld` 指向你的实现
2. `data.js` —— 按 schema 填原文、部件、证据等级、参数、题目、史料
3. `sim.js` + `build.js` —— 物理与几何

然后在 `src/artifacts/index.js` 里登记：

```js
import tongche from './tongche/index.js';
export const ARTIFACTS = [shuidui, tongche];
```

访问：`/?a=tongche`（不加参数即默认件 `shuidui`）。

## 契约（当前版本）

`src/artifacts/<id>/index.js` 的 default export：

```js
{ id, title, chapter, data, Sim, build }
```

| 字段 | 说明 |
|---|---|
| `id` | 唯一标识，也是 `?a=` 的值 |
| `title` | 器物名（写进顶栏与 document.title） |
| `chapter` | 卷次篇名 |
| `data` | 数据对象，见 `template/data.js`：`META / EVIDENCE / PASSAGE / PARTS / CONST / PARAM_DEFS / QUESTIONS / HISTORICAL / SOURCES` |
| `Sim` | 仿真类，见 `template/sim.js` 顶部注释的最小接口 |
| `build` | `(scene, sim) => world`，见 `template/build.js` 顶部注释 |

## 规矩（别破）

1. **凡数字必标来源**，五项证据等级 A–E，标 E 的复原值界面上要写明。
2. **3D 只做 3D 才能做的**：剖切、参数因果、物料链；阅读类内容交给 2D。
3. **不用 AI 生成文物图像**；插图只用公有领域原刊本 + 可署名来源（如书格 CC BY 4.0）。
4. **先写断言再写公式**：`test/<id>.test.mjs` 至少验量纲、单调性、守恒或频率。
5. **画面必须和数值自洽**：几何里每个位置都要能从 `CONST` 推出来。

## 当前外壳的耦合点（做第二件时会收敛）

界面外壳眼下仍是水碓的形状，下列字段是「必须有」的最小集合：

- `sim.p` / `sim.set(k,v)` / `sim.step(dt)` / `sim.derive()` / `sim.drainImpacts()`
- `derive()` 至少返回：`Q, P, rpm, fImpact, Wlift, hHead, tauMax, tauPeak, duty, fallT, nCams, ratio, kgPerDay, status`
- `world` 至少提供：`root, hotspots[], update(dt,d), setClipping(on,z)`
- `world.burstHusks`、`world.setRoofVisible`、`world.rebuildPestles`、`world.rebuildCams` 可缺省（main.js 已做存在性判断）
- `sim.pestles[]` 里的 `{height, state}` 被 `build` 读取用于摆位

第二件落地时，把这些抽成 `engine/` 下的公共接口。
