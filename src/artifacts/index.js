/**
 * 器物注册表。
 * 新增一件器物：在 artifacts/<id>/ 下按契约实现，然后在此登记即可。
 */
import shuidui from './shuidui/index.js';
import tongche from './tongche/index.js';
import shuipai from './shuipai/index.js';
import longgushuiche from './longgushuiche/index.js';
import zaozhu from './zaozhu/index.js';
import huaji from './huaji/index.js';
import fengche from './fengche/index.js';
import yao from './yao/index.js';
import jingyan from './jingyan/index.js';
import zhouche from './zhouche/index.js';
import yuelv from './yuelv/index.js';
import mo from './mo/index.js';
import qunie from './qunie/index.js';
import fanshi from './fanshi/index.js';
import yezhu from './yezhu/index.js';
import zhisi from './zhisi/index.js';
import chuiduan from './chuiduan/index.js';
import haiyan from './haiyan/index.js';
import gaoye from './gaoye/index.js';
import zhangshi from './zhangshi/index.js';
import zhuyu from './zhuyu/index.js';
import jiabing from './jiabing/index.js';
import zhuanwa from './zhuanwa/index.js';
import long from './long/index.js';
import che from './che/index.js';
import liantie from './liantie/index.js';
import yixi from './yixi/index.js';
import cansang from './cansang/index.js';
import huoyao from './huoyao/index.js';
import zhu from './zhu/index.js';
import chiyan from './chiyan/index.js';
import jiegao from './jiegao/index.js';
import zaozhipi from './zaozhipi/index.js';
import zhen from './zhen/index.js';
import yin from './yin/index.js';
import meitan from './meitan/index.js';
import zhuqian from './zhuqian/index.js';
import haizhou from './haizhou/index.js';
import guanxiang from './guanxiang/index.js';
import zaotang from './zaotang/index.js';
import fan from './fan/index.js';
import honghua from './honghua/index.js';
import shinian from './shinian/index.js';
import tong from './tong/index.js';

export const ARTIFACTS = [shuidui, tongche, shuipai, longgushuiche, zaozhu, huaji, fengche, yao, jingyan, zhouche, zaotang, guanxiang, yuelv, mo, qunie, fanshi, yezhu, zhisi, chuiduan, haiyan, gaoye, zhangshi, zhuyu, jiabing, zhuanwa, long, che, liantie, yixi, cansang, huoyao, zhu, chiyan, jiegao, zaozhipi, zhen, haizhou, zhuqian, meitan, yin, fan, honghua, shinian, tong];
export const DEFAULT_ARTIFACT = 'shuidui';

export function findArtifact(id) {
  return ARTIFACTS.find((a) => a.id === id) || ARTIFACTS[0];
}
