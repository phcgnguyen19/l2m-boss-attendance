/**
 * Lấy danh sách model hỗ trợ generateContent từ API Key của người dùng
 */
export async function fetchAvailableGeminiModels(apiKey) {
  if (!apiKey) {
    throw new Error('Hãy nhập Gemini API Key trước.');
  }
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Không tải được danh sách model (${res.status}): ${errText.slice(0, 150)}`);
  }
  const data = await res.json();
  const models = (data.models || [])
    .filter(
      (m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        /gemini/i.test(m.name || '')
    )
    .map((m) => ({
      id: String(m.name).replace(/^models\//, ''),
      displayName: m.displayName || String(m.name).replace(/^models\//, '')
    }));

  models.sort((a, b) => {
    const score = (id) => {
      if (/gemini-3\.5-flash-lite/i.test(id)) return 100;
      if (/gemini-3\.5-flash/i.test(id)) return 95;
      if (/flash-lite/i.test(id)) return 85;
      if (/flash/i.test(id)) return 80;
      return 50;
    };
    return score(b.id) - score(a.id) || b.id.localeCompare(a.id);
  });

  return models;
}

/**
 * Gọi trực tiếp 1 model cụ thể của Gemini Vision API với 1 hoặc NHIỀU ảnh trong cùng 1 request
 */
async function callGeminiOnce({ apiKey, model, prompt, imageParts }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  return fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: prompt }, ...imageParts]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    })
  });
}

/**
 * Gọi Gemini Vision API để đọc danh sách tên nhân vật từ 1 hoặc NHIỀU ảnh cùng lúc
 * (VD: 2-3 trang cuộn của cùng 1 con boss gửi trong 1 request duy nhất).
 */
export async function scanScreenshotsWithGemini({
  apiKey,
  model = 'gemini-3.5-flash-lite',
  base64DataUrls = [],
  rosterNames = [],
  extractDamage = false
}) {
  if (!apiKey) {
    throw new Error('Chưa nhập Gemini API Key trong mục Cài đặt.');
  }

  const urls = Array.isArray(base64DataUrls) ? base64DataUrls : [base64DataUrls];
  const imageParts = [];
  for (const dataUrl of urls) {
    const match = String(dataUrl || '').match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (match) {
      imageParts.push({
        inline_data: {
          mime_type: match[1],
          data: match[2]
        }
      });
    }
  }

  if (imageParts.length === 0) {
    throw new Error('Không có dữ liệu ảnh hợp lệ.');
  }

  const rosterHint =
    rosterNames.length > 0
      ? `\nKnown clan member names (use these as reference to avoid OCR typos like 0/O, 1/l/I):\n${rosterNames.slice(0, 120).join(', ')}`
      : '';

  const damageSection = extractDamage
    ? `
  "playerDamages": [
    { "name": "CharacterName1", "damage": 1254300 },
    { "name": "CharacterName2", "damage": 320500 }
  ],`
    : '';

  const damageRules = extractDamage
    ? `\n- IMPORTANT (MALRUK boss): Next to each player's name is their total damage number (e.g. "1,254,300" or "512.340" or "420,100"). Extract the exact integer damage value into "playerDamages" (remove commas/dots/spaces; e.g. "1,254,300" -> 1254300, "512,340" -> 512340). If damage is not visible for a player, set damage to null.`
    : '\n- Ignore UI headers, numbers, ranks, damage values, HP/MP bars, guild tags in brackets unless part of the name, and NPC/boss names in the players list.';

  const prompt = `You are analyzing ${imageParts.length} screenshot(s) from the MMORPG game Lineage2M showing boss attendance / damage contribution / loot / party members (multiple screenshots may be scrolled pages of the same boss list).
Extract ONLY the following JSON object (no markdown fences, no explanation):
{
  "players": ["CharacterName1", "CharacterName2"],${damageSection}
  "bossName": "Boss name if visible in image, else null",
  "time": "HH:MM if kill time is visible in image, else null"
}
Rules:
- Extract every unique player/character name visible across ALL provided screenshots and deduplicate them.${damageRules}
- Keep exact capitalization and digits.${rosterHint}`;

  let activeModel = model || 'gemini-3.5-flash-lite';
  let res = await callGeminiOnce({ apiKey, model: activeModel, prompt, imageParts });

  if (res.status === 404 || (res.status === 429 && activeModel !== 'gemini-3.5-flash-lite')) {
    const errText = await res.text().catch(() => '');
    const suggestedMatch = errText.match(/models\/([a-zA-Z0-9._-]+)/g);
    const fallbackCandidates = [];

    if (suggestedMatch) {
      for (const m of suggestedMatch) {
        const cleanId = m.replace(/^models\//, '');
        if (cleanId !== activeModel && !fallbackCandidates.includes(cleanId)) {
          fallbackCandidates.push(cleanId);
        }
      }
    }
    if (!fallbackCandidates.includes('gemini-3.5-flash-lite') && activeModel !== 'gemini-3.5-flash-lite') {
      fallbackCandidates.unshift('gemini-3.5-flash-lite');
    }

    for (const candidate of fallbackCandidates) {
      activeModel = candidate;
      res = await callGeminiOnce({ apiKey, model: activeModel, prompt, imageParts });
      if (res.ok) break;
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Lỗi Gemini API (${res.status} - ${activeModel}): ${errText.slice(0, 220)}`);
  }

  const json = await res.json();
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!rawText) {
    throw new Error('Gemini không trả về kết quả đọc ảnh.');
  }

  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    const playerDamages = Array.isArray(parsed.playerDamages)
      ? parsed.playerDamages
          .filter((d) => d && d.name)
          .map((d) => {
            const rawDigits = String(d.damage ?? '').replace(/[^\d]/g, '');
            const dmgNum = rawDigits ? parseInt(rawDigits, 10) : null;
            return { name: String(d.name).trim(), damage: isNaN(dmgNum) ? null : dmgNum };
          })
      : [];

    const playersList = Array.isArray(parsed.players)
      ? parsed.players
      : playerDamages.map((d) => d.name);

    return {
      players: playersList,
      playerDamages,
      bossName: parsed.bossName || null,
      time: parsed.time || null,
      usedModel: activeModel
    };
  } catch {
    throw new Error('Không phân tích được JSON từ kết quả OCR: ' + cleaned.slice(0, 120));
  }
}

// Giữ alias tương thích ngược
export const scanScreenshotWithGemini = ({ base64DataUrl, ...rest }) =>
  scanScreenshotsWithGemini({ base64DataUrls: [base64DataUrl], ...rest });

/**
 * Gọi Gemini Vision API để đọc DANH SÁCH LỊCH SỬ HẠ BOSS theo TỪNG ẢNH RIÊNG BIỆT.
 * Gemini chỉ đọc văn bản (Tên Boss, Giờ ăn, Tham gia, cờ Xâm Lược) và toạ độ vùng ô "Vật phẩm" (itemsBox);
 * việc nhận diện đồ rơi do bộ quét Canvas (drop-detector.js) xử lý trực tiếp bằng pixel — 0% AI đoán mò!
 */
export async function scanBossHistoryWithGemini({
  apiKey,
  model = 'gemini-3.5-flash-lite',
  base64DataUrls = [],
  knownBosses = []
}) {
  if (!apiKey) {
    throw new Error('Chưa nhập Gemini API Key trong mục Cài đặt.');
  }

  const urls = Array.isArray(base64DataUrls) ? base64DataUrls : [base64DataUrls];
  const screenshotParts = [];
  for (const dataUrl of urls) {
    const match = String(dataUrl || '').match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (match) {
      screenshotParts.push({
        inline_data: {
          mime_type: match[1],
          data: match[2]
        }
      });
    }
  }

  if (screenshotParts.length === 0) {
    throw new Error('Không có dữ liệu ảnh hợp lệ.');
  }

  const imageParts = screenshotParts;

  const bossHint =
    knownBosses.length > 0
      ? `\nKnown Lineage2M boss names (map Vietnamese/English in-game names to the closest known boss name; note: "Quái đột biến Cruma" = "Quái đột biến Cruma (Cruma OutSide)", "Cruma ô uế" = "Cruma T4 (Cruma ô uế)", "Gương lãng Quên" = "Gương lãng Quên", "Quái Thú Rồng Xâm Lược" = "Rồng XL (12:30)", "Orfen Xâm Lược" = "Orfen XL (22:00)", normal "Quái Thú Rồng" without purple badge = "Quái Thú Rồng"):\n${knownBosses
          .map((b) => `${b.name} (${b.shortName})`)
          .join(', ')}`
      : '';

  const prompt = `You are analyzing ${screenshotParts.length} screenshot(s) of a Lineage2M boss kill history ("Boss" / "Vật phẩm" / "Người tham gia" / "Thời gian tiêu diệt").
Images #1 to #${screenshotParts.length} correspond to imageIndex 0 to ${screenshotParts.length - 1}.

Return ONLY a valid JSON object grouping rows PER SCREENSHOT strictly in top-to-bottom visual order within EACH screenshot (no markdown fences, no explanation):
{
  "pages": [
    {
      "imageIndex": 0,
      "entries": [
        {
          "bossName": "Boss name",
          "date": "YYYY-MM-DD (from the TOP WHITE line only, e.g. 'ngày 05 tháng 12 năm 2026' -> '2026-12-05')",
          "time": "HH:MM in 24-hour format (from the TOP WHITE line only, e.g. '23giờ25 phút' -> '23:25')",
          "participantCount": 14,
          "isInvasion": false,
          "itemsBox": [240, 290, 385, 520]
        }
      ]
    }
  ]
}
CRITICAL Rules:
- Output one object in "pages" for EACH screenshot (imageIndex 0 to ${screenshotParts.length - 1}).
- Inside each page's "entries", preserve STRICTLY top-to-bottom visual order as shown in that screenshot (newest at top, oldest at bottom). Do NOT sort or deduplicate across different pages!
- VERY IMPORTANT for time/date: Some rows show TWO lines in the time column — the TOP WHITE line is "Thời gian tiêu diệt" (kill time) and the BOTTOM GRAY/DIM line is "Thời gian dự kiến xuất hiện" (next respawn time). ALWAYS read ONLY the TOP WHITE line and IGNORE the gray line below it!
- INVASION BOSS BADGE: Look at the TOP-LEFT corner of each boss portrait. If there is a PURPLE shield/ribbon icon with a sword & purple swirl OR the boss name contains "Xâm Lược", set "isInvasion": true (else false). Keep "Xâm Lược" in "bossName" whenever shown.
- VERY IMPORTANT for "itemsBox": For each boss row, return the normalized bounding box [ymin, xmin, ymax, xmax] (integers from 0 to 1000 relative to that screenshot's height & width) tightly enclosing ONLY the square item icons in the "Vật phẩm" column of that row (exclude the boss portrait/name on the left and exclude the "Tham gia (N)" button on the right!). Return null if no item icons are visible in that row.
- Extract participantCount from "Tham gia (N)" as an integer if visible, else null.
- Do NOT invent rows that are not visible.${bossHint}`;

  let activeModel = model || 'gemini-3.5-flash-lite';
  let res = await callGeminiOnce({ apiKey, model: activeModel, prompt, imageParts });

  if (res.status === 404 || (res.status === 429 && activeModel !== 'gemini-3.5-flash-lite')) {
    const errText = await res.text().catch(() => '');
    const suggestedMatch = errText.match(/models\/([a-zA-Z0-9._-]+)/g);
    const fallbackCandidates = [];
    if (suggestedMatch) {
      for (const m of suggestedMatch) {
        const cleanId = m.replace(/^models\//, '');
        if (cleanId !== activeModel && !fallbackCandidates.includes(cleanId)) {
          fallbackCandidates.push(cleanId);
        }
      }
    }
    if (!fallbackCandidates.includes('gemini-3.5-flash-lite') && activeModel !== 'gemini-3.5-flash-lite') {
      fallbackCandidates.unshift('gemini-3.5-flash-lite');
    }
    for (const candidate of fallbackCandidates) {
      activeModel = candidate;
      res = await callGeminiOnce({ apiKey, model: activeModel, prompt, imageParts });
      if (res.ok) break;
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Lỗi Gemini API (${res.status} - ${activeModel}): ${errText.slice(0, 220)}`);
  }

  const json = await res.json();
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!rawText) {
    throw new Error('Gemini không trả về kết quả đọc lịch sử boss.');
  }

  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const normalizeBox = (b) => {
    if (!Array.isArray(b) || b.length !== 4) return null;
    const nums = b.map((v) => Number(v));
    if (nums.some((v) => isNaN(v))) return null;
    return nums;
  };

  const normalizeEntry = (e) => ({
    bossName: String(e.bossName || '').trim(),
    date: String(e.date || '').trim(),
    time: String(e.time || '').trim(),
    participantCount:
      e.participantCount != null && !isNaN(Number(e.participantCount))
        ? Number(e.participantCount)
        : null,
    dropHint: '',
    isInvasion: Boolean(e.isInvasion),
    itemsBox: normalizeBox(e.itemsBox)
  });

  try {
    const parsed = JSON.parse(cleaned);
    let pages = [];
    if (Array.isArray(parsed.pages)) {
      pages = parsed.pages.map((p, idx) => ({
        imageIndex: p?.imageIndex ?? idx,
        entries: Array.isArray(p?.entries)
          ? p.entries.filter((e) => e && e.bossName).map(normalizeEntry)
          : []
      }));
    } else if (Array.isArray(parsed.entries)) {
      pages = [
        {
          imageIndex: 0,
          entries: parsed.entries.filter((e) => e && e.bossName).map(normalizeEntry)
        }
      ];
    } else if (Array.isArray(parsed)) {
      pages = [
        {
          imageIndex: 0,
          entries: parsed.filter((e) => e && e.bossName).map(normalizeEntry)
        }
      ];
    }

    return {
      pages,
      usedModel: activeModel
    };
  } catch {
    throw new Error('Không phân tích được JSON lịch sử boss: ' + cleaned.slice(0, 120));
  }
}
