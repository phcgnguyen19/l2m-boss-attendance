import { DROP_TYPES } from '../data/bosses.js?v=2.8.1';

export const DEFAULT_CLAN_RULES = {
  nightEnabled: true,
  nightStartHour: 2,
  nightEndHour: 6,
  dropPoints: {
    hon_do: 1,
    do_do: 2,
    hon_tim: 5,
    manh_ct: 5,
    do_tim: 30
  }
};

/**
 * Chuẩn hóa chuỗi giờ "HH:MM" hoặc "HHMM" thành { hours, minutes, formatted }
 */
export function parseTimeStr(timeStr) {
  if (!timeStr) {
    const now = new Date();
    return {
      hours: now.getHours(),
      minutes: now.getMinutes(),
      formatted: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    };
  }
  const digits = String(timeStr).replace(/[^\d]/g, '');
  let h = 0;
  let m = 0;
  if (digits.length >= 4) {
    h = parseInt(digits.slice(0, 2), 10);
    m = parseInt(digits.slice(2, 4), 10);
  } else if (digits.length === 3) {
    h = parseInt(digits.slice(0, 1), 10);
    m = parseInt(digits.slice(1, 3), 10);
  } else if (digits.length >= 1) {
    h = parseInt(digits, 10);
    m = 0;
  }
  h = Math.max(0, Math.min(23, isNaN(h) ? 0 : h));
  m = Math.max(0, Math.min(59, isNaN(m) ? 0 : m));
  return {
    hours: h,
    minutes: m,
    formatted: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  };
}

/**
 * Kiểm tra khung giờ đêm (mặc định 02:00 <= giờ < 06:00, có thể tùy chỉnh trong Cài đặt Clan)
 */
export function isNightWindow(timeStr, clanRules = DEFAULT_CLAN_RULES) {
  const rules = { ...DEFAULT_CLAN_RULES, ...(clanRules || {}) };
  if (!rules.nightEnabled) return false;
  const { hours } = parseTimeStr(timeStr);
  const start = Number(rules.nightStartHour ?? 2);
  const end = Number(rules.nightEndHour ?? 6);
  if (start === end) return false;
  if (start < end) {
    return hours >= start && hours < end;
  }
  // Hỗ trợ khung vắt qua nửa đêm VD 23h -> 05h
  return hours >= start || hours < end;
}

/**
 * Kiểm tra lịch Xâm Lược: Thứ 2 (1), Thứ 4 (3), Thứ 6 (5) từ 08:00 đến 23:59
 */
export function isInvasionSchedule(dateStr, timeStr) {
  let d;
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, mo, day] = dateStr.split('-').map(Number);
    d = new Date(y, mo - 1, day);
  } else {
    d = new Date();
  }
  const dayOfWeek = d.getDay();
  const isInvDay = dayOfWeek === 1 || dayOfWeek === 3 || dayOfWeek === 5;
  const { hours } = parseTimeStr(timeStr);
  return isInvDay && hours >= 8;
}

/**
 * Lấy điểm của 1 loại đồ rơi (ưu tiên cấu hình Clan nếu người dùng đã chỉnh)
 */
export function getDropPointValue(dropId, clanRules = DEFAULT_CLAN_RULES) {
  const custom = clanRules?.dropPoints?.[dropId];
  if (custom !== undefined && custom !== null && !isNaN(Number(custom))) {
    return Number(custom);
  }
  const def = DROP_TYPES.find((d) => d.id === dropId);
  return def ? def.points : 0;
}

/**
 * Tính tổng điểm đồ rơi và tạo chuỗi mô tả dòng 3 (Boss drop) khớp phong cách Google Sheets
 */
