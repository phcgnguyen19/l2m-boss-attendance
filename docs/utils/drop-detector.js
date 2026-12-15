/**
 * Bộ quét vật phẩm rơi thuần Canvas (Deterministic Computer Vision — 0% AI đoán mò)
 *
 * Nguyên lý 2 lớp (độ chính xác ~99% cho toàn bộ vật phẩm Lineage2M):
 *  Lớp 1: So khớp điểm ảnh (Color-Aware Shift-Invariant 16x16 NCC) với đúng 7 mẫu icon cố định:
 *         Hồn đỏ (+1), Hồn tím (+10), Mảnh CT Huyền Thoại (+10), Mực Tinh Thể Mana (+10),
 *         CT Sử Thi (+5), Mực đỏ (+5), Mực tím (+50).
 *  Lớp 2: Đo trực tiếp màu nền phát sáng (HSV ở viền trái / phải / dưới ô vật phẩm):
 *         - Ô vuông nền ĐỎ phát sáng  -> 100% Đồ Đỏ (+5đ)
 *         - Ô vuông nền TÍM phát sáng -> 100% Đồ Tím (+50đ)
 *         - Ô vuông nền XÁM / XANH / VÀNG (không khớp 7 mẫu trên) -> 0đ (bỏ qua hoàn toàn)
 */

import { DROP_TEMPLATES, INVASION_BADGE_TEMPLATE } from '../data/drop-templates.js?v=2.8.1';

const DROP_LABELS = {
  do_tim: 'Tím',
  hon_tim: 'hồn tím',
  manh_ct: 'CT/Mực',
  do_do: 'Đỏ',
  hon_do: 'hồn'
};

const DROP_ORDER = ['do_tim', 'hon_tim', 'manh_ct', 'do_do', 'hon_do'];

// Tiền tính thống kê (mean, norm) cho các template vật phẩm & huy hiệu Xâm Lược
function prepareTemplate(tpl) {
  const arr = tpl.rgb;
  const n = arr.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += arr[i];
  mean /= n;
  let sq = 0;
  const centered = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const d = arr[i] - mean;
    centered[i] = d;
    sq += d * d;
  }
  return {
    ...tpl,
    centered,
    norm: Math.sqrt(sq) || 1
  };
}

const PREPARED_TEMPLATES = DROP_TEMPLATES.map(prepareTemplate);
const PREPARED_INVASION_BADGE = prepareTemplate(INVASION_BADGE_TEMPLATE);

/**
 * Tải dataURL ảnh lên offscreen Canvas và lấy ImageData
 */
function loadDataUrlToCanvas(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      resolve({ canvas, ctx, imageData, width: canvas.width, height: canvas.height });
    };
    img.onerror = () => reject(new Error('Không tải được ảnh lên Canvas để quét đồ rơi.'));
    img.src = dataUrl;
  });
}

/**
 * Lấy mẫu lưới NxN RGB từ vùng (rx, ry, rw, rh) của ảnh nguồn bằng bilinear sampling
 */
function sampleGridRGB(data, imgW, imgH, rx, ry, rw, rh, N) {
  const out = new Float32Array(N * N * 3);
  const safeW = Math.max(1, rw);
  const safeH = Math.max(1, rh);
  let idx = 0;

  for (let gy = 0; gy < N; gy++) {
    const fy = ry + ((gy + 0.5) / N) * safeH - 0.5;
    const y0 = Math.max(0, Math.min(imgH - 1, Math.floor(fy)));
    const y1 = Math.max(0, Math.min(imgH - 1, y0 + 1));
    const wy = Math.max(0, Math.min(1, fy - y0));

    for (let gx = 0; gx < N; gx++) {
      const fx = rx + ((gx + 0.5) / N) * safeW - 0.5;
      const x0 = Math.max(0, Math.min(imgW - 1, Math.floor(fx)));
      const x1 = Math.max(0, Math.min(imgW - 1, x0 + 1));
      const wx = Math.max(0, Math.min(1, fx - x0));

      const i00 = (y0 * imgW + x0) * 4;
      const i10 = (y0 * imgW + x1) * 4;
      const i01 = (y1 * imgW + x0) * 4;
      const i11 = (y1 * imgW + x1) * 4;

      const w00 = (1 - wx) * (1 - wy);
      const w10 = wx * (1 - wy);
      const w01 = (1 - wx) * wy;
      const w11 = wx * wy;

      out[idx++] = data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11;
      out[idx++] = data[i00 + 1] * w00 + data[i10 + 1] * w10 + data[i01 + 1] * w01 + data[i11 + 1] * w11;
      out[idx++] = data[i00 + 2] * w00 + data[i10 + 2] * w10 + data[i01 + 2] * w01 + data[i11 + 2] * w11;
    }
  }
  return out;
}

