// Tự động đồng bộ từ apps-script/Code.gs để hỗ trợ nút Copy 1-click trong Extension
export const APPS_SCRIPT_CODE = `/**
 * @OnlyCurrentDoc
 *
 * L2M Boss Attendance - Google Apps Script Web App (v1.1)
 * Hỗ trợ cả 2 chế độ:
 *   1. Chấm trực tiếp vào dãy cột boss đã tạo sẵn trên Sheet (Hàng đợi cột chưa chấm)
 *   2. Tự tạo cột mới ở cuối bảng
 */

// ==================== CẤU HÌNH ====================
var SECRET_TOKEN = '';    // Có thể đặt mật khẩu riêng VD: 'clan2026' rồi nhập giống vậy trong Extension
var HEADER_ROW = 2;       // Dòng chứa Tên boss + Giờ (VD: Samuel\\n04:19)
var DROP_ROW = 3;         // Dòng chứa Boss drop + Hệ số (VD: 1 Đỏ x4, 1 Tím, x2)
var FIRST_MEMBER_ROW = 4; // Dòng bắt đầu danh sách thành viên (Cột A = STT, Cột B = Tên)
var FIRST_BOSS_COL = 3;   // Cột C là cột boss đầu tiên

function capQuyen() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Logger.log('Đã cấp quyền thành công cho bảng: ' + ss.getName());
}

// ==================== HTTP HANDLERS ====================
function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    verifyToken_(params.token);

    var action = params.action || 'init';
    if (action === 'init') {
      return jsonResponse_(handleInit_(params.sheetName || ''));
    }

    return jsonResponse_({ ok: false, error: 'Unknown GET action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    var raw = (e && e.postData && e.postData.contents) || '{}';
    var body = JSON.parse(raw);
    verifyToken_(body.token);

    var action = body.action || 'addBoss';
    if (action === 'addBoss') {
      return jsonResponse_(handleWriteBoss_(body, 'add'));
    }
    if (action === 'addBossHeadersBatch') {
      return jsonResponse_(handleAddBossHeadersBatch_(body));
    }
    if (action === 'fillColumn') {
      return jsonResponse_(handleWriteBoss_(body, 'fill'));
    }
    if (action === 'updateBoss') {
      return jsonResponse_(handleWriteBoss_(body, 'update'));
    }
    if (action === 'deleteBoss') {
      return jsonResponse_(handleDeleteBoss_(body));
    }

    return jsonResponse_({ ok: false, error: 'Unknown POST action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {}
  }
}

// ==================== CORE HANDLERS ====================
function handleInit_(requestedSheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var allSheets = ss.getSheets();
  var sheetNames = allSheets.map(function (s) {
    return s.getName();
  });

  var sheet = requestedSheetName ? ss.getSheetByName(requestedSheetName) : null;
  if (!sheet) {
    sheet = ss.getActiveSheet() || allSheets[0];
  }

  var members = readMembers_(sheet);
  var allColumns = readAllBossColumns_(sheet, members);
  // Lịch sử gần đây lấy các cột đã có người chấm (tối đa 30 cột mới nhất)
  var recentColumns = allColumns
    .filter(function (c) {
      return c.filledCount > 0;
    })
    .slice(-30)
    .reverse();

  return {
    ok: true,
    spreadsheetName: ss.getName(),
    sheets: sheetNames,
    activeSheet: sheet.getName(),
    members: members,
    sheetColumns: allColumns,
    recentColumns: recentColumns
  };
}

/**
 * mode:
 * - 'add': tạo cột mới ở cuối bảng
 * - 'fill': điền điểm vào cột đã tạo sẵn (giữ nguyên tiêu đề & màu chữ dòng 2 nếu preserveHeader = true)
 * - 'update': cập nhật toàn bộ cột (dòng 2, dòng 3 và điểm)
 */
function handleWriteBoss_(body, mode) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = body.sheetName ? ss.getSheetByName(body.sheetName) : ss.getActiveSheet();
  if (!sheet) {
    throw new Error('Không tìm thấy tab "' + body.sheetName + '"');
  }

  var targetCol;
  var autoMatchedExisting = false;
  if (mode === 'fill' || mode === 'update') {
    targetCol = Number(body.colIndex);
    if (!targetCol || targetCol < FIRST_BOSS_COL) {
      throw new Error('Số cột cần ghi không hợp lệ.');
    }
  } else {
    // Nếu đang ở chế độ 'add' nhưng trên Sheet đã có sẵn 1 cột TRỐNG ĐIỂM khớp đúng Tên boss + Giờ (VD: BF Stone 11:58)
    // thì tự động điền vào cột đó thay vì tạo cột trùng ở kế bên!
    var matchedCol = findMatchingUnfilledColumn_(sheet, body.bossTitle, body.time);
    if (matchedCol !== -1) {
      targetCol = matchedCol;
      autoMatchedExisting = true;
    } else {
      targetCol = findNextBossColumn_(sheet);
    }
  }

  if (targetCol > sheet.getMaxColumns()) {
    sheet.insertColumnsAfter(
      sheet.getMaxColumns(),
      Math.max(20, targetCol - sheet.getMaxColumns() + 10)
    );
  }

  var validMembers = readMembers_(sheet);
  var memberBlocks = groupContiguousRows_(
    validMembers.map(function (m) {
      return m.row;
    })
  );
  var preserveHeader = (mode === 'fill' && body.preserveHeader !== false) || autoMatchedExisting;

  // Khi điền vào cột đã tạo sẵn, kế thừa màu chữ sẵn có của dòng 2 nếu người dùng đã tô màu trước
  var headerCell = sheet.getRange(HEADER_ROW, targetCol);
  var existingHeaderColor = '';
  if (preserveHeader) {
    existingHeaderColor = String(headerCell.getFontColor() || '').trim();
  }
  var fontColor =
    existingHeaderColor && existingHeaderColor !== ''
      ? existingHeaderColor
      : body.fontColor || '#000000';

  if (!preserveHeader) {
    var headerText = (body.bossTitle || 'Boss') + (body.time ? '\\n' + body.time : '');
    headerCell
      .setValue(headerText)
      .setFontColor(fontColor)
      .setFontWeight('bold')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle')
      .setWrap(true);
  }

  // Dòng 3 (Boss drop): luôn cập nhật nếu mode != fill, hoặc nếu người dùng đã chỉnh sửa dropNote
  var dropCell = sheet.getRange(DROP_ROW, targetCol);
  var existingDropText = String(dropCell.getValue() || '').trim();
  var newDropText = String(body.dropNote || '').trim();
  if (!preserveHeader || (newDropText !== '' && newDropText !== existingDropText)) {
    dropCell
      .setValue(newDropText)
      .setFontColor(fontColor)
      .setFontWeight(newDropText ? 'bold' : 'normal')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
  }

  // Lập map điểm theo số dòng để ghi theo từng khối thành viên liền kề (KHÔNG đè dòng tiêu đề "Cột 2 / Cột 55" của bảng phụ!)
  var entries = Array.isArray(body.entries) ? body.entries : [];
  var entryScoreByRow = {};
  for (var i = 0; i < entries.length; i++) {
    entryScoreByRow[Number(entries[i].row)] = Number(entries[i].score);
  }

  var writtenCount = 0;
  for (var b = 0; b < memberBlocks.length; b++) {
    var blk = memberBlocks[b];
    var values = [];
    var colors = [];
    var weights = [];

    for (var rowNum = blk.start; rowNum <= blk.end; rowNum++) {
      if (entryScoreByRow.hasOwnProperty(rowNum)) {
        values.push([entryScoreByRow[rowNum]]);
        colors.push([fontColor]);
        weights.push([fontColor.toLowerCase() !== '#000000' ? 'bold' : 'normal']);
        writtenCount++;
      } else {
        values.push(['']);
        colors.push([fontColor]);
        weights.push(['normal']);
      }
    }

    var scoreRange = sheet.getRange(blk.start, targetCol, blk.end - blk.start + 1, 1);
    scoreRange
      .setValues(values)
      .setFontColors(colors)
      .setFontWeights(weights)
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
  }

  if (mode === 'add') {
    try {
      sheet.setColumnWidth(targetCol, 56);
    } catch (_) {}
  }

  return {
    ok: true,
    colIndex: targetCol,
    colLetter: columnToLetter_(targetCol),
    writtenCount: writtenCount
  };
}

function groupContiguousRows_(rows) {
  if (!rows || rows.length === 0) return [];
  var sorted = rows.slice().sort(function (a, b) {
    return a - b;
  });
  var blocks = [];
  var start = sorted[0];
  var prev = sorted[0];
  for (var i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      blocks.push({ start: start, end: prev });
      start = sorted[i];
      prev = sorted[i];
    }
  }
  blocks.push({ start: start, end: prev });
  return blocks;
}

function handleDeleteBoss_(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = body.sheetName ? ss.getSheetByName(body.sheetName) : ss.getActiveSheet();
  if (!sheet) throw new Error('Không tìm thấy tab "' + body.sheetName + '"');

  var colIndex = Number(body.colIndex);
  if (!colIndex || colIndex < FIRST_BOSS_COL) {
    throw new Error('Cột cần xóa không hợp lệ.');
  }

  if (!body.scoresOnly) {
    sheet.getRange(HEADER_ROW, colIndex, DROP_ROW - HEADER_ROW + 1, 1).clearContent();
  }
  var validMembers = readMembers_(sheet);
  var memberBlocks = groupContiguousRows_(
    validMembers.map(function (m) {
      return m.row;
    })
  );
  for (var b = 0; b < memberBlocks.length; b++) {
    var blk = memberBlocks[b];
    sheet.getRange(blk.start, colIndex, blk.end - blk.start + 1, 1).clearContent();
  }

  return {
    ok: true,
    colIndex: colIndex,
    colLetter: columnToLetter_(colIndex)
  };
}

/**
 * Tạo hàng loạt cột Boss (chỉ ghi dòng 2 tiêu đề + dòng 3 Boss drop + định dạng màu/căn lề)
 * trong 1 lần gọi duy nhất — siêu nhanh cho 20-30 cột!
 */
function handleAddBossHeadersBatch_(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = body.sheetName ? ss.getSheetByName(body.sheetName) : ss.getActiveSheet();
  if (!sheet) throw new Error('Không tìm thấy tab "' + body.sheetName + '"');

  var columns = Array.isArray(body.columns) ? body.columns : [];
  if (columns.length === 0) {
    throw new Error('Danh sách cột cần tạo đang trống.');
  }

  // Tìm vị trí cột trống tiếp theo & kiểm tra xem có cột Tổng bên phải không
  var maxCol = Math.max(FIRST_BOSS_COL, sheet.getLastColumn());
  var headerVals = sheet
    .getRange(HEADER_ROW, FIRST_BOSS_COL, 1, maxCol - FIRST_BOSS_COL + 1)
    .getValues()[0];

  var lastOccupiedCol = FIRST_BOSS_COL - 1;
  var summaryCol = -1;
  for (var i = 0; i < headerVals.length; i++) {
    var text = String(headerVals[i] || '').trim();
    if (!text) continue;
    if (/^(tổng|total|sum|tổng điểm)/i.test(text)) {
      summaryCol = FIRST_BOSS_COL + i;
      break;
    }
    lastOccupiedCol = FIRST_BOSS_COL + i;
  }

  var startCol = lastOccupiedCol + 1;
  var count = columns.length;

  if (summaryCol !== -1) {
    var freeSlots = summaryCol - startCol;
    if (freeSlots < count) {
      sheet.insertColumnsBefore(summaryCol, count - Math.max(0, freeSlots));
    }
  } else {
    var neededLastCol = startCol + count - 1;
    if (neededLastCol > sheet.getMaxColumns()) {
      sheet.insertColumnsAfter(
        sheet.getMaxColumns(),
        Math.max(20, neededLastCol - sheet.getMaxColumns() + 10)
      );
    }
  }

  var row2Values = [];
  var row2Colors = [];
  var row2Weights = [];
  var row3Values = [];
  var row3Colors = [];
  var row3Weights = [];

  for (var k = 0; k < count; k++) {
    var item = columns[k] || {};
    var title = String(item.bossTitle || 'Boss').trim();
    var time = String(item.time || '').trim();
    var dropNote = String(item.dropNote || '').trim();
    var color = String(item.fontColor || '#000000').trim() || '#000000';

    row2Values.push(title + (time ? '\\n' + time : ''));
    row2Colors.push(color);
    row2Weights.push('bold');

    row3Values.push(dropNote);
    row3Colors.push(color);
    row3Weights.push(dropNote ? 'bold' : 'normal');
  }

  sheet
    .getRange(HEADER_ROW, startCol, 1, count)
    .setValues([row2Values])
    .setFontColors([row2Colors])
    .setFontWeights([row2Weights])
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);

  sheet
    .getRange(DROP_ROW, startCol, 1, count)
    .setValues([row3Values])
    .setFontColors([row3Colors])
    .setFontWeights([row3Weights])
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');

  try {
    sheet.setColumnWidths(startCol, count, 56);
  } catch (_) {}

  var endCol = startCol + count - 1;
  return {
    ok: true,
    createdCount: count,
    startCol: startCol,
    startColLetter: columnToLetter_(startCol),
    endCol: endCol,
    endColLetter: columnToLetter_(endCol)
  };
}

// ==================== HELPERS ====================
function verifyToken_(token) {
  if (SECRET_TOKEN && String(token || '') !== String(SECRET_TOKEN)) {
    throw new Error('Sai mã bảo mật (SECRET_TOKEN).');
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getLastMemberRow_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < FIRST_MEMBER_ROW) return FIRST_MEMBER_ROW;
  var colB = sheet.getRange(FIRST_MEMBER_ROW, 2, lastRow - FIRST_MEMBER_ROW + 1, 1).getValues();
  for (var i = colB.length - 1; i >= 0; i--) {
    if (String(colB[i][0] || '').trim() !== '') {
      return FIRST_MEMBER_ROW + i;
    }
  }
  return FIRST_MEMBER_ROW;
}

function isIgnoredHeaderText_(text) {
  var t = String(text || '').trim();
  if (!t) return true;
  return /^(cột\\s*\\d+|column\\s*\\d+|tên\\s*\\/?\\s*boss|boss\\s*drop|tổng(\\s*điểm)?|total|sum|stt|họ\\s*tên|thành\\s*viên)$/i.test(t);
}

function readMembers_(sheet) {
  var lastRow = getLastMemberRow_(sheet);
  if (lastRow < FIRST_MEMBER_ROW) return [];

  var numRows = lastRow - FIRST_MEMBER_ROW + 1;
  var values = sheet.getRange(FIRST_MEMBER_ROW, 1, numRows, 2).getValues();
  var fontColors = sheet.getRange(FIRST_MEMBER_ROW, 2, numRows, 1).getFontColors();
  var members = [];

  for (var i = 0; i < numRows; i++) {
    var sttRaw = values[i][0];
    var sttText = String(sttRaw || '').trim();
    var name = String(values[i][1] || '').trim();
    if (!name) continue;
    // Bỏ qua dòng tiêu đề của các Google Table phụ bên dưới (VD: "Cột 1" | "Cột 2") hoặc dòng Tổng
    if (isIgnoredHeaderText_(name) || isIgnoredHeaderText_(sttText)) continue;

    var actualRow = FIRST_MEMBER_ROW + i;
    var sttNum = Number(sttRaw);
    var colorHex = String(fontColors[i][0] || '').toLowerCase();
    var isBlueFont = isBlueColor_(colorHex);
    // Chỉ tính Top 5 cho 5 dòng đầu của bảng chính (dòng 4..8) hoặc tên được tô chữ xanh dương
    var isTop5 = isBlueFont || (actualRow >= FIRST_MEMBER_ROW && actualRow < FIRST_MEMBER_ROW + 5);

    members.push({
      row: actualRow,
      stt: isNaN(sttNum) || sttRaw === '' ? '' : sttNum,
      name: name,
      isTop5: isTop5
    });
  }

  return members;
}

function isBlueColor_(hex) {
  if (!hex || hex.charAt(0) !== '#' || hex.length !== 7) return false;
  var r = parseInt(hex.slice(1, 3), 16);
  var g = parseInt(hex.slice(3, 5), 16);
  var b = parseInt(hex.slice(5, 7), 16);
  return b >= 140 && b > r + 50 && b > g + 20;
}

function findMatchingUnfilledColumn_(sheet, bossTitle, timeStr) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < FIRST_BOSS_COL || !bossTitle) return -1;

  var wantTitle = normalizeSimple_(bossTitle);
  var wantTime = String(timeStr || '').replace(/[;.]/g, ':').trim();
  var members = readMembers_(sheet);
  var memberRowMap = {};
  var lastMemberRow = FIRST_MEMBER_ROW;
  for (var m = 0; m < members.length; m++) {
    memberRowMap[members[m].row] = true;
    if (members[m].row > lastMemberRow) lastMemberRow = members[m].row;
  }

  var totalCols = lastCol - FIRST_BOSS_COL + 1;
  var totalRows = Math.max(FIRST_MEMBER_ROW, lastMemberRow) - HEADER_ROW + 1;
  var grid = sheet.getRange(HEADER_ROW, FIRST_BOSS_COL, totalRows, totalCols).getValues();
  var memberStartIdx = FIRST_MEMBER_ROW - HEADER_ROW;

  for (var c = 0; c < totalCols; c++) {
    var rawHeader = String(grid[0][c] || '').trim();
    if (!rawHeader) continue;

    var colTitle = rawHeader;
    var colTime = '';
    var tm = rawHeader.match(/(\\d{1,2}[:;.]\\d{2})\\s*$/);
    if (tm) {
      colTime = tm[1].replace(/[;.]/g, ':');
      colTitle = rawHeader.slice(0, tm.index).trim();
    } else {
      var lines = rawHeader.split(/\\r?\\n/);
      colTitle = (lines[0] || '').trim();
      colTime = (lines[1] || '').trim().replace(/[;.]/g, ':');
    }

    var normColTitle = normalizeSimple_(colTitle);
    var titleMatches =
      normColTitle === wantTitle ||
      (normColTitle.length >= 3 && wantTitle.indexOf(normColTitle) !== -1) ||
      (wantTitle.length >= 3 && normColTitle.indexOf(wantTitle) !== -1);

    if (!titleMatches) continue;
    if (wantTime && colTime && colTime !== wantTime) continue;

    // Chỉ kiểm tra điểm trên các dòng thành viên hợp lệ (bỏ qua dòng tiêu đề "Cột 2 / Cột 55" của bảng phụ)
    var hasScore = false;
    for (var r = memberStartIdx; r < grid.length; r++) {
      var rowNum = HEADER_ROW + r;
      if (!memberRowMap[rowNum]) continue;
      var v = grid[r][c];
      if (v !== '' && v !== null && v !== undefined && !isNaN(Number(v))) {
        hasScore = true;
        break;
      }
    }
    if (!hasScore) {
      return FIRST_BOSS_COL + c;
    }
  }
  return -1;
}

function normalizeSimple_(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\\s+/g, '')
    .trim();
}

function findNextBossColumn_(sheet) {
  var maxCol = Math.max(FIRST_BOSS_COL, sheet.getLastColumn());
  var headerVals = sheet
    .getRange(HEADER_ROW, FIRST_BOSS_COL, 1, maxCol - FIRST_BOSS_COL + 1)
    .getValues()[0];

  var lastOccupiedCol = FIRST_BOSS_COL - 1;
  var summaryCol = -1;

  for (var i = 0; i < headerVals.length; i++) {
    var text = String(headerVals[i] || '').trim();
    if (!text) continue;
    if (/^(tổng|total|sum|tổng điểm)/i.test(text)) {
      summaryCol = FIRST_BOSS_COL + i;
      break;
    }
    lastOccupiedCol = FIRST_BOSS_COL + i;
  }

  var targetCol = lastOccupiedCol + 1;
  if (summaryCol !== -1 && targetCol >= summaryCol) {
    sheet.insertColumnBefore(summaryCol);
    return summaryCol;
  }

  return targetCol;
}

/**
 * Đọc TOÀN BỘ các cột boss đang có trên sheet (1 lần đọc ma trận cực nhanh!)
 * Trả về thông tin từng cột: đã chấm bao nhiêu người, chưa chấm hay đã chấm.
 */
function readAllBossColumns_(sheet, members) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < FIRST_BOSS_COL) return [];

  var memberRowMap = {};
  var maxMemberRow = FIRST_MEMBER_ROW;
  for (var m = 0; m < members.length; m++) {
    memberRowMap[members[m].row] = true;
    if (members[m].row > maxMemberRow) maxMemberRow = members[m].row;
  }

  var totalCols = lastCol - FIRST_BOSS_COL + 1;
  var totalRows = Math.max(DROP_ROW, maxMemberRow) - HEADER_ROW + 1;

  // Đọc 1 lần toàn bộ vùng từ dòng 2 đến dòng cuối thành viên (chỉ tốn ~50ms dù có 150 cột!)
  var grid = sheet.getRange(HEADER_ROW, FIRST_BOSS_COL, totalRows, totalCols).getValues();
  var headerColors = sheet.getRange(HEADER_ROW, FIRST_BOSS_COL, 1, totalCols).getFontColors()[0];
  var results = [];

  for (var c = 0; c < totalCols; c++) {
    var rawHeader = String(grid[0][c] || '').trim();
    if (!rawHeader) continue;
    if (/^(tổng|total|sum|tổng điểm)/i.test(rawHeader)) break;

    var dropNote = String(grid[DROP_ROW - HEADER_ROW][c] || '').trim();

    var bossTitle = rawHeader;
    var time = '';
    var timeMatch = rawHeader.match(/(\\d{1,2}[:;.]\\d{2})\\s*$/);
    if (timeMatch) {
      time = timeMatch[1].replace(/[;.]/g, ':');
      bossTitle = rawHeader.slice(0, timeMatch.index).trim();
    } else {
      var lines = rawHeader.split(/\\r?\\n/);
      bossTitle = (lines[0] || '').trim();
      time = (lines[1] || '').trim().replace(/[;.]/g, ':');
    }

    var memberRows = [];
    var sampleScore = '';
    var memberStartIdx = FIRST_MEMBER_ROW - HEADER_ROW;
    for (var r = memberStartIdx; r < grid.length; r++) {
      var actualRow = HEADER_ROW + r;
      if (!memberRowMap[actualRow]) continue; // Bỏ qua dòng tiêu đề bảng phụ ("Cột 2 / Cột 55")
      var val = grid[r][c];
      if (val !== '' && val !== null && val !== undefined && !isNaN(Number(val))) {
        memberRows.push(actualRow);
        if (sampleScore === '') sampleScore = val;
      }
    }

    results.push({
      colIndex: FIRST_BOSS_COL + c,
      colLetter: columnToLetter_(FIRST_BOSS_COL + c),
      bossTitle: bossTitle,
      time: time,
      dropNote: dropNote,
      headerColor: headerColors[c] || '#000000',
      filledCount: memberRows.length,
      memberRows: memberRows,
      sampleScore: sampleScore
    });
  }

  return results;
}

function columnToLetter_(col) {
  var letter = '';
  var temp = col;
  while (temp > 0) {
    var mod = (temp - 1) % 26;
    letter = String.fromCharCode(65 + mod) + letter;
    temp = Math.floor((temp - mod) / 26);
  }
  return letter;
}
`;
