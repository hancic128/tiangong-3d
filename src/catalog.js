/**
 * 目录数据（首页用）。
 *
 * 与 artifacts 注册表分离：目录页不需要加载 three.js，
 * 因此这里只放纯数据。新增器物时在这里加一条，并把 status 从 planned 改成 ready。
 */

export const CATEGORIES = [
  { id: 'all',     label: '全部' },
  { id: 'water',   label: '水利 · 动力' },
  { id: 'grain',   label: '谷物 · 加工' },
  { id: 'textile', label: '纺织 · 染整' },
  { id: 'ceramic', label: '陶埏 · 砖瓦' },
  { id: 'metal',   label: '冶铸 · 五金' },
  { id: 'paper',   label: '杀青 · 丹青' },
  { id: 'salt',    label: '作咸 · 甘嗜' },
  { id: 'ship',    label: '舟车' },
  { id: 'lost',    label: '缺卷' },
];

export const CATALOG = [
  {
    id: 'shuidui',
    title: '水碓',
    chapter: '粹精第四 · 攻稻',
    category: 'grain',
    status: 'ready',
    preview: 'assets/previews/shuidui.jpg',
    desc: '立式水轮 → 碓轴 → 拨板凸轮 → 碓杆 → 石杵。宋应星说「省人力十倍」，这里能把每一次舂击算出来。',
  },
  {
    id: 'tongche',
    title: '筒车',
    chapter: '乃粒第一 · 水利',
    category: 'water',
    status: 'ready',
    preview: 'assets/previews/tongche.jpg',
    desc: '立式水轮 + 一圈竹筒：轮下舀水，轮顶倾水入笕。原文「昼夜不息，百亩无忧」——这里能算出来。',
  },
  {
    id: 'shuipai',
    title: '水排',
    chapter: '五金第十四 · 铁',
    category: 'metal',
    status: 'ready',
    preview: 'assets/previews/shuipai.jpg',
    desc: '水力鼓风：水轮 → 凸轮 → 木扇风箱 → 炼铁炉。放在《天工开物》生熟炼铁炉旁，看风量如何变成炉温。',
  },
  {
    id: 'longgushuiche',
    title: '龙骨水车',
    chapter: '乃粒第一 · 水利',
    category: 'water',
    status: 'ready',
    preview: 'assets/previews/longgushuiche.jpg',
    desc: '链式提水：木板循槽而上，一槽一链，胜在低水头。与水排、筒车对照着看，还能验证「牛则倍之」。',
  },
  {
    id: 'fengche',
    title: '风车（扬谷）',
    chapter: '粹精第四 · 攻稻',
    category: 'grain',
    status: 'planned',
    desc: '摇出气流，糠秕与谷粒按轻重分开。气固两相，全靠风速与截面。',
  },
  {
    id: 'zaozhu',
    title: '造竹纸',
    chapter: '杀青第十三',
    category: 'paper',
    status: 'ready',
    preview: 'assets/previews/zaozhu.jpg',
    desc: '斩竹漂塘 → 煮楻 → 抄纸 → 压榨 → 焙干：一条完整工艺链。加石灰、泡几天、抄几层，纸的克重和日产量互相牵制。',
  },
  {
    id: 'zaotang',
    title: '造白糖',
    chapter: '甘嗜第六',
    category: 'salt',
    status: 'planned',
    desc: '熬糖结晶：火候的窗口，过则焦，不及则稀。宋应星写「候糖汁」的时机判断。',
  },
  {
    id: 'jingyan',
    title: '井盐',
    chapter: '作咸第五',
    category: 'salt',
    status: 'planned',
    desc: '顿钻凿井、竹筒汲卤、火煮成盐。深井与卤水，讲「钻井」这门技术。',
  },
  {
    id: 'yao',
    title: '窑（陶埏）',
    chapter: '陶埏第七',
    category: 'ceramic',
    status: 'planned',
    desc: '同一个窑，两样瓷：温度、气氛与釉的关系。窑变不是玄学，是化学。',
  },
  {
    id: 'huaji',
    title: '花机（提花织机）',
    chapter: '乃服第二',
    category: 'textile',
    status: 'ready',
    preview: 'assets/previews/huaji.jpg',
    desc: '「花本」就是程序：row×col 的 0/1 矩阵，行是每一梭、列是每一根经线。换花本即换布面图案——联到二进制与打孔卡去看。',
  },
  {
    id: 'zhouche',
    title: '舟车（海舟）',
    chapter: '舟车第九',
    category: 'ship',
    status: 'planned',
    desc: '船体结构、榫接、水密隔舱。这一件建模量最大。',
  },
  {
    id: 'quexuan',
    title: '《观象》《乐律》缺卷',
    chapter: '序言 · 临梓删去',
    category: 'lost',
    status: 'planned',
    desc: '宋应星自己删掉的《观象》《乐律》两卷，恰恰是天文与音律——今天 3D 最擅长的两件事。',
  },
];