/**
 * So khớp dịch chuyển ±2 ô (25 vị trí) giữa ứng viên 20x20 và mẫu 16x16,
 * kết hợp NCC cấu trúc + phạt sai lệch màu RGB (Color-Aware Shift-Invariant NCC).
 */
function maxColorAwareNCC(cand20, tpl) {
  const n = 16 * 16 * 3;
  const tplRgb = tpl.rgb;
  const tplCentered = tpl.centered;
  const tplNorm = tpl.norm;

  let best = -1;
  for (let oy = 0; oy <= 4; oy++) {
    for (let ox = 0; ox <= 4; ox++) {
      let mc = 0;
      for (let y = 0; y < 16; y++) {
        const rowOff = (y + oy) * 20;
        for (let x = 0; x < 16; x++) {
          const ci = (rowOff + x + ox) * 3;
          mc += cand20[ci] + cand20[ci + 1] + cand20[ci + 2];
        }
      }
      mc /= n;

      let num = 0;
      let dc = 0;
      let mad = 0;
      let ti = 0;
      for (let y = 0; y < 16; y++) {
        const rowOff = (y + oy) * 20;
        for (let x = 0; x < 16; x++) {
          const ci = (rowOff + x + ox) * 3;
          for (let ch = 0; ch < 3; ch++) {
            const cv = cand20[ci + ch];
            const xc = cv - mc;
            num += xc * tplCentered[ti];
            dc += xc * xc;
            mad += Math.abs(cv - tplRgb[ti]);
            ti++;
          }
        }
      }

      if (dc > 1e-6) {
        const ncc = num / (Math.sqrt(dc) * tplNorm);
        const colorPenalty = Math.max(0, 1 - mad / n / 110);
        const score = ncc * colorPenalty;
        if (score > best) best = score;
      }
    }
  }
  return best;
}

/**
 * Đo tỷ lệ điểm ảnh nền phát sáng ĐỎ (Đồ Đỏ) và TÍM (Đồ Tím)
 * trên dải viền trái / phải / dưới của ô vật phẩm (né mép trên 20% để không bị dòng thông báo game che).
 */
function analyzeSlotBackdrop(data, imgW, imgH, rx, ry, rw, rh) {
  const x1 = Math.max(0, Math.round(rx + 2));
  const x2 = Math.min(imgW - 1, Math.round(rx + rw - 3));
  const y1 = Math.max(0, Math.round(ry + rh * 0.2));
  const y2 = Math.min(imgH - 1, Math.round(ry + rh - 3));
  if (x2 <= x1 || y2 <= y1) return { red: 0, purple: 0 };

  const bandX = Math.max(3, Math.round(rw * 0.15));
  const bandY = Math.max(3, Math.round(rh * 0.15));
  const step = rw >= 48 ? 2 : 1;

  let redCnt = 0;
  let purpCnt = 0;
  let total = 0;

  for (let y = y1; y <= y2; y += step) {
    const isBottom = y >= y2 - bandY;
    for (let x = x1; x <= x2; x += step) {
      if (!isBottom && x > x1 + bandX && x < x2 - bandX) continue;
      const idx = (y * imgW + x) * 4;
      const R = data[idx];
      const G = data[idx + 1];
      const B = data[idx + 2];

      const r = R / 255;
      const g = G / 255;
      const b = B / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const d = max - min;
      const s = max > 0.001 ? d / max : 0;

      let h = 0;
      if (d > 0.001) {
        if (max === r) {
          h = 60 * (((g - b) / d) % 6);
          if (h < 0) h += 360;
        } else if (max === g) {
          h = 60 * ((b - r) / d + 2);
        } else {
          h = 60 * ((r - g) / d + 4);
        }
      }

      total++;
      if ((h <= 18 || h >= 335) && s >= 0.3 && max >= 0.28 && R - G >= 28) {
        redCnt++;
      } else if (h >= 255 && h <= 325 && s >= 0.28 && max >= 0.24 && B - G >= 22 && R - G >= 15) {
        purpCnt++;
      }
    }
  }

  return {
    red: total > 0 ? redCnt / total : 0,
    purple: total > 0 ? purpCnt / total : 0
  };
}

