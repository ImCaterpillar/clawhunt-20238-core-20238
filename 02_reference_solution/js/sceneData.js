// sceneData.js — Original scene definitions, palettes and narrative timing
// All geometry is procedurally authored original vector art (MIT, no external assets).

export const DURATION = 12.0;

export const PALETTES = {
  paper: {
    name: "宣纸暖墨",
    paper: "#fbf7ee",
    ink: "#2a2622",
    inkSoft: "#5b5248",
    skyTop: "#e9f1ef",
    skyBottom: "#fbf0da",
    accent: "#c25436",
    accent2: "#e2925b",
    sea: "#2f6f7e",
    seaLight: "#6fa9b5",
    foam: "#f6f2e6",
    leaf: "#567d4c",
    leafLight: "#93b67b",
    gold: "#e0ad45",
    glow: "#f9d778",
    shadow: "#b9aa91",
    cliff: "#7d6b58",
    cliffDark: "#4e4338",
    night: false
  },
  indigo: {
    name: "靛蓝版画",
    paper: "#f4efe2",
    ink: "#1b2c4b",
    inkSoft: "#3d5278",
    skyTop: "#cbd9e8",
    skyBottom: "#f3dfc0",
    accent: "#d46a3b",
    accent2: "#eb9d62",
    sea: "#234b70",
    seaLight: "#4f83a8",
    foam: "#fbf7ec",
    leaf: "#2f5f5b",
    leafLight: "#6b9b8e",
    gold: "#e0a43a",
    glow: "#ffd984",
    shadow: "#9aa8b8",
    cliff: "#5c6675",
    cliffDark: "#333d4d",
    night: false
  },
  midnight: {
    name: "暮色荧光",
    paper: "#172533",
    ink: "#dcefe9",
    inkSoft: "#8eb4b4",
    skyTop: "#102030",
    skyBottom: "#254354",
    accent: "#68e2b5",
    accent2: "#3fb4c4",
    sea: "#153a4a",
    seaLight: "#2c7286",
    foam: "#9fe7d8",
    leaf: "#2d7d68",
    leafLight: "#62c7a0",
    gold: "#f2d16b",
    glow: "#aef7d4",
    shadow: "#0b1620",
    cliff: "#2a404c",
    cliffDark: "#162730",
    night: true
  }
};

export const SCENES = [
  {
    id: "lighthouse",
    title: "潮汐灯塔与归帆",
    subtitle: "海岸叙事 · 海雾散去的归航时刻",
    desc: "钢笔勾勒白垩悬崖与灯塔砖纹，水彩晕染暮色海面，光束旋转扫过海面，归帆沿 S 形航道破浪而行，海鸥掠过天际。",
    motionLabel: "归帆航道 + 旋转灯塔光束 + 海鸥迁徙",
    defaultInk: "#2a2622"
  },
  {
    id: "garden",
    title: "窗台香草与午后猫",
    subtitle: "室内静物 · 猫尾摇曳的慢时光",
    desc: "铅笔起稿木窗台与陶盆肌理，薄荷、迷迭香逐枝抽芽，水彩绿层层晕染，橘猫甩尾、蝴蝶沿曲线采蜜、水珠沿壶嘴坠落。",
    motionLabel: "蝴蝶采蜜轨迹 + 猫尾摆动 + 浇水水珠轨迹",
    defaultInk: "#3b2f2a"
  },
  {
    id: "koi",
    title: "浮世莲池与锦鲤",
    subtitle: "东方庭院 · 墨色涟漪与鱼戏莲叶",
    desc: "枯笔勾勒太湖石与垂柳枝条，三尾锦鲤沿闭合水径游弋摆尾，莲花瓣次第舒展绽放，涟漪扩散，流萤在暮色中明灭。",
    motionLabel: "锦鲤闭合轨迹 + 莲花绽放 + 垂柳微风摇曳",
    defaultInk: "#1f2a2e"
  }
];

export const PHASES = [
  { id: "sketch", name: "① 起稿勾线", start: 0.0, end: 4.4 },
  { id: "wash", name: "② 水彩晕染", start: 4.4, end: 7.2 },
  { id: "light", name: "③ 光影生长", start: 7.2, end: 9.2 },
  { id: "life", name: "④ 万物呼吸", start: 9.2, end: 12.0 }
];

export function phaseAt(t) {
  for (const p of PHASES) if (t >= p.start && t < p.end) return p;
  return PHASES[PHASES.length - 1];
}
