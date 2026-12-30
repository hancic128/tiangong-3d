/**
 * 【器物模板】数据层。照 src/artifacts/shuidui/data.js 填。
 * 证据等级字典是公共的，从这里 re-export 即可。
 */
export { EVIDENCE } from '../../engine/evidence.js';

export const META = {
  title: '器物名',
  subtitle: '一句话副标题',
  book: '《天工开物》',
  chapter: '第几卷 · 篇名',
  author: '宋应星（明）',
  edition: '明崇祯十年（1637）涂绍煃刊本（涂本）',
  image: { src: 'assets/xxx.png', caption: '图名', credit: '来源与授权' },
  disclaimer: '凡非宋本原载的尺寸、转速、产量，一律标注为「复原值」。',
};

export const PASSAGE = [
  // { id: 'p1', sec: '小节名', text: '原文…', note: '白话释义 + 一句点评', ev: 'A' },
];

export const PARTS = [
  // {
  //   id: 'hotspot-id', name: '部件名', alias: '别名', group: '动力部',
  //   ev: 'B', basis: '依据（谁测的、哪本书）',
  //   role: '它在传力链里干什么',
  //   tech: '本教具怎么处理它',
  //   highlight: '一句话（学生能记住的那句）',
  // },
];

export const CONST = {};        // 机构与物理常量，每项最好注明证据等级
export const PARAM_DEFS = [];   // 可调参数 { id, name, unit, min, max, step, def, hint, discrete?, derived? }
export const QUESTIONS = [];    // 预测题 { id, q, a, why }
export const HISTORICAL = [];   // 史料对照 { label, value, source, ev }
export const SOURCES = [];      // 引用文献 { id, cite, note, url }