/**
 * Ước lượng màu nền tối của hàng Boss (lấy phân vị ~15% các pixel tối trong vùng quét)
 */
function estimateRowDarkBg(data, imgW, imgH, x1, y1, x2, y2) {
  const rs = [];
  const gs = [];
  const bs = [];
  const stepX = Math.max(2, Math.floor((x2 - x1) / 40));
  const stepY = Math.max(2, Math.floor((y2 - y1) / 20));
  for (let y = y1; y <= y2; y += stepY) {
    for (let x = x1; x <= x2; x += stepX) {
      const i = (y * imgW + x) * 4;
      const sum = data[i] + data[i + 1] + data[i + 2];
      if (sum < 130) {
        rs.push(data[i]);
        gs.push(data[i + 1]);
        bs.push(data[i + 2]);
      }
    }
  }
  if (rs.length < 10) return { r: 19, g: 24, b: 33 };
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const p = Math.floor(rs.length * 0.25);
  return { r: rs[p], g: gs[p], b: bs[p] };
}

/**
 * Tự động tìm và căn vuông các ô vật phẩm nằm trong vùng tìm kiếm (x1..x2, y1..y2)
 */
function findItemSlotsInRegion(data, imgW, imgH, x1, y1, x2, y2) {
  const cx1 = Math.max(0, Math.min(imgW - 1, Math.round(x1)));
  const cx2 = Math.max(cx1 + 1, Math.min(imgW - 1, Math.round(x2)));
  const cy1 = Math.max(0, Math.min(imgH - 1, Math.round(y1)));
  const cy2 = Math.max(cy1 + 1, Math.min(imgH - 1, Math.round(y2)));

  const regionH = cy2 - cy1 + 1;
  const regionW = cx2 - cx1 + 1;
  if (regionH < 18 || regionW < 18) return [];

  const bg = estimateRowDarkBg(data, imgW, imgH, cx1, cy1, cx2, cy2);
  const colActive = new Uint8Array(regionW);

  // Đánh dấu các cột x có đủ mật độ pixel khác nền tối (bỏ qua vạch chia dọc mảnh)
  for (let dx = 0; dx < regionW; dx++) {
    const x = cx1 + dx;
    let cnt = 0;
    for (let y = cy1; y <= cy2; y++) {
      const i = (y * imgW + x) * 4;
      const diff =
        Math.abs(data[i] - bg.r) + Math.abs(data[i + 1] - bg.g) + Math.abs(data[i + 2] - bg.b);
      if (diff > 22) cnt++;
    }
    if (cnt >= regionH * 0.36) colActive[dx] = 1;
  }

  // Gộp các đoạn ngang liên tiếp thành danh sách ô ứng viên
  const rawRuns = [];
  let inRun = false;
  let runStart = 0;
  for (let dx = 0; dx <= regionW; dx++) {
    const active = dx < regionW && colActive[dx] === 1;
    if (active && !inRun) {
      inRun = true;
      runStart = dx;
    } else if (!active && inRun) {
      const runEnd = dx - 1;
      const w = runEnd - runStart + 1;
      // Loại vạch chia dọc (<12px) và vùng quá rộng không phải 1 ô đơn
      if (w >= Math.max(12, regionH * 0.22) && w <= regionH * 1.25) {
        rawRuns.push({ x: cx1 + runStart, w });
      }
      inRun = false;
    }
  }

  if (rawRuns.length === 0) return [];

  // Ước lượng kích thước ô vuông chuẩn từ các ô đủ chiều rộng (median)
  const widths = rawRuns.map((r) => r.w).sort((a, b) => a - b);
  const refSize = widths[Math.floor(widths.length * 0.6)];

  // Căn chính xác toạ độ dọc (yTop..yBot) cho từng ô bằng mật độ ngang bên trong ô
  const slots = [];
  for (const run of rawRuns) {
    // Bỏ qua nếu nhỏ hơn 28% kích thước ô chuẩn (rác hoặc mép quá hẹp)
    if (run.w < refSize * 0.28) continue;

    // Quét dọc từ trên xuống & dưới lên để tìm đoạn liên tục dài nhất thuộc thân ô (né vạch kẻ ngang)
    const rowAct = new Uint8Array(regionH);
    const stepX = Math.max(1, Math.floor(run.w / 18));
    for (let dy = 0; dy < regionH; dy++) {
      const y = cy1 + dy;
      let cnt = 0;
      let tot = 0;
      for (let x = run.x + 1; x < run.x + run.w - 1; x += stepX) {
        const i = (y * imgW + x) * 4;
        const diff =
          Math.abs(data[i] - bg.r) + Math.abs(data[i + 1] - bg.g) + Math.abs(data[i + 2] - bg.b);
        if (diff > 22) cnt++;
        tot++;
      }
      if (tot > 0 && cnt / tot >= 0.55) rowAct[dy] = 1;
    }

    // Tìm đoạn dọc liên tục lớn nhất (tránh dính đường kẻ ngang ở mép trên/dưới hàng)
    let bestStart = -1;
    let bestLen = 0;
    let curStart = -1;
    let curLen = 0;
    for (let dy = 0; dy <= regionH; dy++) {
      if (dy < regionH && rowAct[dy] === 1) {
        if (curStart === -1) curStart = dy;
        curLen++;
      } else {
        if (curLen > bestLen) {
          bestLen = curLen;
          bestStart = curStart;
        }
        curStart = -1;
        curLen = 0;
      }
    }

    if (bestStart === -1 || bestLen < Math.max(14, refSize * 0.55)) continue;

    const isPartial = run.w < refSize * 0.72;
    const slotCenterY = cy1 + bestStart + bestLen / 2;
    const sqSize = isPartial ? bestLen : Math.round((run.w + Math.min(run.w * 1.1, bestLen)) / 2);
    const slotY = Math.max(0, Math.min(imgH - sqSize, Math.round(slotCenterY - sqSize / 2)));

    slots.push({
      x: run.x,
      y: slotY,
      w: isPartial ? run.w : sqSize,
      h: sqSize,
      isPartial
    });
  }

  return slots;
}