export function computeDrops(dropCounts = {}, extraDropPoints = 0, clanRules = DEFAULT_CLAN_RULES) {
  let dropPoints = Number(extraDropPoints) || 0;
  const parts = [];

  for (const dt of DROP_TYPES) {
    const qty = Number(dropCounts[dt.id]) || 0;
    if (qty > 0) {
      dropPoints += qty * getDropPointValue(dt.id, clanRules);
      parts.push(`${qty} ${dt.shortLabel}`);
    }
  }
  if (Number(extraDropPoints) > 0) {
    parts.push(`+${Number(extraDropPoints)}`);
  }

  return { dropPoints, dropTextParts: parts };
}

/**
 * Kiểm tra Boss nhỏ chạy tool (24 boss trắng) có được tính điểm trong ngày hay không:
 * - 'normal' (Ngày thường / XL đồng minh): không tính cả boss lẫn đồ
 * - 'xl_enemy' (XL có địch): 00:00-07:59 chạy tool -> không tính; 08:00-23:59 -> tính 1đ + đồ
 * - 'maintenance' (Bảo trì T4): chỉ tính trong 1 tiếng dây boss sau khi mở server (VD: 08:00-09:00)
 */
export function evaluateWhiteToolBossRule(boss, { dayMode = 'normal', timeStr = '', maintOpenTime = '08:00' } = {}) {
  if (!boss || !boss.isWhiteToolBoss) {
    return { skipped: false, reason: '' };
  }
  const { hours, minutes } = parseTimeStr(timeStr || '12:00');
  const totalMins = hours * 60 + minutes;

  if (dayMode === 'xl_enemy') {
    if (hours < 8) {
      return { skipped: true, reason: 'Tool 0-8h' };
    }
    return { skipped: false, reason: '' };
  }
  if (dayMode === 'maintenance') {
    const open = parseTimeStr(maintOpenTime || '08:00');
    const openMins = open.hours * 60 + open.minutes;
    const endMins = openMins + 60;
    if (totalMins >= openMins && totalMins <= endMins) {
      return { skipped: false, reason: 'Sau bảo trì' };
    }
    return { skipped: true, reason: 'Tool 0đ' };
  }
  return { skipped: true, reason: 'Tool 0đ' };
}

/**
 * Tính toán đầy đủ điểm boss cho từng thành viên
 */
export function calculateBossScore({
  boss,
  dateStr,
  timeStr,
  invasionEnemy = false,
  multOverride = 'auto',
  dropCounts = {},
  extraDropPoints = 0,
  useTop5Special = true,
  top5MarkMode = 'text_top',
  manualBaseOverride = null,
  clanRules = DEFAULT_CLAN_RULES
}) {
  if (!boss) {
    return {
      basePoints: 0,
      dropPoints: 0,
      multiplier: 1,
      regularScore: 0,
      malruk500kScore: 0,
      top5Score: null,
      row3Text: '',
      inNightWindow: false,
      inInvasionWindow: false,
      invasionApplied: false
    };
  }

  const inNightWindow = isNightWindow(timeStr, clanRules);
  const inInvasionWindow = isInvasionSchedule(dateStr, timeStr);
  const invasionApplied = Boolean(invasionEnemy && boss.invasion != null);

  let basePoints = invasionApplied ? boss.invasion : boss.base;
  const manualStr = String(manualBaseOverride ?? '').trim();
  if (manualStr !== '' && !isNaN(Number(manualStr)) && Number(manualStr) > 0) {
    basePoints = Number(manualStr);
  }

  const { dropPoints, dropTextParts } = computeDrops(dropCounts, extraDropPoints, clanRules);

  let multiplier = 1;
  if (multOverride === 'auto') {
    multiplier = inNightWindow ? (boss.nightMult || 2) : 1;
  } else {
    multiplier = Number(multOverride) || 1;
  }

  const regularScore = (basePoints + dropPoints) * multiplier;

  // Luật riêng MALRUK: >500,000 damage x2 điểm cơ bản (+ điểm đồ rơi), sau đó nhân hệ số đêm nếu có
  const malruk500kScore =
    boss.specialRule === 'malruk_500k'
      ? (basePoints * 2 + dropPoints) * multiplier
      : regularScore;

  // Luật riêng Top 5: tính điểm gốc riêng (1, 2, 3...), KHÔNG cộng điểm đồ rơi, CÓ nhân hệ số đêm (x2)
  let top5Score = null;
  let top5Malruk500kScore = null;
  if (useTop5Special) {
    const special = invasionApplied ? (boss.top5Invasion ?? boss.top5Base) : boss.top5Base;
    if (special != null) {
      top5Score = special * multiplier;
    }
    if (boss.specialRule === 'malruk_500k') {
      const m500 = boss.top5Malruk500k ?? (special != null ? special * 2 : null);
      if (m500 != null) {
        top5Malruk500kScore = m500 * multiplier;
      }
    }
  }

  const row3Parts = [];
  row3Parts.push(...dropTextParts);
  if (multiplier > 1) {
    row3Parts.push(`x${multiplier}`);
  }
  const mainLine = row3Parts.join(' ').trim();
  const shouldWriteTop = Boolean(boss.top5Tag) && top5MarkMode === 'text_top';
  const row3Text = shouldWriteTop ? (mainLine ? `${mainLine}\ntop` : 'top') : mainLine;

  return {
    basePoints,
    dropPoints,
    multiplier,
    regularScore,
    malruk500kScore,
    top5Score,
    top5Malruk500kScore,
    row3Text,
    inNightWindow,
    inInvasionWindow,
    invasionApplied
  };
}

