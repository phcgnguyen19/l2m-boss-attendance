/**
 * Chuẩn hóa chuỗi để tìm kiếm không dấu tiếng Việt
 */
export function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * Chuẩn hóa lỗi OCR phổ biến trong font game (0/O, 1/l/I, khoảng trắng)
 */
export function normalizeForOCR(str) {
  return stripAccents(str)
    .replace(/0/g, 'o')
    .replace(/[1i|!]/g, 'l')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Tách tên nhân vật trong Google Sheets thành các biến thể khớp:
 * VD: "BeelzeR0TH (CucVanKi)" -> ["BeelzeR0TH (CucVanKi)", "BeelzeR0TH", "CucVanKi"]
 */
export function extractNameCandidates(sheetName) {
  const raw = String(sheetName || '').trim();
  const candidates = [raw];

  const parenMatch = raw.match(/^(.+?)\s*\((.+?)\)\s*$/);
  if (parenMatch) {
    if (parenMatch[1].trim()) candidates.push(parenMatch[1].trim());
    // Hỗ trợ nhiều alias phân cách bởi / hoặc ,
    parenMatch[2]
      .split(/[/,]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((alias) => candidates.push(alias));
  }
  return candidates;
}

/**
 * Khoảng cách Levenshtein
 */
export function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

/**
 * Độ tương đồng [0..1] giữa 2 chuỗi đã chuẩn hóa
 */
export function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  const dist = levenshtein(a, b);
  return Math.max(0, 1 - dist / maxLen);
}

/**
 * Khớp danh sách tên đọc từ OCR (hoặc paste text) vào danh sách thành viên Google Sheets
 * @param {string[]} rawNames
 * @param {Array<{row:number, name:string, isTop5:boolean}>} members
 * @param {Object<string, {raw:string, memberName:string}>} ocrAliases - Từ điển tên OCR đã tự học
 * @returns {{ matched: Array<{member, rawName, confidence, viaAlias}>, uncertain: Array<{rawName, suggestions}>, stats: { totalInput:number, learnedCount:number, duplicateMatchedCount:number } }}
 */
export function matchNamesToRoster(rawNames, members, ocrAliases = {}) {
  const preparedMembers = members.map((m) => ({
    member: m,
    nameNorm: normalizeForOCR(m.name),
    variants: extractNameCandidates(m.name).map((v) => ({
      raw: v,
      norm: normalizeForOCR(v),
      plain: stripAccents(v).replace(/[^a-z0-9]/g, '')
    }))
  }));

  const findMemberByAliasTarget = (targetName) => {
    if (!targetName) return null;
    const exact = preparedMembers.find((pm) => pm.member.name === targetName);
    if (exact) return exact.member;
    const targetNorm = normalizeForOCR(targetName);
    if (!targetNorm) return null;
    const byNorm = preparedMembers.find((pm) => pm.nameNorm === targetNorm);
    return byNorm ? byNorm.member : null;
  };

  const matchedMap = new Map(); // row -> best match
  const uncertain = [];
  const seenRawKeys = new Set();
  let totalInput = 0;
  let learnedCount = 0;
  let duplicateMatchedCount = 0;

  for (const rawName of rawNames) {
    const cleaned = String(rawName || '').trim();
    if (!cleaned || cleaned.length < 2) continue;

    const queryNorm = normalizeForOCR(cleaned);
    const queryPlain = stripAccents(cleaned).replace(/[^a-z0-9]/g, '');
    const rawKey = queryNorm || stripAccents(cleaned);
    if (!rawKey) continue;
    if (seenRawKeys.has(rawKey)) continue;
    seenRawKeys.add(rawKey);
    totalInput++;

    // 1. Ưu tiên tuyệt đối: Từ điển tên khó đã tự học (khớp 100%)
    const aliasEntry =
      (ocrAliases && (ocrAliases[rawKey] || ocrAliases[stripAccents(cleaned)])) || null;
    if (aliasEntry && aliasEntry.memberName) {
      const aliasMember = findMemberByAliasTarget(aliasEntry.memberName);
      if (aliasMember) {
        const existing = matchedMap.get(aliasMember.row);
        if (existing) {
          duplicateMatchedCount++;
        } else {
          matchedMap.set(aliasMember.row, {
            member: aliasMember,
            rawName: cleaned,
            confidence: 1.0,
            viaAlias: true
          });
          learnedCount++;
        }
        continue;
      }
    }

    if (!queryNorm) {
      uncertain.push({ rawName: cleaned, suggestions: [] });
      continue;
    }

    let bestScore = 0;
    let bestMember = null;
    const scoredList = [];

    for (const pm of preparedMembers) {
      let memberBest = 0;
      for (const v of pm.variants) {
        if (!v.norm) continue;
        // Khớp chính xác hoàn toàn (kể cả sau chuẩn hóa OCR)
        if (v.plain === queryPlain) {
          memberBest = 1.0;
          break;
        }
        if (v.norm === queryNorm) {
          memberBest = Math.max(memberBest, 0.98);
          continue;
        }
        const sim = similarity(queryNorm, v.norm);
        // Tránh khớp nhầm tên quá ngắn (VD "86", "33") trừ khi giống hệt
        if (v.norm.length <= 2 || queryNorm.length <= 2) {
          if (sim >= 0.95) memberBest = Math.max(memberBest, sim);
        } else {
          memberBest = Math.max(memberBest, sim);
        }
      }
      if (memberBest > 0.4) {
        scoredList.push({ member: pm.member, score: memberBest });
      }
      if (memberBest > bestScore) {
        bestScore = memberBest;
        bestMember = pm.member;
      }
    }

    // Ngưỡng tự động tick: >= 0.78 (khá an toàn, sửa được 1-2 ký tự lỗi font)
    if (bestMember && bestScore >= 0.78) {
      const existing = matchedMap.get(bestMember.row);
      if (existing) {
        duplicateMatchedCount++;
        if (bestScore > existing.confidence) {
          matchedMap.set(bestMember.row, {
            member: bestMember,
            rawName: cleaned,
            confidence: bestScore,
            viaAlias: false
          });
        }
      } else {
        matchedMap.set(bestMember.row, {
          member: bestMember,
          rawName: cleaned,
          confidence: bestScore,
          viaAlias: false
        });
      }
    } else {
      scoredList.sort((a, b) => b.score - a.score);
      uncertain.push({
        rawName: cleaned,
        suggestions: scoredList.slice(0, 3)
      });
    }
  }

  return {
    matched: Array.from(matchedMap.values()),
    uncertain,
    stats: {
      totalInput,
      learnedCount,
      duplicateMatchedCount
    }
  };
}

/**
 * Tìm boss gần nhất từ tên boss đọc được trong ảnh OCR
 * @param {string} ocrBossName
 * @param {Array} bosses
 * @param {boolean} isInvasion - True nếu ảnh có icon Xâm Lược tím ở góc trên bên trái chân dung boss
 */
export function matchBossByName(ocrBossName, bosses, isInvasion = false) {
  if (!ocrBossName) return null;
  const q = stripAccents(ocrBossName);
  if (!q) return null;

  const hasInvasionFlag = Boolean(isInvasion) || /\bxam\s*luoc\b|\bxl\b/.test(q);

  let best = null;
  let bestScore = 0;
  for (const b of bosses) {
    const candidates = [b.name, b.shortName, ...(b.aliases || [])];
    for (const c of candidates) {
      const cn = stripAccents(c);
      if (!cn) continue;
      if (q === cn) {
        if (1.0 > bestScore) {
          bestScore = 1.0;
          best = b;
        }
      } else if (q.includes(cn) || cn.includes(q)) {
        // Ưu tiên chuỗi khớp dài/cụ thể hơn (VD: "quai thu rong xam luoc" thắng "quai thu rong")
        const ratio = Math.min(cn.length, q.length) / Math.max(cn.length, q.length);
        const s = 0.85 + 0.12 * ratio;
        if (s > bestScore) {
          bestScore = s;
          best = b;
        }
      } else {
        const s = similarity(q, cn);
        if (s > bestScore) {
          bestScore = s;
          best = b;
        }
      }
    }
  }

  if (bestScore < 0.65 || !best) return null;

  // Nếu tên rõ ràng là "Quái Thú Rồng Xâm Lược" / "Rồng XL" hoặc "Orfen Xâm Lược" / "Orfen XL"
  // -> tự nâng cấp sang bản Boss Thế Giới Xâm Lược (giữ nguyên 6A/A6 XL khi là boss thường ăn bên Xâm Lược)
  if (hasInvasionFlag) {
    if (best.id === 'quai_thu_rong' && !/\b(6a|a6)\b/.test(q)) {
      const xl = bosses.find((b) => b.id === 'rong_xl');
      if (xl) return xl;
    }
    if (best.id === 'orfen') {
      const xl = bosses.find((b) => b.id === 'orfen_xl');
      if (xl) return xl;
    }
  }

  return best;
}