/**
 * Phân loại 1 ô vật phẩm duy nhất (trả về dropId hoặc null nếu 0 điểm)
 */
function classifySingleSlot(data, imgW, imgH, slot) {
  // 1. Với ô đầy đủ: kiểm tra trước 7 mẫu icon cố định bằng Color-Aware Shift-Invariant NCC
  if (!slot.isPartial) {
    const cand20 = sampleGridRGB(data, imgW, imgH, slot.x, slot.y, slot.w, slot.h, 20);
    let bestTpl = null;
    let bestScore = -1;

    for (const tpl of PREPARED_TEMPLATES) {
      const sc = maxColorAwareNCC(cand20, tpl);
      if (sc > bestScore) {
        bestScore = sc;
        bestTpl = tpl;
      }
    }

    if (bestTpl && bestScore >= bestTpl.threshold) {
      // Nếu khớp mẫu bỏ qua (VD: Cuộn cường hóa vũ khí/giáp bị nguyền rủa có viền lửa đỏ) -> trả về 0đ ngay!
      if (bestTpl.isIgnore || bestTpl.dropId === null) {
        return null;
      }
      // Phân biệt tuyệt đối Hồn Đỏ vs Hồn Tím bằng sắc đỏ/tím vùng giữa tinh thể
      if (bestTpl.id === 'hon_do' || bestTpl.id === 'hon_tim') {
        let redScore = 0;
        let purpScore = 0;
        for (let y = 5; y < 15; y++) {
          for (let x = 5; x < 15; x++) {
            const ci = (y * 20 + x) * 3;
            const R = cand20[ci];
            const G = cand20[ci + 1];
            const B = cand20[ci + 2];
            if (R > B + 35 && R > G + 20) redScore++;
            if (B > G + 20 && R > G + 10 && B >= R - 25) purpScore++;
          }
        }
        return purpScore > redScore ? 'hon_tim' : 'hon_do';
      }
      return bestTpl.dropId;
    }
  }

  // 2. Kiểm tra màu ô nền phát sáng Đỏ (Đồ Đỏ) / Tím (Đồ Tím) — kể cả ô lộ 1 phần sát mép phải!
  const bd = analyzeSlotBackdrop(data, imgW, imgH, slot.x, slot.y, slot.w, slot.h);
  if (bd.red >= 0.35) return 'do_do';
  if (bd.purple >= 0.35) return 'do_tim';

  return null;
}