/**
 * Lấy điểm cuối cùng cho 1 thành viên cụ thể
 */
export function getMemberFinalScore(member, scoreResult, boss, malruk500kSet) {
  if (member.isTop5) {
    if (
      boss?.specialRule === 'malruk_500k' &&
      malruk500kSet?.has(member.row) &&
      scoreResult.top5Malruk500kScore != null
    ) {
      return scoreResult.top5Malruk500kScore;
    }
    if (scoreResult.top5Score != null) {
      return scoreResult.top5Score;
    }
  }
  if (boss?.specialRule === 'malruk_500k' && malruk500kSet?.has(member.row)) {
    return scoreResult.malruk500kScore;
  }
  return scoreResult.regularScore;
}

/**
 * Tự động phân tích dòng 3 (Boss drop) đã viết sẵn trên Google Sheets
 */
export function parseRow3DropNote(noteText) {
  const dropCounts = {};
  let multOverride = 'auto';
  let hasXL = false;
  let hasTop = false;

  if (!noteText || !String(noteText).trim()) {
    return { dropCounts, multOverride, hasXL, hasTop };
  }

  let s = String(noteText)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

  if (/\btop\b/.test(s)) {
    hasTop = true;
    s = s.replace(/\btop\b/g, ' ');
  }

  if (/\bxl\b/.test(s)) {
    hasXL = true;
    s = s.replace(/\bxl\b/g, ' ');
  }

  const multMatch = s.match(/x\s*(1|2|4)\b/);
  if (multMatch) {
    multOverride = multMatch[1];
    s = s.replace(multMatch[0], ' ');
  }

  const patterns = [
    { id: 'hon_tim', regex: /(\d+)?\s*hon\s*tim\b/g },
    { id: 'manh_ct', regex: /(\d+)?\s*(?:manh\s*ct(?:\s*tim)?|ct\s*tim|ct\/muc|muc\s*mana|muc|\bct\b)/g },
    { id: 'do_tim', regex: /(\d+)?\s*(?:do\s*tim|tim)\b/g },
    { id: 'do_do', regex: /(\d+)?\s*(?:do\s*do|\bdo\b)/g },
    { id: 'hon_do', regex: /(\d+)?\s*(?:hon\s*do|hon)\b/g }
  ];

  for (const p of patterns) {
    s = s.replace(p.regex, (_, qtyStr) => {
      const qty = qtyStr ? parseInt(qtyStr, 10) : 1;
      if (qty > 0) {
        dropCounts[p.id] = (dropCounts[p.id] || 0) + qty;
      }
      return ' ';
    });
  }

  return { dropCounts, multOverride, hasXL, hasTop };
}
