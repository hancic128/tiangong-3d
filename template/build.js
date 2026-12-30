/**
 * 【器物模板】三维场景构建。
 *
 * build(scene, sim) 返回 world，界面外壳需要：
 *   .root               —— 已加入 scene 的根组
 *   .hotspots[]         —— Mesh 数组，userData.hotspot = PARTS[].id
 *   .update(dt, derived)—— 每帧更新（转子角度、水位、粒子…）
 *   .setClipping(on,z)  —— 剖切（可空实现）
 *   .burstHusks(i)      —— 撞击特效（可省略，main.js 会做存在性判断）
 *   .setRoofVisible(v)  —— 顶棚显隐（可省略）
 *
 * 几何必须和 sim 的数值自洽：画面里看到的每一个位置，都要能从参数推出来。
 */
import * as THREE from 'three';
import { CONST } from './data.js';

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  return {
    root,
    hotspots: [],
    update(dt, derived) {},
    setClipping(on, zPos) {},
  };
}