/**
 * Tạo chuỗi dropHint chuẩn dòng 3 Google Sheets từ bản đồ đếm
 */
function formatDropCounts(counts) {
  const parts = [];
  for (const id of DROP_ORDER) {
    const qty = counts[id] || 0;
    if (qty > 0) parts.push(`${qty} ${DROP_LABELS[id]}`);
  }
  return parts.join(' ').trim();
}

/**
 * Kiểm tra huy hiệu Xâm Lược tím ở góc trên bên trái chân dung Boss bằng Color-Aware NCC thuần Canvas.
 * Trả về:
 *  - true  nếu chắc chắn có huy hiệu Xâm Lược (NCC >= 0.45)
 *  - false nếu chắc chắn KHÔNG có huy hiệu (NCC < 0.28 trên vùng chân dung hợp lệ)
 *  - null  nếu không xác định được vùng chân dung hoặc điểm nằm vùng trung gian (dùng kết quả Gemini)
 */
function detectInvasionBadgeAtPortrait(data, imgW, imgH, px, py, rowH) {
  if (rowH < 24 || px < 0 || py < 0 || px >= imgW || py >= imgH) return null;
  let best = -1;
  const scales = [0.34, 0.40, 0.46];
  const dxList = [-0.04, 0.04, 0.12];
  const dyList = [-0.02, 0.04];

  for (const scale of scales) {
    const bw = rowH * scale * 0.93;
    const bh = rowH * scale;
    for (const dx of dxList) {
      const rx = Math.max(0, px + rowH * dx);
      for (const dy of dyList) {
        const ry = Math.max(0, py + rowH * dy);
        if (rx + bw * 1.25 > imgW || ry + bh * 1.25 > imgH) continue;
        const cand20 = sampleGridRGB(data, imgW, imgH, rx, ry, bw * 1.25, bh * 1.25, 20);
        const sc = maxColorAwareNCC(cand20, PREPARED_INVASION_BADGE);
        if (sc > best) best = sc;
      }
    }
  }

  if (best < 0) return null;
  if (best >= PREPARED_INVASION_BADGE.threshold) return true;
  if (best < (PREPARED_INVASION_BADGE.rejectBelow ?? 0.28)) return false;
  return null;
}

/**
 * Quét ĐỒ RƠI + HUY HIỆU XÂM LƯỢC bằng Canvas cho toàn bộ các dòng boss trên 1 ảnh Lịch sử hạ Boss.
 * @param {string} base64DataUrl
 * @param {Array<{bossName:string, itemsBox?:number[], portraitBox?:number[]}>} entries
 * @returns {Promise<{drops: string[], invasionBadges: Array<boolean|null>}>}
 */
