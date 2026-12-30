/**
 * 证据等级字典（全系列共用）。
 *
 * A 一手文献 / B 实物或同期 / C 今人研究 / D 地方志统计 / E 本项目复原
 *
 * 纪律：凡数字必标来源；标 E 的复原值不得引作史料。
 */
export const EVIDENCE = {
  A: { key: 'A', label: '一手文献', short: '宋本原载', color: '#c8a45c' },
  B: { key: 'B', label: '实物 / 同期', short: '实物或实地调查', color: '#7fa87f' },
  C: { key: 'C', label: '今人研究', short: '现代学术复原', color: '#7f9fb8' },
  D: { key: 'D', label: '统计 / 地方志', short: '地方志实绩', color: '#b48ab0' },
  E: { key: 'E', label: '本项目复原', short: '本项目推算', color: '#c0705a' },
};
