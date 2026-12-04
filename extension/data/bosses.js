/**
 * Danh mục Boss Lineage2M đầy đủ dựa theo bảng điểm Clan.
 * - base: Điểm cơ bản (mặc định / Xâm lược gặp đồng minh)
 * - invasion: Điểm Xâm lược (có địch), null nếu không áp dụng Xâm lược
 * - nightMult: Hệ số khung giờ 02:00 - 06:00 (4 cho boss nhỏ 1đ, 2 cho boss 3đ & boss lớn)
 * - top5Base / top5Invasion: Điểm riêng cho Top 5 (VD: Phoenix 30 (2), Orfen XL 30 (2) / 35 (3), Rồng XL 20 (2))
 * - top5Required: Boss thuộc nhóm Top 5 bắt buộc tham gia
 * - specialRule: 'malruk_500k' (>500k dame x2 điểm cơ bản)
 * - sheetColor: Màu chữ cột trên Google Sheets khớp với bảng hiện tại
 */

export const DROP_TYPES = [
  { id: 'hon_do', label: 'Hồn đỏ', shortLabel: 'hồn', points: 1, color: '#ef4444' },
  { id: 'do_do', label: 'Đồ đỏ', shortLabel: 'Đỏ', points: 5, color: '#dc2626' },
  { id: 'hon_tim', label: 'Hồn tím', shortLabel: 'hồn tím', points: 10, color: '#a855f7' },
  { id: 'manh_ct', label: 'Mảnh CT / Mực', shortLabel: 'CT/Mực', points: 10, color: '#c084fc' },
  { id: 'do_tim', label: 'Đồ tím', shortLabel: 'Tím', points: 50, color: '#7e22ce' }
];

export const TIER_META = {
  orange: { label: 'Đặc biệt', badgeBg: '#f97316', badgeText: '#fff' },
  purple: { label: 'Xâm Lược / World', badgeBg: '#9333ea', badgeText: '#fff' },
  red: { label: 'Boss Lớn', badgeBg: '#dc2626', badgeText: '#fff' },
  pink: { label: 'Boss Lớn (Cố định)', badgeBg: '#ec4899', badgeText: '#fff' },
  elemental: { label: 'Map Nguyên Tố', badgeBg: '#ea580c', badgeText: '#fff' },
  blue_mid: { label: 'Boss Trung (3đ)', badgeBg: '#16a34a', badgeText: '#fff' },
  blue_small: { label: 'Boss Nhỏ (1đ)', badgeBg: '#2563eb', badgeText: '#fff' }
};