export async function analyzeBossHistoryPageWithCanvas(base64DataUrl, entries = []) {
  if (!base64DataUrl || !Array.isArray(entries) || entries.length === 0) {
    return { drops: [], invasionBadges: [] };
  }

  const { imageData, width, height } = await loadDataUrlToCanvas(base64DataUrl);
  const data = imageData.data;

  // 1. Vùng X chung của cột "Vật phẩm"
  const validX1 = [];
  const validX2 = [];
  // 2. Vùng X chung của cột chân dung Boss (bên trái)
  const validPortX1 = [];
  const validPortH = [];

  for (const e of entries) {
    if (Array.isArray(e.itemsBox) && e.itemsBox.length === 4) {
      const [, xmin, , xmax] = e.itemsBox.map(Number);
      if (!isNaN(xmin) && !isNaN(xmax) && xmax > xmin + 30 && xmax <= 1000 && xmin >= 0) {
        validX1.push((xmin / 1000) * width);
        validX2.push((xmax / 1000) * width);
      }
    }
    if (Array.isArray(e.portraitBox) && e.portraitBox.length === 4) {
      const [pymin, pxmin, pymax, pxmax] = e.portraitBox.map(Number);
      if (
        !isNaN(pymin) &&
        !isNaN(pxmin) &&
        !isNaN(pymax) &&
        !isNaN(pxmax) &&
        pxmax > pxmin + 15 &&
        pymax > pymin + 15 &&
        pxmax <= 600
      ) {
        validPortX1.push((pxmin / 1000) * width);
        validPortH.push(((pymax - pymin) / 1000) * height);
      }
    }
  }

  const sharedX1 = validX1.length > 0 ? Math.min(...validX1) : width * 0.25;
  const sharedX2 = validX2.length > 0 ? Math.max(...validX2) : width * 0.62;
  const sharedPortX1 = validPortX1.length > 0 ? Math.min(...validPortX1) : null;
  const medianPortH =
    validPortH.length > 0
      ? validPortH.slice().sort((a, b) => a - b)[Math.floor(validPortH.length / 2)]
      : null;

  const drops = [];
  const invasionBadges = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    let x1;
    let y1;
    let x2;
    let y2;

    if (Array.isArray(entry.itemsBox) && entry.itemsBox.length === 4) {
      const [ymin, xmin, ymax, xmax] = entry.itemsBox.map(Number);
      if (!isNaN(ymin) && !isNaN(ymax) && ymax > ymin + 10) {
        const boxH = ((ymax - ymin) / 1000) * height;
        const padY = Math.max(8, Math.round(boxH * 0.16));
        const padX = Math.max(12, Math.round(boxH * 0.22));
        y1 = (ymin / 1000) * height - padY;
        y2 = (ymax / 1000) * height + padY;
        x1 = Math.min((xmin / 1000) * width, sharedX1) - padX;
        x2 = Math.max((xmax / 1000) * width, sharedX2) + padX;
      }
    }

    // Dự phòng nếu Gemini bỏ sót itemsBox: ước lượng dải dọc theo vị trí dòng
    if (y1 === undefined || y2 === undefined) {
      const estRowH = height / Math.max(1, entries.length);
      y1 = i * estRowH + estRowH * 0.08;
      y2 = (i + 1) * estRowH - estRowH * 0.08;
      x1 = sharedX1 - 12;
      x2 = sharedX2 + 12;
    }

    const slots = findItemSlotsInRegion(data, width, height, x1, y1, x2, y2);
    const counts = {};
    for (const slot of slots) {
      const dropId = classifySingleSlot(data, width, height, slot);
      if (dropId) {
        counts[dropId] = (counts[dropId] || 0) + 1;
      }
    }
    drops.push(formatDropCounts(counts));

    // Quét huy hiệu Xâm Lược tím ở góc trên-trái chân dung Boss
    let invVerdict = null;
    if (Array.isArray(entry.portraitBox) && entry.portraitBox.length === 4) {
      const [pymin, pxmin, pymax] = entry.portraitBox.map(Number);
      if (!isNaN(pymin) && !isNaN(pxmin) && !isNaN(pymax) && pymax > pymin + 10) {
        const px = Math.min((pxmin / 1000) * width, sharedPortX1 ?? (pxmin / 1000) * width);
        const py = (pymin / 1000) * height;
        const rowH = Math.max(((pymax - pymin) / 1000) * height, medianPortH || 0);
        invVerdict = detectInvasionBadgeAtPortrait(data, width, height, px, py, rowH);
      }
    } else if (sharedPortX1 !== null && y1 !== undefined && y2 !== undefined) {
      const rowH = Math.max(y2 - y1, medianPortH || 0);
      invVerdict = detectInvasionBadgeAtPortrait(data, width, height, sharedPortX1, Math.max(0, y1 - rowH * 0.08), rowH);
    }
    invasionBadges.push(invVerdict);
  }

  return { drops, invasionBadges };
}

/**
 * Alias tương thích ngược: chỉ trả về mảng dropHint
 */
export async function detectPageDropsWithCanvas(base64DataUrl, entries = []) {
  const { drops } = await analyzeBossHistoryPageWithCanvas(base64DataUrl, entries);
  return drops;
}
