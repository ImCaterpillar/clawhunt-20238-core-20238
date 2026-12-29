export const DURATION = 12;
export const FPS = 12;

export const PALETTES = {
  ink: { name: '水墨留白', paper: '#f4efe3', ink: '#1e2421', accent: '#c8402d', secondary: '#3f6b5a', gold: '#c8a24a', wash: '#d8d0bc' },
  cinnabar: { name: '朱砂丹心', paper: '#f6eadb', ink: '#2d1a16', accent: '#b52b1e', secondary: '#d97848', gold: '#d4a443', wash: '#ead2ba' },
  verdant: { name: '青绿山水', paper: '#edf0e6', ink: '#182b26', accent: '#2c6e63', secondary: '#5b8c5a', gold: '#c39b3b', wash: '#cdd9c7' },
  night: { name: '金粉夜宴', paper: '#1b2322', ink: '#e8dec5', accent: '#e0674b', secondary: '#5a9e8f', gold: '#f0c65c', wash: '#2d3d3a' }
};

export const KEYFRAMES = [
  { id: 'awaken', label: '起 · 雾醒', short: '起', time: 0.0, note: '墨线初描，远山浮出宣纸' },
  { id: 'stride', label: '行 · 踏浪', short: '行', time: 3.0, note: '异兽昂首腾跃，云气流转' },
  { id: 'bloom', label: '盛 · 点睛', short: '盛', time: 6.0, note: '朱砂点睛，金粉流萤大盛' },
  { id: 'return', label: '合 · 归卷', short: '合', time: 9.0, note: '长风卷叶，墨色渐敛归寂' }
];

export const SCENES = [
  { id: 'baize', chapter: '卷一', name: '白泽踏浪', glyph: '泽', subtitle: '昆仑神瑞 · 通万物之情', seal: '白泽' },
  { id: 'qingluan', chapter: '卷二', name: '青鸾衔枝', glyph: '鸾', subtitle: '西极灵禽 · 五色备举', seal: '青鸾' },
  { id: 'zhulong', chapter: '卷三', name: '烛龙衔火', glyph: '烛', subtitle: '钟山之神 · 视为昼瞑为夜', seal: '烛龙' }
];

export const LAYERS = [
  { id: 'sky', name: '天光日月', desc: '朱砂日轮/金乌月轮与宣纸晕染光晕，随时间轴缓慢呼吸明灭。', color: '#c8402d' },
  { id: 'mountains', name: '远山层峦', desc: '三重青绿水墨山脊线与斧劈皴擦笔触，手绘位移滤镜塑造苍劲山石。', color: '#3f6b5a' },
  { id: 'beast', name: '异兽主体', desc: '白泽/青鸾/烛龙矢量主体，包含角鬃、鳞羽与尾翼，随相位呼吸腾跃。', color: '#1e2421' },
  { id: 'flora', name: '草木地景', desc: '松枝、灵草、浪花与碎石地景，手绘双线勾勒。', color: '#5b8c5a' },
  { id: 'clouds', name: '云雾前景', desc: '如意云纹与流岚长卷，随时间轴横向漂移。', color: '#8d948d' },
  { id: 'particles', name: '流萤微粒', desc: '金粉星芒与流萤光点，按正弦轨迹游弋。', color: '#c8a24a' }
];