export const DEFAULT_BOSSES = [
  // === CAM (Đặc biệt) ===
  {
    id: 'malruk',
    name: 'MALRUK',
    shortName: 'Malruk',
    aliases: ['malruk'],
    tier: 'orange',
    base: 20,
    invasion: null,
    nightMult: 2,
    top5Required: true,
    specialRule: 'malruk_500k',
    note: '>500k dame x2 điểm cơ bản',
    sheetColor: '#9900ff'
  },

  // === TÍM (XL / World) ===
  {
    id: 'rong_xl',
    name: 'Rồng XL (12:30)',
    shortName: 'Rồng XL',
    aliases: ['rong xl', 'rong', 'dragon xl'],
    tier: 'purple',
    base: 15,
    invasion: 20,
    top5Base: null,
    top5Invasion: 2,
    nightMult: 2,
    top5Required: false,
    note: 'XL có địch: 20 (Top 5: 2)',
    sheetColor: '#9900ff'
  },
  {
    id: 'orfen_xl',
    name: 'Orfen XL (22:00)',
    shortName: 'Orfen XL',
    aliases: ['orfen xl', 'orfen 22'],
    tier: 'purple',
    base: 30,
    invasion: 35,
    top5Base: 2,
    top5Invasion: 3,
    nightMult: 2,
    top5Required: false,
    note: 'Cơ bản: 30 (Top 5: 2) | XL địch: 35 (Top 5: 3)',
    sheetColor: '#9900ff'
  },
  {
    id: 'phoenix',
    name: 'Phoenix',
    shortName: 'Phoenix',
    aliases: ['phoenix', 'phuong hoang'],
    tier: 'purple',
    base: 30,
    invasion: 35,
    top5Base: 2,
    top5Invasion: 2,
    nightMult: 2,
    top5Required: false,
    note: 'Cơ bản: 30 (Top 5: 2) | XL địch: 35 (Top 5: 2)',
    sheetColor: '#9900ff'
  },

  // === ĐỎ (Boss Lớn) ===
  {
    id: 'tinh_linh',
    name: 'Tinh Linh',
    shortName: 'Tinh Linh',
    aliases: ['tinh linh', 'tl'],
    tier: 'red',
    base: 20,
    invasion: 25,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#cc0000'
  },
  {
    id: 'orfen',
    name: 'Orfen',
    shortName: 'Orfen',
    aliases: ['orfen'],
    tier: 'red',
    base: 20,
    invasion: 25,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#cc0000'
  },
  {
    id: 'laha',
    name: 'Laha',
    shortName: 'Laha',
    aliases: ['laha'],
    tier: 'red',
    base: 20,
    invasion: 25,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#cc0000'
  },
  {
    id: 'core_susceptor',
    name: 'Core Susceptor',
    shortName: 'Core',
    aliases: ['core', 'core susceptor'],
    tier: 'red',
    base: 10,
    invasion: 15,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#cc0000'
  },
  {
    id: 'quai_thu_rong',
    name: 'Quái Thú Rồng',
    shortName: '6A',
    aliases: ['6a', 'qtr', 'quai thu rong', 'quái thú rồng', 'dragon beast'],
    tier: 'red',
    base: 10,
    invasion: 15,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#cc0000'
  },
  {
    id: 'malphas',
    name: 'Malphas',
    shortName: 'Malphas',
    aliases: ['malphas'],
    tier: 'pink',
    base: 10,
    invasion: null,
    nightMult: 2,
    top5Required: false,
    sheetColor: '#cc0000'
  },
  {
    id: 'tisiphone',
    name: 'Tisiphone',
    shortName: 'Tisiphone',
    aliases: ['tisiphone', 'tisi'],
    tier: 'pink',
    base: 10,
    invasion: null,
    nightMult: 2,
    top5Required: false,
    sheetColor: '#cc0000'
  },
  {
    id: 'harp',
    name: 'Harp',
    shortName: 'Harp',
    aliases: ['harp'],
    tier: 'red',
    base: 10,
    invasion: 15,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#cc0000'
  },
  {
    id: 'thanatos',
    name: 'Thanatos',
    shortName: 'Thanatos',
    aliases: ['thanatos', 'thana'],
    tier: 'red',
    base: 5,
    invasion: 10,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#0000ff'
  },
  {
    id: 'glaki',
    name: 'Glaki',
    shortName: 'Glaki',
    aliases: ['glaki'],
    tier: 'red',
    base: 5,
    invasion: 10,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#0000ff'
  },
  {
    id: 'katan',
    name: 'Katan',
    shortName: 'Katan',
    aliases: ['katan'],
    tier: 'red',
    base: 5,
    invasion: 10,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#7b1fa2'
  },
  {
    id: 'flint',
    name: 'Flint',
    shortName: 'Flint',
    aliases: ['flint'],
    tier: 'red',
    base: 5,
    invasion: 10,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#0000ff'
  },
  {
    id: 'cabrio',
    name: 'Cabrio',
    shortName: 'Cabrio',
    aliases: ['cabrio'],
    tier: 'red',
    base: 5,
    invasion: 10,
    nightMult: 2,
    top5Required: true,
    sheetColor: '#0000ff'
  },

  // === BOSS MAP NGUYÊN TỐ (Top 5 bắt buộc - có thể sửa điểm trong Cài đặt) ===
  {
    id: 'murf',
    name: 'Murf (Nguyên Tố)',
    shortName: 'Murf',
    aliases: ['murf'],
    tier: 'elemental',
    base: 10,
    invasion: 15,
    nightMult: 2,
    top5Required: true,
    note: 'Boss map nguyên tố (có thể sửa điểm trong Cài đặt)',
    sheetColor: '#e65100'
  },
  {
    id: 'silla',
    name: 'Silla (Nguyên Tố)',
    shortName: 'Silla',
    aliases: ['silla'],
    tier: 'elemental',
    base: 10,
    invasion: 15,
    nightMult: 2,
    top5Required: true,
    note: 'Boss map nguyên tố (có thể sửa điểm trong Cài đặt)',
    sheetColor: '#e65100'
  },
  {
    id: 'normus',
    name: 'Normus (Nguyên Tố)',
    shortName: 'Normus',
    aliases: ['normus'],
    tier: 'elemental',
    base: 10,
    invasion: 15,
    nightMult: 2,
    top5Required: true,
    note: 'Boss map nguyên tố (có thể sửa điểm trong Cài đặt)',
    sheetColor: '#e65100'
  },
  {
    id: 'ukanba',
    name: 'Ukanba (Nguyên Tố)',
    shortName: 'Ukanba',
    aliases: ['ukanba'],
    tier: 'elemental',
    base: 10,
    invasion: 15,
    nightMult: 2,
    top5Required: true,
    note: 'Boss map nguyên tố (có thể sửa điểm trong Cài đặt)',
    sheetColor: '#e65100'
  },
  {
    id: 'selihorden',
    name: 'Selihorden (Nguyên Tố)',
    shortName: 'Selihorden',
    aliases: ['selihorden', 'seli'],
    tier: 'elemental',
    base: 10,
    invasion: 15,
    nightMult: 2,
    top5Required: true,
    note: 'Boss map nguyên tố (có thể sửa điểm trong Cài đặt)',
    sheetColor: '#e65100'
  },

  // === XANH DƯƠNG - NHÓM 3/8 (Clone được chạm, 2h-6h x2 theo bảng công thực tế) ===
  {
    id: 'randor',
    name: 'Randor',
    shortName: 'Randor',
    aliases: ['randor'],
    tier: 'blue_mid',
    base: 3,
    invasion: 8,
    nightMult: 2,
    note: 'clone được chạm, clone chết không được báo miss',
    sheetColor: '#38761d'
  },
  {
    id: 'andras',
    name: 'Andras',
    shortName: 'Andras',
    aliases: ['andras'],
    tier: 'blue_mid',
    base: 3,
    invasion: 8,
    nightMult: 2,
    note: 'clone được chạm, clone chết không được báo miss',
    sheetColor: '#38761d'
  },
  {
    id: 'cruma_t4',
    name: 'Cruma T4 (Cruma ô uế)',
    shortName: '4F',
    aliases: ['4f', 'cruma t4', 'cruma 4f', 't4', 'cruma o ue', 'cruma ô uế', 'o ue'],
    tier: 'blue_mid',
    base: 3,
    invasion: 8,
    nightMult: 2,
    note: 'clone được chạm, clone chết không được báo miss',
    sheetColor: '#38761d'
  },
  {
    id: 'hysilome',
    name: 'Hysilome',
    shortName: 'Hysi',
    aliases: ['hysi', 'hysilome'],
    tier: 'blue_mid',
    base: 3,
    invasion: 8,
    nightMult: 2,
    note: 'clone được chạm, clone chết không được báo miss',
    sheetColor: '#38761d'
  },
  {
    id: 'guong_lang_quen',
    name: 'Gương lãng Quên',
    shortName: 'Gương',
    aliases: ['guong', 'gương', 'guong lang quen', 'gương lãng quên', 'mirror', 'glq'],
    tier: 'blue_mid',
    base: 3,
    invasion: 8,
    nightMult: 2,
    note: 'clone được chạm, clone chết không được báo miss',
    sheetColor: '#38761d'
  },
  {
    id: 'samuel',
    name: 'Samuel',
    shortName: 'Samuel',
    aliases: ['samuel', 'sam'],
    tier: 'blue_mid',
    base: 3,
    invasion: 8,
    nightMult: 2,
    note: 'clone được chạm, clone chết không được báo miss',
    sheetColor: '#38761d'
  },

  // === XANH DƯƠNG - NHÓM 1/5 (Boss nhỏ, 2h-6h x4) ===
  ...[
    { id: 'enkura', name: 'Enkura', shortName: 'Enkura', aliases: ['enkura'] },
    { id: 'tempest', name: 'Tempest', shortName: 'Tempest', aliases: ['tempest'] },
    { id: 'pan_narod', name: 'Pan Narod', shortName: 'Pan Na', aliases: ['pan na', 'pan narod'] },
    { id: 'chertuba', name: 'Chertuba', shortName: 'Chertuba', aliases: ['chertuba', 'cher'] },
    { id: 'basila', name: 'Basila', shortName: 'Basila', aliases: ['basila'] },
    { id: 'talakin', name: 'Talakin', shortName: 'Talakin', aliases: ['talakin'] },
    { id: 'medusa', name: 'Medusa', shortName: 'Medusa', aliases: ['medusa'] },
    { id: 'sarka', name: 'Sarka', shortName: 'Sarka', aliases: ['sarka'] },
    { id: 'kelsus', name: 'Kelsus', shortName: 'Kelsus', aliases: ['kelsus'] },
    { id: 'felis', name: 'Felis', shortName: 'Felis', aliases: ['felis'] },
    { id: 'gahareth', name: 'Gahareth', shortName: 'Gahareth', aliases: ['gahareth', 'gaha'] },
    { id: 'behemoth', name: 'Behemoth', shortName: 'Behemoth', aliases: ['behemoth', 'behe'] },
    { id: 'corun', name: 'Corun', shortName: 'Corun', aliases: ['corun'] },
    { id: 'lepiro', name: 'Lepiro', shortName: 'Lepiro', aliases: ['lepiro'] },
    { id: 'talkin', name: 'Talkin', shortName: 'Talkin', aliases: ['talkin'] },
    { id: 'timitris', name: 'Timitris', shortName: 'Timitris', aliases: ['timitris', 'timi'] },
    { id: 'matura', name: 'Matura', shortName: 'Matura', aliases: ['matura'] },
    { id: 'breka', name: 'Breka', shortName: 'Breka', aliases: ['breka'] },
    { id: 'stonegeist', name: 'Stonegeist', shortName: 'Stone', aliases: ['stone', 'stonegeist'] },
    { id: 'balbo', name: 'Balbo', shortName: 'Balbo', aliases: ['balbo'] },
    { id: 'tromba', name: 'Tromba', shortName: 'Tromba', aliases: ['tromba'] },
    { id: 'kien_chua', name: 'Kiến Chúa', shortName: 'Kiến', aliases: ['kien', 'kiến', 'kien chua', 'queen ant'] },
    {
      id: 'cruma_outside',
      name: 'Quái đột biến Cruma (Cruma OutSide)',
      shortName: 'Đầm',
      aliases: ['dam', 'đầm', 'quai dot bien cruma', 'quái đột biến cruma', 'cruma os', 'cruma outside', 'outside']
    },
    { id: 'timiniel', name: 'Timiniel', shortName: 'Timiniel', aliases: ['timiniel'] },
    { id: 'selu', name: 'Selu', shortName: 'Selu', aliases: ['selu'] },
    { id: 'pan_draeed', name: "Pan Dra'eed", shortName: 'Pan Dra', aliases: ['pan dra', 'pan draeed'] },
    { id: 'savan', name: 'Savan', shortName: 'Savan', aliases: ['savan'] },
    { id: 'black_lily', name: 'Black Lily', shortName: 'Lily', aliases: ['lily', 'black lily'] }
  ].map((b) => ({
    ...b,
    tier: 'blue_small',
    base: 1,
    invasion: 5,
    nightMult: 4,
    top5Required: false,
    sheetColor: '#000000'
  }))
];
