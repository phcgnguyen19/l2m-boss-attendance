import { DEFAULT_BOSSES, DROP_TYPES, TIER_META } from './data/bosses.js?v=2.8.1';
import { APPS_SCRIPT_CODE } from './data/apps-script-template.js?v=2.8.1';
import {
  DEFAULT_CLAN_RULES,
  calculateBossScore,
  evaluateWhiteToolBossRule,
  getDropPointValue,
  getMemberFinalScore,
  isInvasionSchedule,
  isNightWindow,
  parseRow3DropNote,
  parseTimeStr
} from './utils/scoring.js?v=2.8.1';
import {
  matchBossByName,
  matchNamesToRoster,
  normalizeForOCR,
  stripAccents
} from './utils/fuzzy.js?v=2.8.1';
import {
  fetchAvailableGeminiModels,
  scanBossHistoryWithGemini,
  scanScreenshotsWithGemini
} from './utils/ocr.js?v=2.8.1';
import { analyzeBossHistoryPageWithCanvas } from './utils/drop-detector.js?v=2.8.1';

// ==================== RARITY DROP PILL PALETTE ====================
const DROP_PILL_STYLE = {
  hon_do: { activeBg: '#ef4444', softBg: 'rgba(239,68,68,0.08)', softBorder: 'rgba(239,68,68,0.26)', lightText: '#dc2626', darkText: '#fca5a5' },
  do_do: { activeBg: '#dc2626', softBg: 'rgba(220,38,38,0.09)', softBorder: 'rgba(220,38,38,0.3)', lightText: '#b91c1c', darkText: '#fecaca' },
  hon_tim: { activeBg: '#9333ea', softBg: 'rgba(147,51,234,0.08)', softBorder: 'rgba(147,51,234,0.28)', lightText: '#7e22ce', darkText: '#e9d5ff' },
  manh_ct: { activeBg: '#a855f7', softBg: 'rgba(168,85,247,0.08)', softBorder: 'rgba(168,85,247,0.28)', lightText: '#7e22ce', darkText: '#ddd6fe' },
  do_tim: { activeBg: '#7c3aed', softBg: 'rgba(124,58,237,0.1)', softBorder: 'rgba(124,58,237,0.34)', lightText: '#6d28d9', darkText: '#f3e8ff' }
};

const TIER_MOOD = {
  orange: { accent: '#8b5cf6', lightTint: 'linear-gradient(135deg, rgba(139,92,246,0.10), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(139,92,246,0.20), rgba(18,21,30,0.96))', tagBg: 'rgba(139,92,246,0.14)', lightTag: '#7c3aed', darkTag: '#d8b4fe' },
  purple: { accent: '#9333ea', lightTint: 'linear-gradient(135deg, rgba(147,51,234,0.09), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(147,51,234,0.19), rgba(18,21,30,0.96))', tagBg: 'rgba(147,51,234,0.14)', lightTag: '#7e22ce', darkTag: '#e9d5ff' },
  red: { accent: '#dc2626', lightTint: 'linear-gradient(135deg, rgba(220,38,38,0.08), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(220,38,38,0.17), rgba(18,21,30,0.96))', tagBg: 'rgba(220,38,38,0.13)', lightTag: '#b91c1c', darkTag: '#fca5a5' },
  pink: { accent: '#ec4899', lightTint: 'linear-gradient(135deg, rgba(236,72,153,0.08), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(236,72,153,0.17), rgba(18,21,30,0.96))', tagBg: 'rgba(236,72,153,0.13)', lightTag: '#be185d', darkTag: '#fbcfe8' },
  elemental: { accent: '#ea580c', lightTint: 'linear-gradient(135deg, rgba(234,88,12,0.09), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(234,88,12,0.18), rgba(18,21,30,0.96))', tagBg: 'rgba(234,88,12,0.14)', lightTag: '#c2410c', darkTag: '#fdba74' },
  toi: { accent: '#d97706', lightTint: 'linear-gradient(135deg, rgba(217,119,6,0.10), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(217,119,6,0.20), rgba(18,21,30,0.96))', tagBg: 'rgba(217,119,6,0.15)', lightTag: '#b45309', darkTag: '#fcd34d' },
  blue_3: { accent: '#2563eb', lightTint: 'linear-gradient(135deg, rgba(37,99,235,0.08), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(37,99,235,0.16), rgba(18,21,30,0.96))', tagBg: 'rgba(37,99,235,0.13)', lightTag: '#1d4ed8', darkTag: '#93c5fd' },
  blue_mid: { accent: '#16a34a', lightTint: 'linear-gradient(135deg, rgba(22,163,74,0.08), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(22,163,74,0.16), rgba(18,21,30,0.96))', tagBg: 'rgba(22,163,74,0.13)', lightTag: '#15803d', darkTag: '#86efac' },
  green_1: { accent: '#0d9488', lightTint: 'linear-gradient(135deg, rgba(13,148,136,0.08), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(13,148,136,0.16), rgba(18,21,30,0.96))', tagBg: 'rgba(13,148,136,0.13)', lightTag: '#0f766e', darkTag: '#5eead4' },
  blue_small: { accent: '#6366f1', lightTint: 'linear-gradient(135deg, rgba(99,102,241,0.07), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(99,102,241,0.15), rgba(18,21,30,0.96))', tagBg: 'rgba(99,102,241,0.12)', lightTag: '#4f46e5', darkTag: '#c7d2fe' },
  night: { accent: '#f59e0b', lightTint: 'linear-gradient(135deg, rgba(245,158,11,0.10), rgba(248,250,252,0.96))', darkTint: 'linear-gradient(135deg, rgba(245,158,11,0.18), rgba(18,21,30,0.96))', tagBg: 'rgba(245,158,11,0.15)', lightTag: '#b45309', darkTag: '#fde68a' }
};

const APP_VERSION = '2.8.1';
const RULES_SCHEMA_VERSION = 's2_2026_12';
const REMOTE_VERSION_URL = 'https://phcgnguyen19.github.io/l2m-boss-attendance/version.json';
const LIVE_WEB_APP_URL = 'https://phcgnguyen19.github.io/l2m-boss-attendance/';
const WEB_STORAGE_PREFIX = 'l2m_ba_v2_';

function hasChromeStorage() {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);
}

async function appStorageGet(keys) {
  if (hasChromeStorage()) {
    return chrome.storage.local.get(keys);
  }
  const result = {};
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(WEB_STORAGE_PREFIX + key);
      if (raw !== null) result[key] = JSON.parse(raw);
    } catch (_) {}
  }
  return result;
}

async function appStorageSet(partial) {
  if (hasChromeStorage()) {
    return chrome.storage.local.set(partial);
  }
  for (const [key, val] of Object.entries(partial || {})) {
    try {
      if (val === undefined) localStorage.removeItem(WEB_STORAGE_PREFIX + key);
      else localStorage.setItem(WEB_STORAGE_PREFIX + key, JSON.stringify(val));
    } catch (_) {}
  }
}

const DEFAULT_SHEET_STYLE = {
  boldHeader: true,
  boldDrop: true,
  boldScores: false,
  colorScores: false,
  top5Mark: 'text_top', // 'text_top' | 'red_border' | 'bg_fill' | 'none'
  top5BgColor: '#fce5cd',
  fontSize: null
};

// ==================== STATE ====================
const state = {
  theme: 'light', // 'light' | 'dark'
  scriptUrl: '',
  secretToken: '',
  geminiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  clanRules: structuredClone(DEFAULT_CLAN_RULES),
  sheetStyle: structuredClone(DEFAULT_SHEET_STYLE),
  selectedSheet: '',
  sheets: [],
  sheetColumns: [],
  workMode: 'new', // 'queue' | 'new'
  activeQueueColIndex: null,
  bosses: structuredClone(DEFAULT_BOSSES),
  members: [],
  presets: [],
  history: [],
  recentBossIds: [],

  selectedBossId: null,
  dayMode: 'normal', // 'normal' | 'xl_enemy' | 'maintenance'
  maintOpenTime: '08:00',
  invasionEnemy: false,
  dropCounts: {},
  selectedMemberRows: new Set(),
  malruk500kRows: new Set(),
  lastSubmittedRows: [],
  selectedOnlyFilter: false,
  rulesSubTab: 'bosses',
  bossTierFilter: 'all',
  editingBossId: null,
  ocrAliases: {}, // { [normKey]: { raw, memberName } }
  ocrAudit: {
    rawSeen: new Set(),
    matchedRows: new Set(),
    learnedHits: 0,
    dismissedCount: 0,
    overlapMergedCount: 0
  },
  ocrUncertain: [],
  ocrScanCount: 0,
  ocrAppendMode: false,
  editingEntry: null,
  activeTab: 'checkin',
  batchItems: [],
  batchEdges: [],
  batchHideUnchecked: false,
  batchParticipantHints: {}, // { [key]: number } lưu số Tham gia (N) từ ảnh Lịch sử để đối chiếu ở Tab 2
  isBatchSubmitting: false,
  historyFilter: 'unfilled',
  lastSyncTs: 0,
  dropdownIndex: -1,
  isSubmitting: false
};

// ==================== DOM REFS ====================
const $ = (id) => document.getElementById(id);

const dom = {
  toast: $('toast'),
  onboardingScreen: $('onboardingScreen'),
  mainWorkspace: $('mainWorkspace'),
  webUpdateBanner: $('webUpdateBanner'),
  webUpdateText: $('webUpdateText'),
  btnApplyWebUpdate: $('btnApplyWebUpdate'),
  versionCard: $('versionCard'),
  appVersionBadge: $('appVersionBadge'),
  appModePill: $('appModePill'),
  appUpdateStatus: $('appUpdateStatus'),
  appUpdateNotes: $('appUpdateNotes'),
  btnCheckUpdate: $('btnCheckUpdate'),
  btnForceUpdate: $('btnForceUpdate'),

  // Onboarding
  btnOnbTheme: $('btnOnbTheme'),
  btnOnbCopyGs: $('btnOnbCopyGs'),
  onbScriptUrl: $('onbScriptUrl'),
  onbSecretToken: $('onbSecretToken'),
  onbGeminiKey: $('onbGeminiKey'),
  onbImportJson: $('onbImportJson'),
  btnOnbConnect: $('btnOnbConnect'),
  btnOnbDemo: $('btnOnbDemo'),

  // Header
  connDot: $('connDot'),
  sheetSelect: $('sheetSelect'),
  btnSyncSheet: $('btnSyncSheet'),
  btnInvasionToggle: $('btnInvasionToggle'),
  invasionLabel: $('invasionLabel'),
  btnOpenGuide: $('btnOpenGuide'),
  btnThemeToggle: $('btnThemeToggle'),
  segIndicator: $('segIndicator'),
  navPendingBadge: $('navPendingBadge'),

  // Quick Guide Modal
  quickGuideModal: $('quickGuideModal'),
  btnCloseGuide: $('btnCloseGuide'),
  btnGuideOnboarding: $('btnGuideOnboarding'),
  btnGuideOk: $('btnGuideOk'),

  // Checkin — Boss Strip
  editModeBanner: $('editModeBanner'),
  editColLabel: $('editColLabel'),
  btnCancelEdit: $('btnCancelEdit'),
  dupWarningBanner: $('dupWarningBanner'),
  dupWarningText: $('dupWarningText'),

  bossMoodStrip: $('bossMoodStrip'),
  queueNavRow: $('queueNavRow'),
  btnQueuePrev: $('btnQueuePrev'),
  queueColumnSelect: $('queueColumnSelect'),
  btnQueueNext: $('btnQueueNext'),
  btnQueueNextUnfilled: $('btnQueueNextUnfilled'),
  btnModeNew: $('btnModeNew'),

  newBossSearchRow: $('newBossSearchRow'),
  bossSearchInput: $('bossSearchInput'),
  bossDropdown: $('bossDropdown'),
  btnModeQueue: $('btnModeQueue'),

  bossTierBadge: $('bossTierBadge'),
  bossClockDisplay: $('bossClockDisplay'),
  previewRow3Text: $('previewRow3Text'),
  top5RequiredBadge: $('top5RequiredBadge'),
  previewRegularScore: $('previewRegularScore'),
  previewSpecialScores: $('previewSpecialScores'),
  btnToggleBossDrawer: $('btnToggleBossDrawer'),
  bossAlertBanner: $('bossAlertBanner'),
  bossAlertText: $('bossAlertText'),

  top5SpecialToggleWrap: $('top5SpecialToggleWrap'),
  chkUseTop5Special: $('chkUseTop5Special'),
  top5SpecialVal: $('top5SpecialVal'),

  bossAdvancedDrawer: $('bossAdvancedDrawer'),
  recentBossChips: $('recentBossChips'),
  bossTimeInput: $('bossTimeInput'),
  btnNowTime: $('btnNowTime'),
  multOverrideSelect: $('multOverrideSelect'),
  bossDateInput: $('bossDateInput'),
  extraDropInput: $('extraDropInput'),
  manualBaseInput: $('manualBaseInput'),
  selectedBossNote: $('selectedBossNote'),

  // Drops & OCR
  dropGrid: $('dropGrid'),
  btnClearDrops: $('btnClearDrops'),
  ocrDropzone: $('ocrDropzone'),
  ocrStatusText: $('ocrStatusText'),
  btnOcrMode: $('btnOcrMode'),
  ocrFileInput: $('ocrFileInput'),
  ocrSummaryBar: $('ocrSummaryBar'),
  ocrUncertainBox: $('ocrUncertainBox'),

  // Roster
  selectedCount: $('selectedCount'),
  totalMemberCount: $('totalMemberCount'),
  participantCompareBadge: $('participantCompareBadge'),
  btnCopyPrev: $('btnCopyPrev'),
  btnToggleTop5: $('btnToggleTop5'),
  btnSelectedOnly: $('btnSelectedOnly'),
  btnClearMembers: $('btnClearMembers'),
  memberSearchInput: $('memberSearchInput'),
  presetSelect: $('presetSelect'),
  malrukHint: $('malrukHint'),
  memberGrid: $('memberGrid'),
  checkinFooter: $('checkinFooter'),
  btnSubmitBoss: $('btnSubmitBoss'),
  submitBtnText: $('submitBtnText'),

  // Batch Tab
  batchDropzone: $('batchDropzone'),
  batchStatusText: $('batchStatusText'),
  batchFileInput: $('batchFileInput'),
  batchDayModeSeg: $('batchDayModeSeg'),
  batchMaintTimeWrap: $('batchMaintTimeWrap'),
  maintOpenTimeInput: $('maintOpenTimeInput'),
  maintWindowHint: $('maintWindowHint'),
  batchSelectedCount: $('batchSelectedCount'),
  batchTotalCount: $('batchTotalCount'),
  btnBatchHideUnchecked: $('btnBatchHideUnchecked'),
  btnBatchSortTime: $('btnBatchSortTime'),
  btnBatchReverse: $('btnBatchReverse'),
  btnBatchAddRow: $('btnBatchAddRow'),
  btnBatchClear: $('btnBatchClear'),
  batchBossList: $('batchBossList'),
  btnCreateBatchColumns: $('btnCreateBatchColumns'),
  batchSubmitText: $('batchSubmitText'),

  // Progress Tab
  historyStats: $('historyStats'),
  progressPercent: $('progressPercent'),
  progressBarFill: $('progressBarFill'),
  btnRefreshHistory: $('btnRefreshHistory'),
  btnFilterUnfilled: $('btnFilterUnfilled'),
  btnFilterFilled: $('btnFilterFilled'),
  btnFilterAll: $('btnFilterAll'),
  historySearchInput: $('historySearchInput'),
  historyList: $('historyList'),
  summaryPreviewText: $('summaryPreviewText'),
  btnBuildSummary: $('btnBuildSummary'),
  summaryBtnText: $('summaryBtnText'),

  // Settings Tab
  settingsConnBadge: $('settingsConnBadge'),
  btnSettingsCopyGs: $('btnSettingsCopyGs'),
  settingScriptUrl: $('settingScriptUrl'),
  settingSecretToken: $('settingSecretToken'),
  settingGeminiKey: $('settingGeminiKey'),
  settingGeminiModel: $('settingGeminiModel'),
  btnFetchModels: $('btnFetchModels'),
  btnSaveAllSettings: $('btnSaveAllSettings'),
  connectionStatus: $('connectionStatus'),

  rulesSubNav: $('rulesSubNav'),
  bossTierFilter: $('bossTierFilter'),
  bossEditorDrawer: $('bossEditorDrawer'),
  bossEditorTitle: $('bossEditorTitle'),
  btnCloseBossEditor: $('btnCloseBossEditor'),
  edBossName: $('edBossName'),
  edBossShort: $('edBossShort'),
  edBossBase: $('edBossBase'),
  edBossInvasion: $('edBossInvasion'),
  edBossTop5: $('edBossTop5'),
  edBossNightMult: $('edBossNightMult'),
  edBossTop5Mode: $('edBossTop5Mode'),
  edBossColorDots: $('edBossColorDots'),
  edBossColorCustom: $('edBossColorCustom'),
  edBossWhiteTool: $('edBossWhiteTool'),
  btnDeleteBoss: $('btnDeleteBoss'),
  btnCancelBossEditor: $('btnCancelBossEditor'),
  btnSaveBossEditor: $('btnSaveBossEditor'),
  nightTimeline24: $('nightTimeline24'),
  ruleCalcText: $('ruleCalcText'),
  ruleCalcNight: $('ruleCalcNight'),
  ruleCalcResult: $('ruleCalcResult'),
  btnSaveDropsRules: $('btnSaveDropsRules'),
  btnStylePresetStd: $('btnStylePresetStd'),
  btnStylePresetColor: $('btnStylePresetColor'),
  styleMiniSheet: $('styleMiniSheet'),

  ruleNightEnabled: $('ruleNightEnabled'),
  ruleNightStart: $('ruleNightStart'),
  ruleNightEnd: $('ruleNightEnd'),
  ruleDropHonDo: $('ruleDropHonDo'),
  ruleDropDoDo: $('ruleDropDoDo'),
  ruleDropHonTim: $('ruleDropHonTim'),
  ruleDropManhCt: $('ruleDropManhCt'),
  ruleDropDoTim: $('ruleDropDoTim'),
  styleBoldHeader: $('styleBoldHeader'),
  styleBoldDrop: $('styleBoldDrop'),
  styleBoldScores: $('styleBoldScores'),
  styleColorScores: $('styleColorScores'),
  styleTop5Mark: $('styleTop5Mark'),
  styleTop5BgColor: $('styleTop5BgColor'),
  styleFontSize: $('styleFontSize'),
  btnSaveClanRules: $('btnSaveClanRules'),

  bossConfigCount: $('bossConfigCount'),
  bossConfigSearch: $('bossConfigSearch'),
  btnAddBoss: $('btnAddBoss'),
  btnResetBosses: $('btnResetBosses'),
  bossConfigList: $('bossConfigList'),

  btnSavePreset: $('btnSavePreset'),
  settingsPresetList: $('settingsPresetList'),
  ocrAliasCount: $('ocrAliasCount'),
  btnSyncOcrCloud: $('btnSyncOcrCloud'),
  btnClearOcrAliases: $('btnClearOcrAliases'),
  settingsOcrAliasList: $('settingsOcrAliasList'),
  btnExportJson: $('btnExportJson'),
  inputImportJson: $('inputImportJson'),
  btnReopenOnboarding: $('btnReopenOnboarding')
};

// ==================== STORAGE ====================
async function loadStorage() {
  const data = await appStorageGet([
    'theme',
    'scriptUrl',
    'secretToken',
    'geminiKey',
    'geminiModel',
    'clanRules',
    'sheetStyle',
    'selectedSheet',
    'bosses',
    'rulesSchemaVersion',
    'presets',
    'ocrAliases',
    'history',
    'recentBossIds',
    'dayMode',
    'maintOpenTime',
    'invasionEnemy',
    'batchParticipantHints',
    'lastSubmittedRows',
    'cachedMembers',
    'cachedSheets'
  ]);

  if (data.theme === 'dark' || data.theme === 'light') state.theme = data.theme;
  if (data.scriptUrl) state.scriptUrl = data.scriptUrl;
  if (data.secretToken) state.secretToken = data.secretToken;
  if (data.geminiKey) state.geminiKey = data.geminiKey;
  if (data.geminiModel) {
    if (data.geminiModel === 'gemini-2.5-flash' || data.geminiModel === 'gemini-2.0-flash') {
      state.geminiModel = 'gemini-3.5-flash-lite';
      saveStorage({ geminiModel: state.geminiModel });
    } else {
      state.geminiModel = data.geminiModel;
    }
  }

  const needsSeason2Migration = data.rulesSchemaVersion !== RULES_SCHEMA_VERSION;

  if (data.clanRules) {
    state.clanRules = {
      ...structuredClone(DEFAULT_CLAN_RULES),
      ...data.clanRules,
      dropPoints: needsSeason2Migration
        ? { ...DEFAULT_CLAN_RULES.dropPoints }
        : {
            ...DEFAULT_CLAN_RULES.dropPoints,
            ...(data.clanRules.dropPoints || {})
          }
    };
  }
  if (data.sheetStyle && typeof data.sheetStyle === 'object') {
    state.sheetStyle = {
      ...structuredClone(DEFAULT_SHEET_STYLE),
      ...data.sheetStyle
    };
  }
  if (data.selectedSheet) state.selectedSheet = data.selectedSheet;
  if (Array.isArray(data.bosses) && data.bosses.length > 0) {
    const defaultById = new Map(DEFAULT_BOSSES.map((b) => [b.id, b]));
    const renamedDefaults = {
      quai_thu_rong: { old: 'QTR', next: '6A' },
      cruma_outside: { old: 'Cruma OS', next: 'Đầm' }
    };
    const savedIds = new Set();

    state.bosses = data.bosses.map((saved) => {
      savedIds.add(saved.id);
      const def = defaultById.get(saved.id);
      if (!def) return saved;
      const mergedAliases = Array.from(new Set([...(saved.aliases || []), ...(def.aliases || [])]));
      let shortName = saved.shortName;
      const ren = renamedDefaults[saved.id];
      if (ren && (!shortName || shortName === ren.old)) shortName = ren.next;

      if (needsSeason2Migration) {
        // Tự động chuyển đổi sang Bảng điểm Mùa Mới chính thức (giữ nguyên tên cột ngắn nếu người dùng tự đặt)
        return {
          ...structuredClone(def),
          shortName: shortName || def.shortName,
          aliases: mergedAliases
        };
      }

      return {
        ...saved,
        name: saved.name || def.name,
        shortName: shortName || def.shortName,
        aliases: mergedAliases,
        isWhiteToolBoss: saved.isWhiteToolBoss !== undefined ? Boolean(saved.isWhiteToolBoss) : Boolean(def.isWhiteToolBoss),
        alertBanner: def.alertBanner || saved.alertBanner || '',
        note: saved.note || def.note || ''
      };
    });

    // Tự động bổ sung các Boss mặc định mới nếu chưa có
    for (const def of DEFAULT_BOSSES) {
      if (!savedIds.has(def.id)) {
        state.bosses.push(structuredClone(def));
      }
    }
  }

  if (needsSeason2Migration) {
    saveStorage({
      bosses: state.bosses,
      clanRules: state.clanRules,
      rulesSchemaVersion: RULES_SCHEMA_VERSION
    });
  }

  if (Array.isArray(data.presets)) state.presets = data.presets;
  if (data.ocrAliases && typeof data.ocrAliases === 'object') state.ocrAliases = data.ocrAliases;
  if (Array.isArray(data.history)) state.history = data.history;
  if (Array.isArray(data.recentBossIds)) state.recentBossIds = data.recentBossIds;

  if (data.dayMode === 'normal' || data.dayMode === 'xl_enemy' || data.dayMode === 'maintenance') {
    state.dayMode = data.dayMode;
  } else if (typeof data.invasionEnemy === 'boolean') {
    state.dayMode = data.invasionEnemy ? 'xl_enemy' : 'normal';
  }
  state.invasionEnemy = state.dayMode === 'xl_enemy';
  if (data.maintOpenTime) {
    state.maintOpenTime = parseTimeStr(data.maintOpenTime).formatted;
  }
  if (data.batchParticipantHints && typeof data.batchParticipantHints === 'object') {
    state.batchParticipantHints = data.batchParticipantHints;
  }

  if (Array.isArray(data.lastSubmittedRows)) state.lastSubmittedRows = data.lastSubmittedRows;
  if (Array.isArray(data.cachedMembers)) state.members = data.cachedMembers;
  if (Array.isArray(data.cachedSheets)) state.sheets = data.cachedSheets;
}

function saveStorage(partial) {
  return appStorageSet(partial);
}

function detectRuntimeMode() {
  if (hasChromeStorage()) return { key: 'ext', label: 'Extension offline' };
  const isIframe = (() => { try { return window.self !== window.top; } catch (_) { return true; } })();
  if (isIframe) return { key: 'launcher', label: 'Launcher Side Panel' };
  const isPwa = window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone;
  if (isPwa) return { key: 'pwa', label: 'Desktop App' };
  return { key: 'web', label: 'Web App' };
}

function initVersionCardUI() {
  const mode = detectRuntimeMode();
  if (dom.appVersionBadge) dom.appVersionBadge.textContent = `v${APP_VERSION}`;
  if (dom.appModePill) dom.appModePill.textContent = mode.label;
  if (mode.key === 'ext' && dom.btnForceUpdate) {
    dom.btnForceUpdate.textContent = 'Mở Web ↗';
    dom.btnForceUpdate.title = 'Mở bản Web App tự cập nhật trên GitHub Pages';
  }
}

async function applyWebAppUpdate() {
  const mode = detectRuntimeMode();
  if (mode.key === 'ext') {
    window.open(LIVE_WEB_APP_URL, '_blank', 'noopener');
    return;
  }
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
    }
  } catch (_) {}
  const url = new URL(location.href);
  url.searchParams.set('v', String(Date.now()));
  location.replace(url.toString());
}

async function checkForWebAppUpdate(manual = false) {
  const mode = detectRuntimeMode();
  const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
  const versionUrl = isHttp
    ? `./version.json?t=${Date.now()}`
    : `${REMOTE_VERSION_URL}?t=${Date.now()}`;

  if (manual && dom.btnCheckUpdate) {
    dom.btnCheckUpdate.disabled = true;
    dom.btnCheckUpdate.textContent = 'Đang ktra...';
  }
  if (dom.appUpdateStatus && manual) {
    dom.appUpdateStatus.className = 'version-status';
    dom.appUpdateStatus.textContent = 'Đang kiểm tra phiên bản trên GitHub...';
  }

  try {
    const res = await fetch(versionUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const info = await res.json();
    const remoteVer = String(info?.version || '').trim();
    const updatedAt = info?.updatedAt ? ` (${info.updatedAt})` : '';
    const notes = String(info?.notes || '').trim();

    if (dom.appUpdateNotes) {
      if (notes) {
        dom.appUpdateNotes.textContent = `Ghi chú bản v${remoteVer || APP_VERSION}: ${notes}`;
        dom.appUpdateNotes.classList.remove('hidden');
      } else {
        dom.appUpdateNotes.classList.add('hidden');
      }
    }

    if (remoteVer && remoteVer !== APP_VERSION) {
      if (dom.webUpdateText) {
        dom.webUpdateText.textContent = `✨ Có bản mới v${remoteVer} (hiện tại v${APP_VERSION})`;
      }
      if (dom.webUpdateBanner) {
        if (dom.btnApplyWebUpdate && mode.key === 'ext') {
          dom.btnApplyWebUpdate.textContent = 'Mở Web App ↗';
        }
        dom.webUpdateBanner.classList.remove('hidden');
      }
      if (dom.versionCard) dom.versionCard.classList.add('has-update');
      if (dom.appUpdateStatus) {
        dom.appUpdateStatus.className = 'version-status is-new';
        dom.appUpdateStatus.textContent = `✨ Có bản mới v${remoteVer}${updatedAt}`;
      }
      if (dom.btnForceUpdate) {
        dom.btnForceUpdate.className = 'btn-cta btn-xs';
        dom.btnForceUpdate.textContent = mode.key === 'ext' ? 'Mở Web ↗' : `Cập nhật v${remoteVer}`;
      }
      if (manual) showToast(`✨ Có bản mới v${remoteVer}! Bấm "Cập nhật" để tải ngay.`, 'info', 3500);
    } else {
      if (dom.versionCard) dom.versionCard.classList.remove('has-update');
      if (dom.appUpdateStatus) {
        dom.appUpdateStatus.className = 'version-status is-latest';
        dom.appUpdateStatus.textContent = `✓ Đang ở bản mới nhất${updatedAt}`;
      }
      if (dom.btnForceUpdate) {
        dom.btnForceUpdate.className = 'btn-outline btn-xs';
        dom.btnForceUpdate.textContent = mode.key === 'ext' ? 'Mở Web ↗' : 'Tải mới';
      }
      if (manual) showToast(`✓ Bạn đang dùng bản mới nhất (v${APP_VERSION})!`, 'success', 2500);
    }
  } catch (err) {
    if (dom.appUpdateStatus) {
      dom.appUpdateStatus.className = 'version-status is-err';
      dom.appUpdateStatus.textContent = 'Không kiểm tra được phiên bản (kiểm tra mạng).';
    }
    if (manual) showToast('Không kết nối được tới máy chủ kiểm tra phiên bản.', 'error', 2800);
  } finally {
    if (manual && dom.btnCheckUpdate) {
      dom.btnCheckUpdate.disabled = false;
      dom.btnCheckUpdate.textContent = 'Kiểm tra';
    }
  }
}

// ==================== THEME & SCREENS ====================
function applyTheme(theme) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  document.body.classList.toggle('theme-dark', state.theme === 'dark');
  saveStorage({ theme: state.theme });
  renderDrops();
  updateScorePreview();
}

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
}

function showOnboardingScreen(show) {
  dom.onboardingScreen.classList.toggle('hidden', !show);
  dom.mainWorkspace.classList.toggle('hidden', show);
  if (show) {
    dom.onbScriptUrl.value = state.scriptUrl || '';
    dom.onbSecretToken.value = state.secretToken || '';
    dom.onbGeminiKey.value = state.geminiKey || '';
  }
}

async function copyCodeGsToClipboard() {
  try {
    await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
    showToast('✓ Đã copy toàn bộ mã Code.gs! Dán vào Google Sheets → Apps Script.', 'success', 3200);
  } catch (err) {
    showToast('Không thể copy tự động: ' + err.message, 'error');
  }
}

// ==================== TOAST & HELPERS ====================
let toastTimer = null;
function showToast(msg, type = 'info', duration = 2600) {
  dom.toast.textContent = msg;
  dom.toast.className = `toast ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), duration);
}

function getTodayDateStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function setCurrentTime() {
  dom.bossTimeInput.value = parseTimeStr('').formatted;
  dom.bossDateInput.value = getTodayDateStr();
  updateScorePreview();
}

function getSelectedBoss() {
  return state.bosses.find((b) => b.id === state.selectedBossId) || null;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// ==================== APPS SCRIPT API ====================
async function callAppsScriptGet(params = {}) {
  if (!state.scriptUrl) throw new Error('Chưa cấu hình Google Apps Script URL.');
  const url = new URL(state.scriptUrl);
  if (state.secretToken) url.searchParams.set('token', state.secretToken);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Apps Script trả về lỗi.');
  return data;
}

async function callAppsScriptPost(payload) {
  if (!state.scriptUrl) throw new Error('Chưa cấu hình Google Apps Script URL.');
  const res = await fetch(state.scriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, token: state.secretToken || '' }),
    redirect: 'follow'
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Apps Script trả về lỗi.');
  return data;
}

async function syncFromGoogleSheets(
  targetSheet = state.selectedSheet,
  silent = false,
  { keepCurrentSelection = false } = {}
) {
  if (!state.scriptUrl) {
    if (!silent) showToast('Vào Cài đặt để nhập link Google Apps Script trước.', 'error');
    return false;
  }
  dom.btnSyncSheet.style.opacity = '0.5';
  if (dom.btnRefreshHistory) dom.btnRefreshHistory.textContent = 'Đang quét...';
  try {
    const data = await callAppsScriptGet({ action: 'init', sheetName: targetSheet || '' });
    state.sheets = data.sheets || [];
    state.selectedSheet = data.activeSheet || state.sheets[0] || '';
    state.members = data.members || [];
    state.sheetColumns = Array.isArray(data.sheetColumns) ? data.sheetColumns : [];
    state.lastSyncTs = Date.now();

    if (Array.isArray(data.recentColumns) && data.recentColumns.length > 0) {
      mergeSheetRecentColumns(data.recentColumns, state.selectedSheet);
    }

    // Tự động hợp nhất Từ điển OCR chung từ Google Sheets (Code.gs v1.7+)
    if (data.ocrAliases && typeof data.ocrAliases === 'object') {
      const merged = { ...data.ocrAliases, ...state.ocrAliases };
      state.ocrAliases = merged;
      renderOcrAliasList();
    }

    await saveStorage({
      selectedSheet: state.selectedSheet,
      cachedMembers: state.members,
      cachedSheets: state.sheets,
      ocrAliases: state.ocrAliases,
      history: state.history.slice(0, 150)
    });

    dom.connDot.classList.add('online');
    dom.settingsConnBadge.textContent = 'Đã nối';
    dom.settingsConnBadge.classList.add('ok');
    renderSheetDropdown();

    if (keepCurrentSelection) {
      renderQueueControls();
      renderMembers();
    } else {
      const firstUnfilled = state.sheetColumns.find((c) => c.filledCount === 0);
      if (firstUnfilled) {
        state.workMode = 'queue';
        renderQueueControls();
        loadQueueColumn(firstUnfilled.colIndex, true);
      } else if (state.sheetColumns.length > 0 && state.workMode === 'queue') {
        renderQueueControls();
        loadQueueColumn(state.sheetColumns[state.sheetColumns.length - 1].colIndex, true);
      } else {
        state.workMode = 'new';
        state.activeQueueColIndex = null;
        renderQueueControls();
        renderMembers();
      }
    }

    renderHistory();
    const unfilledCount = state.sheetColumns.filter((c) => c.filledCount === 0).length;
    dom.connectionStatus.textContent = `✓ Đã kết nối "${data.spreadsheetName || 'Google Sheets'}" · ${state.members.length} thành viên · ${unfilledCount}/${state.sheetColumns.length} cột chưa chấm.`;
    if (!silent) {
      showToast(`Đã tải "${state.selectedSheet}" (${unfilledCount} cột chưa chấm)`, 'success');
    }
    return true;
  } catch (err) {
    dom.connDot.classList.remove('online');
    dom.connectionStatus.textContent = `✕ Lỗi kết nối: ${err.message}`;
    if (!silent) showToast(`Lỗi kết nối Sheet: ${err.message}`, 'error', 4000);
    return false;
  } finally {
    dom.btnSyncSheet.style.opacity = '1';
    if (dom.btnRefreshHistory) dom.btnRefreshHistory.textContent = 'Quét lại';
  }
}

function mergeSheetRecentColumns(recentCols, sheetName) {
  for (const rc of recentCols) {
    const exists = state.history.some((h) => h.sheetName === sheetName && h.colIndex === rc.colIndex);
    if (!exists) {
      const matchedBoss = matchBossByName(rc.bossTitle, state.bosses, { timeStr: rc.time });
      state.history.push({
        id: `sheet_${sheetName}_${rc.colIndex}`,
        colIndex: rc.colIndex,
        colLetter: rc.colLetter,
        sheetName,
        bossId: matchedBoss?.id || null,
        bossName: matchedBoss?.name || rc.bossTitle,
        shortName: rc.bossTitle,
        time: rc.time || '',
        date: getTodayDateStr(),
        row3Text: rc.dropNote || '',
        regularScore: rc.sampleScore ?? '',
        memberRows: rc.memberRows || [],
        malruk500kRows: [],
        dropCounts: {},
        extraDropPoints: 0,
        invasionEnemy: /\bxl\b/i.test(String(rc.bossTitle || '')) || String(rc.dropNote || '').includes('XL'),
        multOverride: 'auto',
        timestamp: Date.now(),
        fromSheet: true
      });
    }
  }
}

// ==================== RENDERERS ====================
function renderSheetDropdown() {
  dom.sheetSelect.innerHTML = '';
  if (state.sheets.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = state.members.length > 0 ? 'Dữ liệu mẫu' : 'Chưa kết nối';
    dom.sheetSelect.appendChild(opt);
    return;
  }
  for (const name of state.sheets) {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    if (name === state.selectedSheet) opt.selected = true;
    dom.sheetSelect.appendChild(opt);
  }
}

function formatMaintEndTime(openTimeStr) {
  const open = parseTimeStr(openTimeStr || '08:00');
  const endTotal = Math.min(23 * 60 + 59, open.hours * 60 + open.minutes + 60);
  const eh = String(Math.floor(endTotal / 60)).padStart(2, '0');
  const em = String(endTotal % 60).padStart(2, '0');
  return `${open.formatted}–${eh}:${em}`;
}

function applyDayModeFilterToBatch() {
  for (const item of state.batchItems) {
    const boss = state.bosses.find((b) => b.id === item.bossId) || null;
    const rule = evaluateWhiteToolBossRule(boss, {
      dayMode: state.dayMode,
      timeStr: item.time,
      maintOpenTime: state.maintOpenTime
    });
    item.toolSkipped = rule.skipped;
    item.toolReason = rule.reason;
    if (!item.manualCheckOverride) {
      item.checked = !item.dupColLetter && !rule.skipped;
    }
  }
}

async function setDayMode(nextMode, { silent = false } = {}) {
  const valid = nextMode === 'xl_enemy' || nextMode === 'maintenance' ? nextMode : 'normal';
  state.dayMode = valid;
  state.invasionEnemy = valid === 'xl_enemy';
  await saveStorage({ dayMode: state.dayMode, invasionEnemy: state.invasionEnemy });
  renderInvasionToggle();
  applyDayModeFilterToBatch();
  renderBatchList();
  updateScorePreview();
  if (!silent) {
    const msgMap = {
      normal: '📅 Ngày thường / Đồng minh (tự bỏ 24 boss nhỏ chạy tool)',
      xl_enemy: '⚔️ XL Có Địch (bỏ boss nhỏ 0–8h, tính 8–24h · Top 5 Rồng/Orfen XL tăng)',
      maintenance: `🔧 Ngày Bảo trì T4 (chỉ tính boss nhỏ khung ${formatMaintEndTime(state.maintOpenTime)})`
    };
    showToast(msgMap[valid], 'info', 2200);
  }
}

function renderInvasionToggle() {
  if (state.dayMode === 'xl_enemy') {
    dom.btnInvasionToggle.className = 'invasion-pill enemy';
    dom.invasionLabel.textContent = 'XL Địch';
  } else if (state.dayMode === 'maintenance') {
    dom.btnInvasionToggle.className = 'invasion-pill maint';
    dom.invasionLabel.textContent = 'Bảo trì';
  } else {
    dom.btnInvasionToggle.className = 'invasion-pill ally';
    dom.invasionLabel.textContent = 'Thường / ĐM';
  }
  if (dom.batchDayModeSeg) {
    dom.batchDayModeSeg.querySelectorAll('.dm-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.daymode === state.dayMode);
    });
  }
  if (dom.batchMaintTimeWrap) {
    dom.batchMaintTimeWrap.classList.toggle('hidden', state.dayMode !== 'maintenance');
  }
  if (dom.maintOpenTimeInput) {
    dom.maintOpenTimeInput.value = state.maintOpenTime || '08:00';
  }
  if (dom.maintWindowHint) {
    dom.maintWindowHint.textContent = `→ tính ${formatMaintEndTime(state.maintOpenTime)}`;
  }
}

function renderRecentBosses() {
  dom.recentBossChips.innerHTML = '';
  for (const id of state.recentBossIds.slice(0, 5)) {
    const b = state.bosses.find((x) => x.id === id);
    if (!b) continue;
    const chip = document.createElement('button');
    chip.className = 'recent-chip';
    chip.textContent = b.shortName;
    chip.addEventListener('click', () => selectBoss(b.id));
    dom.recentBossChips.appendChild(chip);
  }
}

function renderDrops() {
  dom.dropGrid.innerHTML = '';
  const isDark = state.theme === 'dark';
  for (const dt of DROP_TYPES) {
    const qty = state.dropCounts[dt.id] || 0;
    const pts = getDropPointValue(dt.id, state.clanRules);
    const st = DROP_PILL_STYLE[dt.id] || DROP_PILL_STYLE.do_do;

    const pill = document.createElement('div');
    pill.className = 'drop-pill';
    pill.title = `${dt.label} (+${pts}đ) — Bấm để cộng 1`;
    if (qty > 0) {
      pill.style.background = st.activeBg;
      pill.style.borderColor = st.activeBg;
      pill.style.color = '#ffffff';
      pill.style.boxShadow = '0 2px 7px rgba(0,0,0,0.16)';
    } else {
      pill.style.background = st.softBg;
      pill.style.borderColor = st.softBorder;
      pill.style.color = isDark ? st.darkText : st.lightText;
    }

    const labelSpan = document.createElement('span');
    labelSpan.textContent = qty > 0 ? `${dt.label} ×${qty}` : dt.label;
    pill.appendChild(labelSpan);

    pill.addEventListener('click', () => changeDrop(dt.id, 1));

    if (qty > 0) {
      const decBtn = document.createElement('button');
      decBtn.className = 'drop-dec-btn';
      decBtn.textContent = '−';
      decBtn.title = 'Giảm 1';
      decBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        changeDrop(dt.id, -1);
      });
      pill.appendChild(decBtn);
    }

    dom.dropGrid.appendChild(pill);
  }
}

function changeDrop(dropId, delta) {
  const next = Math.max(0, (state.dropCounts[dropId] || 0) + delta);
  if (next === 0) delete state.dropCounts[dropId];
  else state.dropCounts[dropId] = next;
  renderDrops();
  updateScorePreview();
}

function resetOcrAudit() {
  state.ocrAudit = {
    rawSeen: new Set(),
    matchedRows: new Set(),
    learnedHits: 0,
    dismissedCount: 0,
    overlapMergedCount: 0
  };
}

function clearSelectionAndOcr() {
  state.selectedMemberRows.clear();
  state.malruk500kRows.clear();
  state.ocrUncertain = [];
  state.ocrScanCount = 0;
  state.ocrAppendMode = false;
  resetOcrAudit();
  dom.memberSearchInput.value = '';
  state.selectedOnlyFilter = false;
  dom.btnSelectedOnly.classList.remove('active');
  renderOcrMode();
  renderOcrSummary();
  renderOcrUncertain();
  dom.ocrStatusText.textContent = 'Hỗ trợ nhiều ảnh cùng lúc hoặc dán liên tiếp trang 1, 2';
}

function renderOcrMode() {
  if (state.ocrAppendMode) {
    dom.btnOcrMode.textContent = '+ Trang 2';
    dom.btnOcrMode.style.color = '#10b981';
  } else {
    dom.btnOcrMode.textContent = 'Mới';
    dom.btnOcrMode.style.color = '#6366f1';
  }
}

function getActiveQueueColumn() {
  if (state.workMode !== 'queue' || !state.activeQueueColIndex) return null;
  return state.sheetColumns.find((c) => c.colIndex === state.activeQueueColIndex) || null;
}

function renderQueueControls() {
  const hasSheetCols = state.sheetColumns.length > 0;
  const unfilled = state.sheetColumns.filter((c) => c.filledCount === 0).length;

  dom.navPendingBadge.textContent = unfilled;
  dom.navPendingBadge.classList.toggle('hidden', unfilled === 0);

  // Thích nghi giao diện: nếu có cột tạo sẵn & đang ở mode 'queue' -> hiện thanh chọn cột; ngược lại hiện ô tìm boss gọn
  const showQueue = hasSheetCols && state.workMode === 'queue';
  dom.queueNavRow.classList.toggle('hidden', !showQueue);
  dom.newBossSearchRow.classList.toggle('hidden', showQueue);
  dom.btnModeQueue.classList.toggle('hidden', !hasSheetCols);

  if (hasSheetCols) {
    dom.queueColumnSelect.innerHTML = '';
    for (const col of state.sheetColumns) {
      const opt = document.createElement('option');
      opt.value = String(col.colIndex);
      const statusIcon = col.filledCount > 0 ? '✓' : '●';
      const dropStr = col.dropNote ? ` [${col.dropNote}]` : '';
      const cntStr = col.filledCount > 0 ? ` (${col.filledCount})` : '';
      opt.textContent = `${statusIcon} Cột ${col.colLetter} · ${col.bossTitle} ${col.time || ''}${dropStr}${cntStr}`;
      if (col.colIndex === state.activeQueueColIndex) opt.selected = true;
      dom.queueColumnSelect.appendChild(opt);
    }
  }
}

function loadQueueColumn(colIndex, silent = false) {
  const col = state.sheetColumns.find((c) => c.colIndex === Number(colIndex));
  if (!col) return;

  state.editingEntry = null;
  dom.editModeBanner.classList.add('hidden');
  state.workMode = 'queue';
  state.activeQueueColIndex = col.colIndex;

  clearSelectionAndOcr();
  dom.manualBaseInput.value = '';
  dom.extraDropInput.value = '0';

  const matchedBoss = matchBossByName(col.bossTitle, state.bosses, { timeStr: col.time });
  if (matchedBoss) {
    selectBoss(matchedBoss.id, { keepSelections: true });
  } else {
    state.selectedBossId = null;
    dom.bossSearchInput.value = col.bossTitle || '';
    if (!silent) showToast(`Chưa nhận diện boss "${col.bossTitle}" — bấm Chỉnh để chọn.`, 'info', 3000);
  }

  dom.bossTimeInput.value = col.time ? parseTimeStr(col.time).formatted : parseTimeStr('').formatted;
  dom.bossDateInput.value = getTodayDateStr();

  const parsedDrop = parseRow3DropNote(col.dropNote);
  state.dropCounts = parsedDrop.dropCounts;
  dom.multOverrideSelect.value = parsedDrop.multOverride;

  if (col.filledCount > 0 && Array.isArray(col.memberRows)) {
    state.selectedMemberRows = new Set(col.memberRows);
  }

  renderQueueControls();
  renderDrops();
  updateScorePreview();
  renderMembers();
}

function findNextUnfilledColumn(afterColIndex = 0) {
  return (
    state.sheetColumns.find((c) => c.colIndex > afterColIndex && c.filledCount === 0) ||
    state.sheetColumns.find((c) => c.filledCount === 0) ||
    null
  );
}

function selectBoss(bossId, { keepSelections = false } = {}) {
  const boss = state.bosses.find((b) => b.id === bossId);
  if (!boss) return;

  const isSwitchingBoss = state.selectedBossId && state.selectedBossId !== boss.id;
  state.selectedBossId = boss.id;
  dom.bossSearchInput.value = boss.name;
  dom.bossDropdown.classList.add('hidden');

  if (isSwitchingBoss && !keepSelections) {
    clearSelectionAndOcr();
    dom.manualBaseInput.value = '';
    dom.extraDropInput.value = '0';
  }

  dom.selectedBossNote.textContent = boss.note ? `Lưu ý: ${boss.note}` : '';
  if (dom.bossAlertBanner && dom.bossAlertText) {
    if (boss.alertBanner) {
      dom.bossAlertText.textContent = boss.alertBanner;
      dom.bossAlertBanner.classList.remove('hidden');
    } else {
      dom.bossAlertBanner.classList.add('hidden');
    }
  }
  dom.top5RequiredBadge.classList.toggle('hidden', !boss.top5Required);
  dom.malrukHint.classList.toggle('hidden', boss.specialRule !== 'malruk_500k');

  if (boss.specialRule !== 'malruk_500k') {
    state.malruk500kRows.clear();
  }

  checkDuplicateBoss();
  updateScorePreview();
  renderMembers();
}

function getCurrentScoreResult() {
  const boss = getSelectedBoss();
  const timeFormatted = parseTimeStr(dom.bossTimeInput.value).formatted;
  return calculateBossScore({
    boss,
    dateStr: dom.bossDateInput.value,
    timeStr: timeFormatted,
    invasionEnemy: state.invasionEnemy,
    multOverride: dom.multOverrideSelect.value,
    dropCounts: state.dropCounts,
    extraDropPoints: Number(dom.extraDropInput.value) || 0,
    useTop5Special: dom.chkUseTop5Special.checked,
    top5MarkMode: state.sheetStyle.top5Mark || 'text_top',
    manualBaseOverride: dom.manualBaseInput.value,
    clanRules: state.clanRules
  });
}

function applyBossMood(boss, res) {
  const isDark = state.theme === 'dark';
  const moodKey =
    !boss
      ? 'blue_small'
      : res.multiplier > 1 && boss.tier === 'blue_small'
        ? 'night'
        : TIER_MOOD[boss.tier]
          ? boss.tier
          : 'blue_small';
  const m = TIER_MOOD[moodKey];

  dom.bossMoodStrip.style.setProperty('--hero-accent', m.accent);
  dom.bossMoodStrip.style.setProperty('--hero-tint', isDark ? m.darkTint : m.lightTint);

  if (boss) {
    const tierInfo = TIER_META[boss.tier] || { label: 'Boss' };
    dom.bossTierBadge.textContent = res.multiplier > 1 ? `Đêm x${res.multiplier}` : tierInfo.label;
    dom.bossTierBadge.style.background = m.tagBg;
    dom.bossTierBadge.style.color = isDark ? m.darkTag : m.lightTag;
    dom.bossTierBadge.classList.remove('hidden');
  } else {
    dom.bossTierBadge.classList.add('hidden');
  }
}

function updateScorePreview() {
  const boss = getSelectedBoss();
  const res = getCurrentScoreResult();
  const timeFormatted = parseTimeStr(dom.bossTimeInput.value).formatted;

  applyBossMood(boss, res);
  dom.bossClockDisplay.textContent = timeFormatted;

  if (!boss) {
    dom.previewRegularScore.textContent = '0đ';
    dom.previewSpecialScores.textContent = '';
    dom.previewRow3Text.classList.add('hidden');
    dom.top5SpecialToggleWrap.classList.add('hidden');
    if (dom.bossAlertBanner) dom.bossAlertBanner.classList.add('hidden');
    renderParticipantCompareBadge();
    updateFooter();
    return;
  }

  dom.previewRegularScore.textContent = `${res.regularScore}đ`;
  if (res.row3Text) {
    dom.previewRow3Text.textContent = res.row3Text.replace(/\n+/g, ' · ');
    dom.previewRow3Text.classList.remove('hidden');
  } else {
    dom.previewRow3Text.classList.add('hidden');
  }

  const specials = [];
  if (boss.specialRule === 'malruk_500k') {
    specials.push(`>500k: ${res.malruk500kScore}đ`);
  }
  const rawTop5Special = res.invasionApplied ? (boss.top5Invasion ?? boss.top5Base) : boss.top5Base;
  if (rawTop5Special != null) {
    dom.top5SpecialVal.textContent =
      boss.specialRule === 'malruk_500k' && res.top5Malruk500kScore != null
        ? `${res.top5Score}/${res.top5Malruk500kScore}`
        : (res.top5Score ?? rawTop5Special);
    dom.top5SpecialToggleWrap.classList.remove('hidden');
    if (res.top5Score != null) {
      if (boss.specialRule === 'malruk_500k' && res.top5Malruk500kScore != null) {
        specials.push(`Top 5: ${res.top5Score}/${res.top5Malruk500kScore}đ`);
      } else {
        specials.push(`Top 5: ${res.top5Score}đ`);
      }
    }
  } else {
    dom.top5SpecialToggleWrap.classList.add('hidden');
  }
  dom.previewSpecialScores.textContent = specials.length ? `· ${specials.join(' · ')}` : '';
  renderParticipantCompareBadge();
  updateFooter();
}

function checkDuplicateBoss() {
  const boss = getSelectedBoss();
  if (!boss || state.editingEntry || state.workMode === 'queue') {
    dom.dupWarningBanner.classList.add('hidden');
    return;
  }
  const now = Date.now();
  const recentSame = state.history.find(
    (h) =>
      h.sheetName === state.selectedSheet &&
      h.bossId === boss.id &&
      !h.fromSheet &&
      now - (h.timestamp || 0) < 15 * 60 * 1000
  );
  if (recentSame) {
    const mins = Math.max(1, Math.round((now - recentSame.timestamp) / 60000));
    dom.dupWarningText.textContent = `⚠️ ${boss.shortName} vừa được chấm lúc ${recentSame.time} (${mins}p trước, cột ${recentSame.colLetter || '?'}).`;
    dom.dupWarningBanner.classList.remove('hidden');
  } else {
    dom.dupWarningBanner.classList.add('hidden');
  }
}

function renderPresets() {
  dom.presetSelect.innerHTML = '<option value="">Nhóm ▾</option>';
  for (const p of state.presets) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.name} (${p.rows.length})`;
    dom.presetSelect.appendChild(opt);
  }

  // Settings preset management list
  if (!dom.settingsPresetList) return;
  if (state.presets.length === 0) {
    dom.settingsPresetList.innerHTML = '<div class="muted-xs">Chưa có nhóm mẫu nào. Tick thành viên ở tab Chấm rồi bấm "+ Lưu team" phía trên.</div>';
    return;
  }
  dom.settingsPresetList.innerHTML = '';
  for (const p of state.presets) {
    const row = document.createElement('div');
    row.className = 'preset-manage-row';
    row.innerHTML = `<span><strong>${escapeHtml(p.name)}</strong> <span class="muted-xs">(${p.rows.length} người)</span></span>`;
    const delBtn = document.createElement('button');
    delBtn.className = 'link-btn danger';
    delBtn.textContent = 'Xóa';
    delBtn.addEventListener('click', async () => {
      state.presets = state.presets.filter((x) => x.id !== p.id);
      await saveStorage({ presets: state.presets });
      renderPresets();
    });
    row.appendChild(delBtn);
    dom.settingsPresetList.appendChild(row);
  }
}

function pruneAndSaveParticipantHints() {
  const entries = Object.entries(state.batchParticipantHints || {});
  if (entries.length > 360) {
    state.batchParticipantHints = Object.fromEntries(entries.slice(entries.length - 300));
  }
  saveStorage({ batchParticipantHints: state.batchParticipantHints });
}

function recordParticipantHint({ sheetName, colIndex, bossId, shortName, timeStr, count }) {
  const n = Number(count);
  if (!n || isNaN(n) || n <= 0) return;
  const sName = String(sheetName || state.selectedSheet || '');
  const t = timeStr ? parseTimeStr(timeStr).formatted : '';
  if (colIndex) {
    state.batchParticipantHints[`${sName}|col:${colIndex}`] = n;
  }
  if (bossId && t) {
    state.batchParticipantHints[`${sName}|${bossId}|${t}`] = n;
    state.batchParticipantHints[`${bossId}|${t}`] = n;
  }
  if (shortName && t) {
    const sk = stripAccents(shortName);
    if (sk) {
      state.batchParticipantHints[`${sName}|${sk}|${t}`] = n;
      state.batchParticipantHints[`${sk}|${t}`] = n;
    }
  }
}

function getExpectedParticipantCount() {
  const hints = state.batchParticipantHints || {};
  const sName = String(state.selectedSheet || '');
  const queueCol = getActiveQueueColumn();
  if (queueCol) {
    const byCol = hints[`${sName}|col:${queueCol.colIndex}`];
    if (byCol > 0) return byCol;
  }
  const boss = getSelectedBoss();
  const t = dom.bossTimeInput?.value ? parseTimeStr(dom.bossTimeInput.value).formatted : '';
  if (!t) return null;
  if (boss) {
    const bySheetId = hints[`${sName}|${boss.id}|${t}`];
    if (bySheetId > 0) return bySheetId;
    const byId = hints[`${boss.id}|${t}`];
    if (byId > 0) return byId;
    const sk = stripAccents(boss.shortName);
    if (sk) {
      const bySheetShort = hints[`${sName}|${sk}|${t}`];
      if (bySheetShort > 0) return bySheetShort;
      const byShort = hints[`${sk}|${t}`];
      if (byShort > 0) return byShort;
    }
  }
  if (queueCol?.bossTitle) {
    const qk = stripAccents(queueCol.bossTitle.replace(/\bxl\b/gi, '').trim());
    if (qk) {
      const byQ = hints[`${sName}|${qk}|${t}`] || hints[`${qk}|${t}`];
      if (byQ > 0) return byQ;
    }
  }
  return null;
}

function renderParticipantCompareBadge() {
  if (!dom.participantCompareBadge) return;
  const expected = getExpectedParticipantCount();
  if (!expected) {
    dom.participantCompareBadge.classList.add('hidden');
    return;
  }
  const selected = state.selectedMemberRows.size;
  const diff = selected - expected;
  if (diff === 0) {
    dom.participantCompareBadge.className = 'compare-pill ok';
    dom.participantCompareBadge.textContent = `✓ Đủ ${expected}ng`;
  } else if (diff < 0) {
    dom.participantCompareBadge.className = 'compare-pill warn';
    dom.participantCompareBadge.textContent = `Game ${expected} · thiếu ${Math.abs(diff)}`;
  } else {
    dom.participantCompareBadge.className = 'compare-pill over';
    dom.participantCompareBadge.textContent = `Game ${expected} · dư ${diff}`;
  }
  dom.participantCompareBadge.title = `Ảnh Lịch sử hạ Boss ghi Tham gia (${expected}) · Hiện đang tick ${selected} người`;
}

function renderMembers() {
  dom.totalMemberCount.textContent = state.members.length;
  dom.selectedCount.textContent = state.selectedMemberRows.size;
  renderParticipantCompareBadge();

  if (state.members.length === 0) {
    dom.memberGrid.innerHTML = '<div class="empty-state">Chưa có danh sách thành viên.<br/>Vào tab <strong>Cài đặt</strong> để kết nối Google Sheets.</div>';
    updateFooter();
    return;
  }

  const query = stripAccents(dom.memberSearchInput.value);
  const boss = getSelectedBoss();
  const isMalruk = boss?.specialRule === 'malruk_500k';

  const filtered = state.members.filter((m) => {
    if (state.selectedOnlyFilter && !state.selectedMemberRows.has(m.row)) return false;
    if (!query) return true;
    return stripAccents(m.name).includes(query) || String(m.stt || '').includes(query);
  });

  if (filtered.length === 0) {
    dom.memberGrid.innerHTML = '<div class="empty-state">Không tìm thấy thành viên phù hợp.</div>';
    updateFooter();
    return;
  }

  const frag = document.createDocumentFragment();
  for (const m of filtered) {
    const selected = state.selectedMemberRows.has(m.row);
    const is500k = state.malruk500kRows.has(m.row);

    const chip = document.createElement('div');
    chip.className = `member-chip ${selected ? 'selected' : ''} ${m.isTop5 ? 'top5' : ''}`;
    chip.title = `${m.stt ? '#' + m.stt + ' ' : ''}${m.name}${m.isTop5 ? ' (Top 5)' : ''}`;

    const left = document.createElement('div');
    left.className = 'member-left';
    left.innerHTML = `
      <span class="member-dot"></span>
      <span class="member-stt">${m.stt || ''}</span>
      ${m.isTop5 ? '<span class="top5-star">★</span>' : ''}
      <span class="member-name">${escapeHtml(m.name)}</span>
    `;
    chip.appendChild(left);

    if (isMalruk && selected) {
      const btn500 = document.createElement('button');
      btn500.className = `btn-500k ${is500k ? 'active' : ''}`;
      btn500.textContent = '500k';
      btn500.title = 'Bật/tắt >500,000 damage (x2 điểm cơ bản)';
      btn500.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.malruk500kRows.has(m.row)) state.malruk500kRows.delete(m.row);
        else state.malruk500kRows.add(m.row);
        renderMembers();
      });
      chip.appendChild(btn500);
    }

    chip.addEventListener('click', () => {
      if (state.selectedMemberRows.has(m.row)) {
        state.selectedMemberRows.delete(m.row);
        state.malruk500kRows.delete(m.row);
      } else {
        state.selectedMemberRows.add(m.row);
      }
      renderMembers();
    });

    frag.appendChild(chip);
  }

  dom.memberGrid.innerHTML = '';
  dom.memberGrid.appendChild(frag);
  updateFooter();
}

function updateFooter() {
  const boss = getSelectedBoss();
  const count = state.selectedMemberRows.size;
  const res = getCurrentScoreResult();
  const queueCol = getActiveQueueColumn();

  const canSubmit = Boolean(boss && count > 0 && !state.isSubmitting);
  dom.btnSubmitBoss.disabled = !canSubmit;

  if (state.editingEntry) {
    dom.btnSubmitBoss.classList.remove('is-new-col');
    dom.submitBtnText.textContent = state.isSubmitting
      ? 'Đang cập nhật Sheet...'
      : `Cập nhật Cột ${state.editingEntry.colLetter} · ${boss?.shortName || ''} (${count} ng)`;
  } else if (queueCol) {
    dom.btnSubmitBoss.classList.remove('is-new-col');
    dom.submitBtnText.textContent = state.isSubmitting
      ? `Đang ghi Cột ${queueCol.colLetter}...`
      : boss
        ? `Ghi Cột ${queueCol.colLetter} · ${boss.shortName} (${count} ng · ${res.regularScore}đ) → Tiếp`
        : `Chọn boss cho Cột ${queueCol.colLetter}`;
  } else {
    dom.btnSubmitBoss.classList.add('is-new-col');
    dom.submitBtnText.textContent = state.isSubmitting
      ? 'Đang ghi cột mới...'
      : boss
        ? `Tạo cột mới · ${boss.shortName} (${count} ng · ${res.regularScore}đ)`
        : 'Chọn boss & người chạm để ghi Sheet';
  }
}

async function syncOcrAliasesToSheet({ replace = false, silent = true } = {}) {
  if (!state.scriptUrl) {
    if (!silent) showToast('Cần kết nối Google Sheets trước!', 'error');
    return false;
  }
  try {
    const resp = await callAppsScriptPost({
      action: 'syncOcrAliases',
      aliases: state.ocrAliases || {},
      replace
    });
    if (resp?.ocrAliases && typeof resp.ocrAliases === 'object') {
      state.ocrAliases = resp.ocrAliases;
      await saveStorage({ ocrAliases: state.ocrAliases });
      renderOcrAliasList();
    }
    if (!silent) {
      const cnt = Object.keys(state.ocrAliases || {}).length;
      showToast(`☁️ Đã đồng bộ ${cnt} tên Từ điển OCR lên Google Sheets!`, 'success', 3000);
    }
    return true;
  } catch (err) {
    if (!silent) {
      showToast(
        'Chưa đồng bộ được OCR lên Sheet (cần cập nhật Code.gs v1.7 mới nhất).',
        'info',
        3800
      );
    }
    return false;
  }
}

async function learnOcrAlias(rawName, memberName) {
  const key = normalizeForOCR(rawName) || stripAccents(rawName);
  if (!key || !memberName) return;
  state.ocrAliases[key] = { raw: String(rawName).trim(), memberName };
  await saveStorage({ ocrAliases: state.ocrAliases });
  renderOcrAliasList();
  // Đẩy ngầm lên Google Sheets dùng chung nếu đã bật Code.gs v1.7+
  syncOcrAliasesToSheet({ replace: false, silent: true });
}

function renderOcrSummary() {
  const totalRaw = state.ocrAudit.rawSeen.size;
  if (state.ocrScanCount === 0 && totalRaw === 0) {
    dom.ocrSummaryBar.classList.add('hidden');
    dom.ocrSummaryBar.innerHTML = '';
    return;
  }

  const matched = state.ocrAudit.matchedRows.size;
  const unMatched = state.ocrUncertain.length;
  const merged = state.ocrAudit.overlapMergedCount;
  const dismissed = state.ocrAudit.dismissedCount;
  const learned = state.ocrAudit.learnedHits;

  dom.ocrSummaryBar.classList.remove('hidden', 'ok', 'warn');
  dom.ocrSummaryBar.classList.add(unMatched > 0 ? 'warn' : 'ok');

  const extras = [];
  if (merged > 0) extras.push(`Gộp ${merged}`);
  if (dismissed > 0) extras.push(`Bỏ ${dismissed}`);
  const extraText = extras.length > 0 ? ` (${extras.join(' · ')})` : '';

  const icon = unMatched > 0 ? '⚠' : '✓';
  const learnedBadge =
    learned > 0
      ? `<span class="ocr-summary-pill" title="Số tên khớp tự động nhờ Từ điển tên khó đã học">🧠 ${learned} từ điển</span>`
      : '';

  dom.ocrSummaryBar.innerHTML = `
    <span class="ocr-summary-main">${icon} AI đọc <strong>${totalRaw}</strong> dòng = Khớp <strong>${matched}</strong> + Chưa khớp <strong>${unMatched}</strong>${extraText}</span>
    ${learnedBadge}
  `;
}

function renderOcrUncertain() {
  if (state.ocrUncertain.length === 0) {
    dom.ocrUncertainBox.classList.add('hidden');
    return;
  }
  dom.ocrUncertainBox.classList.remove('hidden');
  dom.ocrUncertainBox.innerHTML =
    '<div class="muted-xs" style="margin-bottom:4px">Tên chưa khớp chắc chắn (bấm chọn 1 lần → tự tick &amp; <strong>ghi nhớ vĩnh viễn</strong> cho các lần sau):</div>';

  const resolveUncertainItem = async (idx, item, member) => {
    state.selectedMemberRows.add(member.row);
    if (state.ocrAudit.matchedRows.has(member.row)) {
      state.ocrAudit.overlapMergedCount += 1;
    } else {
      state.ocrAudit.matchedRows.add(member.row);
    }
    state.ocrUncertain.splice(idx, 1);
    await learnOcrAlias(item.rawName, member.name);
    renderOcrSummary();
    renderOcrUncertain();
    renderMembers();
    showToast(`🧠 Đã chọn & nhớ: "${item.rawName}" → ${member.name}`, 'success', 2600);
  };

  state.ocrUncertain.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'uncertain-row';

    const tag = document.createElement('span');
    tag.className = 'uncertain-tag';
    tag.textContent = item.rawName;
    row.appendChild(tag);

    for (const s of item.suggestions) {
      const btn = document.createElement('button');
      btn.className = 'btn-outline btn-xs';
      btn.textContent = `+ ${s.member.name}`;
      btn.title = 'Chọn và tự động ghi nhớ tên này cho những lần quét sau';
      btn.addEventListener('click', () => resolveUncertainItem(idx, item, s.member));
      row.appendChild(btn);
    }

    // Cho phép chọn bất kỳ thành viên nào khác trong Clan nếu không có trong top 3 gợi ý
    const pickSel = document.createElement('select');
    pickSel.className = 'uncertain-pick-select';
    pickSel.title = 'Chọn bất kỳ thành viên nào trong Clan để tick & ghi nhớ';
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = 'Chọn khác ▾';
    pickSel.appendChild(defOpt);
    for (const m of state.members) {
      const opt = document.createElement('option');
      opt.value = String(m.row);
      opt.textContent = m.name;
      pickSel.appendChild(opt);
    }
    pickSel.addEventListener('change', () => {
      const targetRow = Number(pickSel.value);
      const member = state.members.find((m) => m.row === targetRow);
      if (member) resolveUncertainItem(idx, item, member);
    });
    row.appendChild(pickSel);

    const ign = document.createElement('button');
    ign.className = 'btn-outline btn-xs danger';
    ign.textContent = '✕';
    ign.title = 'Bỏ qua dòng này (không lưu vào từ điển)';
    ign.addEventListener('click', () => {
      state.ocrUncertain.splice(idx, 1);
      state.ocrAudit.dismissedCount += 1;
      renderOcrSummary();
      renderOcrUncertain();
    });
    row.appendChild(ign);

    dom.ocrUncertainBox.appendChild(row);
  });
}

function renderOcrAliasList() {
  const entries = Object.entries(state.ocrAliases || {});
  dom.ocrAliasCount.textContent = entries.length;
  dom.settingsOcrAliasList.innerHTML = '';

  if (entries.length === 0) {
    dom.settingsOcrAliasList.innerHTML =
      '<div class="muted-xs">Chưa có tên nào được lưu. Khi có tên OCR khó đọc, bạn chỉ cần bấm chọn 1 lần là tự lưu tại đây.</div>';
    return;
  }

  for (const [key, val] of entries) {
    const row = document.createElement('div');
    row.className = 'ocr-alias-row';

    const map = document.createElement('div');
    map.className = 'ocr-alias-map';
    const rawSpan = document.createElement('span');
    rawSpan.className = 'ocr-alias-raw';
    rawSpan.textContent = val?.raw || key;
    const arrow = document.createElement('span');
    arrow.className = 'muted-xs';
    arrow.textContent = '→';
    const targetSpan = document.createElement('span');
    targetSpan.className = 'ocr-alias-target';
    targetSpan.textContent = val?.memberName || '';
    map.append(rawSpan, arrow, targetSpan);

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-outline btn-xs danger';
    delBtn.textContent = '✕';
    delBtn.title = 'Xóa khỏi từ điển';
    delBtn.addEventListener('click', async () => {
      delete state.ocrAliases[key];
      await saveStorage({ ocrAliases: state.ocrAliases });
      renderOcrAliasList();
      showToast('Đã xóa khỏi từ điển OCR', 'info', 1600);
    });

    row.append(map, delBtn);
    dom.settingsOcrAliasList.appendChild(row);
  }
}

// ==================== PROGRESS / HISTORY TAB & END-OF-DAY SUMMARY ====================
function computeDaySummaryStats() {
  const totalBossCount = state.sheetColumns.length;
  const top5ColLetters = [];
  let top5QuotaCount = 0;
  let fullDayScore = 0;

  for (const col of state.sheetColumns) {
    const boss = matchBossByName(col.bossTitle, state.bosses);
    const hasTopWord = /\btop\b/i.test(String(col.dropNote || ''));

    // Cột được cộng trong công thức =SUM(...) của Top 5:
    // Gồm tất cả các boss thuộc nhóm Top 5 (14 boss bắt buộc + Malruk, Malphas, Tisiphone, Veora, TOI)
    const inTop5Sum = Boolean(boss?.top5CountInSum || boss?.top5Base != null || hasTopWord);
    if (inTop5Sum) {
      top5ColLetters.push(col.colLetter);
    }

    // Số lượng Boss Top 5 mẫu số (dòng 3 cột TỔNG ĐIỂM):
    // CHỈ đếm 14 boss Top 5 bắt buộc — KHÔNG tính Veora, TOI, Tisiphone, Malruk, Malphas
    const inTop5Quota = boss ? Boolean(boss.top5Tag) : hasTopWord;
    if (inTop5Quota) {
      top5QuotaCount += 1;
    }

    // Tính tổng điểm 100% full boss trong ngày (hữu ích cho nhóm Full Lương)
    const sheetMax = Number(col.maxMemberScore);
    if (Number.isFinite(sheetMax) && sheetMax > 0) {
      fullDayScore += sheetMax;
    } else if (boss) {
      const parsedDrop = parseRow3DropNote(col.dropNote || '');
      const isInvBoss = /\bxl\b/i.test(String(col.bossTitle || '')) || state.invasionEnemy;
      const calc = calculateBossScore(boss, {
        dropCounts: parsedDrop.dropCounts,
        extraDropPoints: 0,
        timeStr: col.time || '',
        invasionEnemy: isInvBoss,
        multOverride: parsedDrop.multOverride || 'auto',
        clanRules: state.clanRules
      });
      fullDayScore += Number(calc.regular) || 0;
    } else {
      const fallbackVal = Number(col.sampleScore);
      if (Number.isFinite(fallbackVal) && fallbackVal > 0) fullDayScore += fallbackVal;
    }
  }

  return { totalBossCount, top5QuotaCount, top5ColLetters, fullDayScore: Math.round(fullDayScore) };
}

function updateSummaryPreview() {
  if (!dom.summaryPreviewText || !dom.btnBuildSummary) return;
  const stats = computeDaySummaryStats();
  if (stats.totalBossCount === 0 || !state.scriptUrl) {
    dom.summaryPreviewText.textContent = state.scriptUrl
      ? 'Chưa có cột boss nào trên tab hiện tại'
      : 'Kết nối Google Sheets để tạo cột TỔNG ĐIỂM cuối ngày';
    dom.btnBuildSummary.disabled = true;
    return;
  }
  const unfilled = state.sheetColumns.filter((c) => c.filledCount === 0).length;
  const warnTxt = unfilled > 0 ? ` · ⚠ ${unfilled} cột trống` : '';
  dom.summaryPreviewText.textContent = `Tổng ngày: ${stats.totalBossCount}(${stats.top5QuotaCount}) · Full 100%: ${stats.fullDayScore}đ${warnTxt}`;
  dom.btnBuildSummary.disabled = false;
}

async function handleBuildSummary() {
  if (!state.scriptUrl) {
    showToast('Cần kết nối Google Sheets trước!', 'error');
    return;
  }
  if (state.sheetColumns.length === 0) {
    showToast('Chưa có cột boss nào để tổng kết.', 'error');
    return;
  }

  // Đồng bộ nhanh trước khi tổng kết để không sót cột nào mới thêm
  dom.btnBuildSummary.disabled = true;
  dom.summaryBtnText.textContent = 'Đang đồng bộ & tạo cột TỔNG ĐIỂM...';
  try {
    await syncFromGoogleSheets(state.selectedSheet, true, { keepCurrentSelection: true });
    const stats = computeDaySummaryStats();
    const unfilledCols = state.sheetColumns.filter((c) => c.filledCount === 0);
    let unfilledNote = '';
    if (unfilledCols.length > 0) {
      const sampleList = unfilledCols
        .slice(0, 6)
        .map((c) => `${c.colLetter}: ${c.bossTitle}`)
        .join(', ');
      const more = unfilledCols.length > 6 ? ` (+${unfilledCols.length - 6} cột nữa)` : '';
      unfilledNote = `\n\n⚠ Cảnh báo: Còn ${unfilledCols.length} cột 0 người chạm (${sampleList}${more}).`;
    }

    const confirmMsg =
      `Tạo/cập nhật cột TỔNG ĐIỂM cuối ngày cho tab "${state.selectedSheet}"?\n\n` +
      `• Dòng 3 tổng boss: ${stats.totalBossCount}(${stats.top5QuotaCount})\n` +
      `• Điểm Full ngày (100% Boss): ${stats.fullDayScore}đ\n` +
      `• Công thức Top 5: =SUM(${stats.top5ColLetters.length} cột Boss Top 5)\n` +
      `• Công thức Mem thường: =SUM(tất cả ${stats.totalBossCount} cột)` +
      unfilledNote;

    if (!confirm(confirmMsg)) return;

    const resp = await callAppsScriptPost({
      action: 'buildSummary',
      sheetName: state.selectedSheet,
      totalBossCount: stats.totalBossCount,
      top5QuotaCount: stats.top5QuotaCount,
      top5ColLetters: stats.top5ColLetters
    });

    showToast(
      `✓ Đã tạo cột TỔNG ĐIỂM (${resp.summaryColLetter}): ${resp.totalBossCount}(${resp.top5QuotaCount}) · Full ngày: ${stats.fullDayScore}đ!`,
      'success',
      5000
    );
  } catch (err) {
    showToast(`Lỗi tổng kết ngày: ${err.message}`, 'error', 4500);
  } finally {
    dom.summaryBtnText.textContent = '🧮 Tổng kết ngày (Tạo cột TỔNG ĐIỂM)';
    updateSummaryPreview();
  }
}

function renderHistory() {
  const memberByRow = new Map(state.members.map((m) => [m.row, m.name]));
  updateSummaryPreview();

  if (state.sheetColumns.length > 0) {
    const total = state.sheetColumns.length;
    const filledCols = state.sheetColumns.filter((c) => c.filledCount > 0);
    const unfilledCols = state.sheetColumns.filter((c) => c.filledCount === 0);
    const pct = total > 0 ? Math.round((filledCols.length / total) * 100) : 0;

    dom.historyStats.textContent = `${filledCols.length} / ${total} cột đã chấm`;
    dom.progressPercent.textContent = `${pct}%`;
    dom.progressBarFill.style.width = `${pct}%`;

    dom.btnFilterUnfilled.textContent = `Chưa (${unfilledCols.length})`;
    dom.btnFilterFilled.textContent = `Xong (${filledCols.length})`;
    dom.btnFilterAll.textContent = `Tất cả (${total})`;

    document.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.hfilter === state.historyFilter);
    });

    const q = stripAccents(dom.historySearchInput.value);
    let list =
      state.historyFilter === 'unfilled'
        ? unfilledCols
        : state.historyFilter === 'filled'
          ? filledCols.slice().reverse()
          : state.sheetColumns;

    if (q) {
      list = list.filter((c) =>
        stripAccents(`${c.colLetter} ${c.bossTitle} ${c.time} ${c.dropNote}`).includes(q)
      );
    }

    if (list.length === 0) {
      dom.historyList.innerHTML = `<div class="empty-state">${
        state.historyFilter === 'unfilled' && !q
          ? '🎉 Đã chấm đủ 100% các cột boss trên tab này!'
          : 'Không có cột boss nào khớp bộ lọc.'
      }</div>`;
      return;
    }

    dom.historyList.innerHTML = '';
    for (const col of list) {
      const isFilled = col.filledCount > 0;
      const names = (col.memberRows || []).map((r) => memberByRow.get(r)).filter(Boolean);
      const preview = names.length > 0 ? names.slice(0, 4).join(', ') + (names.length > 4 ? ` +${names.length - 4}` : '') : '';

      const el = document.createElement('div');
      el.className = `history-item ${isFilled ? 'status-filled' : 'status-unfilled'}`;
      el.innerHTML = `
        <div class="history-main">
          <div class="history-title">
            <span class="col-pill">${escapeHtml(col.colLetter)}</span>
            <span>${escapeHtml(col.bossTitle)}</span>
            <span class="clock-mono">${escapeHtml(col.time || '')}</span>
            ${col.dropNote ? `<span class="row3-tag">${escapeHtml(col.dropNote)}</span>` : ''}
          </div>
          <div class="muted-xs mt-2">
            ${isFilled ? `${col.filledCount} người${col.sampleScore !== '' ? ` · ${col.sampleScore}đ` : ''}` : 'Chưa có điểm'}
          </div>
          ${preview ? `<div class="history-members-preview" title="${escapeHtml(names.join(', '))}">${escapeHtml(preview)}</div>` : ''}
        </div>
        <div class="history-actions">
          ${
            isFilled
              ? `<button class="btn-outline btn-xs" data-act="open">Sửa</button>
                 <button class="btn-outline btn-xs danger" data-act="clearScores" title="Xóa điểm cột này (giữ tiêu đề)">🧹</button>`
              : `<button class="btn-cta btn-sm" data-act="open">Chấm</button>`
          }
        </div>
      `;

      el.querySelector('[data-act="open"]').addEventListener('click', () => {
        loadQueueColumn(col.colIndex);
        switchTab('checkin');
      });
      const clrBtn = el.querySelector('[data-act="clearScores"]');
      if (clrBtn) clrBtn.addEventListener('click', () => clearColumnScoresOnly(col));
      dom.historyList.appendChild(el);
    }
    return;
  }

  // Fallback local mode
  const sheetItems = state.history.filter((h) => !state.selectedSheet || h.sheetName === state.selectedSheet);
  dom.historyStats.textContent = `Local: ${sheetItems.length} boss đã ghi`;
  dom.progressPercent.textContent = sheetItems.length > 0 ? '100%' : '0%';
  dom.progressBarFill.style.width = sheetItems.length > 0 ? '100%' : '0%';
  dom.btnFilterUnfilled.textContent = 'Chưa (0)';
  dom.btnFilterFilled.textContent = `Xong (${sheetItems.length})`;
  dom.btnFilterAll.textContent = `Tất cả (${sheetItems.length})`;

  if (sheetItems.length === 0) {
    dom.historyList.innerHTML = '<div class="empty-state">Chưa có lượt chấm công nào.</div>';
    return;
  }

  dom.historyList.innerHTML = '';
  for (const item of sheetItems.slice(0, 60)) {
    const el = document.createElement('div');
    el.className = 'history-item status-filled';
    el.innerHTML = `
      <div class="history-main">
        <div class="history-title">
          <span class="col-pill">${escapeHtml(item.colLetter || '?')}</span>
          <span>${escapeHtml(item.shortName || item.bossName)}</span>
          <span class="clock-mono">${escapeHtml(item.time || '')}</span>
        </div>
        <div class="muted-xs mt-2">${item.memberRows?.length || 0} người · ${item.regularScore}đ</div>
      </div>
      <div class="history-actions">
        <button class="btn-outline btn-xs" data-act="edit">Sửa</button>
        <button class="btn-outline btn-xs danger" data-act="del">✕</button>
      </div>
    `;
    el.querySelector('[data-act="edit"]').addEventListener('click', () => startEditHistory(item));
    el.querySelector('[data-act="del"]').addEventListener('click', () => deleteHistoryColumn(item));
    dom.historyList.appendChild(el);
  }
}

async function clearColumnScoresOnly(col) {
  if (!confirm(`Xóa điểm ở Cột ${col.colLetter} (${col.bossTitle} ${col.time || ''})?\n(Tiêu đề boss vẫn giữ nguyên)`)) return;
  try {
    if (state.scriptUrl) {
      await callAppsScriptPost({
        action: 'deleteBoss',
        sheetName: state.selectedSheet,
        colIndex: col.colIndex,
        scoresOnly: true
      });
    }
    col.filledCount = 0;
    col.memberRows = [];
    col.sampleScore = '';
    renderQueueControls();
    renderHistory();
    showToast(`Đã xóa điểm Cột ${col.colLetter}`, 'success');
  } catch (err) {
    showToast(`Lỗi xóa điểm: ${err.message}`, 'error', 4000);
  }
}

// ==================== TAB 4: LUẬT & BOSS (v2.7.0) ====================
function switchRulesSubTab(subName) {
  state.rulesSubTab = subName;
  document.querySelectorAll('#rulesSubNav .rsub-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.rsub === subName);
  });
  ['bosses', 'drops', 'style'].forEach((k) => {
    const el = document.getElementById(`rulesSub-${k}`);
    if (el) el.classList.toggle('hidden', k !== subName);
  });
  if (subName === 'drops') renderNightTimelineAndCalc();
  if (subName === 'style') renderStyleMiniSheet();
}

function renderNightTimelineAndCalc() {
  if (dom.nightTimeline24) {
    const on = dom.ruleNightEnabled.checked;
    const st = Math.max(0, Math.min(23, Number(dom.ruleNightStart.value) || 0));
    const en = Math.max(0, Math.min(24, Number(dom.ruleNightEnd.value) || 0));
    let html = '';
    for (let h = 0; h < 24; h++) {
      const isN = on && (st < en ? (h >= st && h < en) : (h >= st || h < en));
      html += `<div class="nt-hr ${isN ? 'is-night' : ''}" title="${h}:00"></div>`;
    }
    dom.nightTimeline24.innerHTML = html;
  }
  if (dom.ruleCalcText && dom.ruleCalcResult) {
    const doDo = Math.max(0, Number(dom.ruleDropDoDo.value) || 0);
    const isNight = dom.ruleNightEnabled.checked && Boolean(dom.ruleCalcNight?.checked);
    const mult = isNight ? 2 : 1;
    const sampleBoss = state.bosses.find((b) => b.id === 'phoenix') || state.bosses[0];
    const base = sampleBoss ? Number(sampleBoss.base) || 30 : 30;
    const bName = sampleBoss ? sampleBoss.shortName : 'Phoenix';
    const total = (base + doDo) * mult;
    dom.ruleCalcText.textContent = `${bName} (${base}đ) + 1 Đồ đỏ (+${doDo}đ)${isNight ? ' × Giờ đêm (x2)' : ''}`;
    dom.ruleCalcResult.textContent = `${total}đ`;
  }
}

function renderStyleMiniSheet() {
  if (!dom.styleMiniSheet) return;
  const boldHead = dom.styleBoldHeader.checked;
  const boldDrop = dom.styleBoldDrop.checked;
  const boldScore = dom.styleBoldScores.checked;
  const colorScore = dom.styleColorScores.checked;
  const top5Mark = dom.styleTop5Mark.value || 'text_top';
  const top5Bg = dom.styleTop5BgColor.value || '#fce5cd';
  const rawFs = Number(dom.styleFontSize.value);
  const fSize = rawFs >= 6 && rawFs <= 36 ? `${Math.min(14, Math.max(9, rawFs))}px` : '10.5px';

  const cols = [
    { title: 'Phoenix\n00:18', color: '#9900ff', xl: false, top5: true, drop: '1 Đỏ', dropBg: '#ea9999', t5Val: 2, memVal: 17 },
    { title: 'Rồng XL\n12:33', color: '#ff0000', xl: true, top5: true, drop: '1 CT/Mực', dropBg: '#b4a7d6', t5Val: 2, memVal: 15 },
    { title: 'Glaki\n03:29', color: '#0000ff', xl: false, top5: false, drop: 'x2', dropBg: '#d9ead3', t5Val: '', memVal: 6 },
    { title: 'Randor\n16:06', color: '#6aa84f', xl: false, top5: false, drop: '', dropBg: '#ffffff', t5Val: '', memVal: 2 }
  ];

  const row2 =
    `<tr><td class="ms-col-name" style="background:#c9daf8;text-align:center;">Tên/boss</td>` +
    cols
      .map((c) => {
        let bg = c.xl ? '#fce5cd' : '#f8fafc';
        let border = '';
        if (c.top5 && top5Mark === 'bg_fill' && !c.xl) bg = top5Bg;
        if (c.top5 && top5Mark === 'red_border') border = 'border:2px solid #ff0000;';
        return `<td style="color:${c.color};background:${bg};font-weight:${boldHead ? 700 : 400};font-size:${fSize};${border}">${c.title}</td>`;
      })
      .join('') +
    `</tr>`;

  const row3 =
    `<tr><td class="ms-col-name" style="background:#c9daf8;text-align:center;">Boss drop</td>` +
    cols
      .map((c) => {
        let txt = c.drop;
        if (c.top5 && top5Mark === 'text_top') txt = txt ? `${txt}\ntop` : 'top';
        return `<td style="background:${c.dropBg};color:#434343;font-weight:${boldDrop ? 700 : 400};font-size:${fSize};">${txt}</td>`;
      })
      .join('') +
    `</tr>`;

  const rowT5 =
    `<tr><td class="ms-col-name t5">★ Top 5</td>` +
    cols
      .map((c) => {
        const scColor = colorScore ? c.color : '#434343';
        return `<td style="color:${scColor};font-weight:${boldScore ? 700 : 400};font-size:${fSize};">${c.t5Val}</td>`;
      })
      .join('') +
    `</tr>`;

  const rowMem =
    `<tr><td class="ms-col-name">Thành viên</td>` +
    cols
      .map((c) => {
        const scColor = colorScore ? c.color : '#434343';
        return `<td style="color:${scColor};font-weight:${boldScore ? 700 : 400};font-size:${fSize};">${c.memVal}</td>`;
      })
      .join('') +
    `</tr>`;

  dom.styleMiniSheet.innerHTML = row2 + row3 + rowT5 + rowMem;
}

function renderClanRulesInputs() {
  dom.ruleNightEnabled.checked = Boolean(state.clanRules.nightEnabled);
  dom.ruleNightStart.value = state.clanRules.nightStartHour ?? 2;
  dom.ruleNightEnd.value = state.clanRules.nightEndHour ?? 6;
  dom.ruleDropHonDo.value = getDropPointValue('hon_do', state.clanRules);
  dom.ruleDropDoDo.value = getDropPointValue('do_do', state.clanRules);
  dom.ruleDropHonTim.value = getDropPointValue('hon_tim', state.clanRules);
  dom.ruleDropManhCt.value = getDropPointValue('manh_ct', state.clanRules);
  dom.ruleDropDoTim.value = getDropPointValue('do_tim', state.clanRules);

  dom.styleBoldHeader.checked = state.sheetStyle.boldHeader !== false;
  dom.styleBoldDrop.checked = state.sheetStyle.boldDrop !== false;
  dom.styleBoldScores.checked = state.sheetStyle.boldScores === true;
  dom.styleColorScores.checked = state.sheetStyle.colorScores === true;
  dom.styleTop5Mark.value = state.sheetStyle.top5Mark || 'text_top';
  dom.styleTop5BgColor.value = state.sheetStyle.top5BgColor || '#fce5cd';
  dom.styleTop5BgColor.classList.toggle('hidden', dom.styleTop5Mark.value !== 'bg_fill');
  dom.styleFontSize.value = state.sheetStyle.fontSize || '';

  renderNightTimelineAndCalc();
  renderStyleMiniSheet();
}

function classifyBossColorBucket(b) {
  const c = String(b.sheetColor || '').toLowerCase();
  if (c === '#9900ff') return 'purple';
  if (c === '#ff0000' || c === '#e65100') return 'red';
  if (c === '#0000ff') return 'blue';
  if (c === '#6aa84f') return 'green';
  return 'white';
}

function openBossEditor(boss = null) {
  state.editingBossId = boss ? boss.id : '__new__';
  dom.bossEditorTitle.textContent = boss ? `✏️ Sửa Boss: ${boss.name}` : '➕ Thêm Boss mới';
  dom.edBossName.value = boss ? boss.name : '';
  dom.edBossShort.value = boss ? boss.shortName : '';
  dom.edBossBase.value = boss ? boss.base : 10;
  dom.edBossInvasion.value = boss && boss.invasion != null ? boss.invasion : '';
  dom.edBossTop5.value = boss && boss.top5Base != null ? boss.top5Base : '';
  dom.edBossNightMult.value = String(boss?.nightMult || 2);
  dom.edBossTop5Mode.value = boss?.top5Tag ? 'required' : (boss?.top5CountInSum || boss?.top5Base != null) ? 'special' : 'none';
  if (dom.edBossWhiteTool) dom.edBossWhiteTool.checked = Boolean(boss?.isWhiteToolBoss);

  const color = (boss?.sheetColor || '#434343').toLowerCase();
  dom.edBossColorCustom.value = /^#[0-9a-f]{6}$/i.test(color) ? color : '#434343';
  dom.edBossColorDots.querySelectorAll('.cdot').forEach((d) => {
    d.classList.toggle('active', d.dataset.color === color);
  });
  dom.btnDeleteBoss.classList.toggle('hidden', !boss);
  dom.bossEditorDrawer.classList.remove('hidden');
  dom.edBossName.focus();
}

function closeBossEditor() {
  state.editingBossId = null;
  dom.bossEditorDrawer.classList.add('hidden');
}

function renderBossConfigList() {
  dom.bossConfigCount.textContent = state.bosses.length;
  const q = stripAccents(dom.bossConfigSearch.value);
  const tf = state.bossTierFilter || 'all';

  const filtered = state.bosses.filter((b) => {
    if (q && !(stripAccents(b.name).includes(q) || stripAccents(b.shortName).includes(q))) return false;
    if (tf === 'top5') return Boolean(b.top5Tag || b.top5CountInSum || b.top5Base != null);
    if (tf !== 'all') return classifyBossColorBucket(b) === tf;
    return true;
  });

  dom.bossConfigList.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'bt-row bt-head';
  head.innerHTML = `
    <span></span>
    <span>Tên Boss (Màu chữ Sheet)</span>
    <span>Cột</span>
    <span>Mem</span>
    <span class="bt-wide-only">XL</span>
    <span class="bt-wide-only">Top 5</span>
    <span></span>
  `;
  dom.bossConfigList.appendChild(head);

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'Không tìm thấy boss khớp bộ lọc.';
    dom.bossConfigList.appendChild(empty);
    return;
  }

  for (const b of filtered) {
    const color = b.sheetColor || '#434343';
    const isReq = Boolean(b.top5Tag);
    const isSp = !isReq && Boolean(b.top5CountInSum || b.top5Base != null);
    const t5Tag = isReq
      ? '<span class="bt-t5-tag">★ TOP 5</span>'
      : isSp
        ? '<span class="bt-t5-tag sp">★ Top5 ĐB</span>'
        : b.isWhiteToolBoss
          ? '<span class="batch-tool-tag">🤖 Tool</span>'
          : '';

    const row = document.createElement('div');
    row.className = 'bt-row';
    row.innerHTML = `
      <span class="bt-swatch" style="background:${escapeHtml(color)}"></span>
      <div class="min-w-0">
        <div class="bt-name truncate" style="color:${escapeHtml(color)}">${escapeHtml(b.name)}</div>
        <div class="bt-sub">Đêm x${b.nightMult || 2}${t5Tag ? ' · ' + t5Tag : ''}</div>
      </div>
      <div class="truncate" style="font-weight:700">${escapeHtml(b.shortName)}</div>
      <div><strong>${b.base}đ</strong></div>
      <div class="bt-wide-only muted-xs">${b.invasion != null ? `${b.invasion}đ` : '—'}</div>
      <div class="bt-wide-only">${b.top5Base != null ? `<strong>${b.top5Base}</strong>` : '—'}</div>
      <div><button type="button" class="btn-outline btn-xs">Sửa</button></div>
    `;
    row.addEventListener('click', () => openBossEditor(b));
    dom.bossConfigList.appendChild(row);
  }
}

// ==================== EXPORT / IMPORT CLAN CONFIG (JSON) ====================
function exportClanConfigJson() {
  const payload = {
    schema: 'l2m-boss-attendance-clan-config',
    version: '2.8',
    exportedAt: new Date().toISOString(),
    clanRules: state.clanRules,
    sheetStyle: state.sheetStyle,
    bosses: state.bosses,
    presets: state.presets,
    ocrAliases: state.ocrAliases
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `l2m-clan-config-${getTodayDateStr()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('📤 Đã tải xuống file cấu hình Clan (JSON)!', 'success');
}

async function importClanConfigJson(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed.bosses) || parsed.bosses.length === 0) {
      throw new Error('File JSON không chứa danh sách Boss hợp lệ.');
    }
    state.bosses = parsed.bosses;
    if (parsed.clanRules) {
      state.clanRules = {
        ...structuredClone(DEFAULT_CLAN_RULES),
        ...parsed.clanRules,
        dropPoints: { ...DEFAULT_CLAN_RULES.dropPoints, ...(parsed.clanRules.dropPoints || {}) }
      };
    }
    if (parsed.sheetStyle && typeof parsed.sheetStyle === 'object') {
      state.sheetStyle = { ...structuredClone(DEFAULT_SHEET_STYLE), ...parsed.sheetStyle };
    }
    if (Array.isArray(parsed.presets)) {
      state.presets = parsed.presets;
    }
    if (parsed.ocrAliases && typeof parsed.ocrAliases === 'object') {
      state.ocrAliases = { ...state.ocrAliases, ...parsed.ocrAliases };
    }
    await saveStorage({
      bosses: state.bosses,
      clanRules: state.clanRules,
      rulesSchemaVersion: RULES_SCHEMA_VERSION,
      sheetStyle: state.sheetStyle,
      presets: state.presets,
      ocrAliases: state.ocrAliases
    });
    renderClanRulesInputs();
    renderBossConfigList();
    renderPresets();
    renderOcrAliasList();
    renderDrops();
    updateScorePreview();
    showToast(`📥 Đã nhập cấu hình Clan (${state.bosses.length} boss)!`, 'success', 3200);
  } catch (err) {
    showToast(`Lỗi nhập JSON: ${err.message}`, 'error', 4000);
  }
}

// ==================== BOSS DROPDOWN ====================
function getFilteredBosses(query) {
  const q = stripAccents(query);
  if (!q) return state.bosses.slice(0, 25);
  return state.bosses.filter((b) =>
    [b.name, b.shortName, ...(b.aliases || [])].map(stripAccents).join(' ').includes(q)
  );
}

function showBossDropdown() {
  const matches = getFilteredBosses(dom.bossSearchInput.value);
  dom.bossDropdown.innerHTML = '';
  state.dropdownIndex = matches.length > 0 ? 0 : -1;

  if (matches.length === 0) {
    dom.bossDropdown.innerHTML = '<div class="dropdown-item">Không tìm thấy boss</div>';
    dom.bossDropdown.classList.remove('hidden');
    return;
  }

  matches.forEach((b, idx) => {
    const item = document.createElement('div');
    item.className = `dropdown-item ${idx === 0 ? 'highlighted' : ''}`;
    const invText = b.invasion != null ? ` / XL:${b.invasion}` : '';
    item.innerHTML = `
      <span>
        <span style="color:${TIER_META[b.tier]?.badgeBg || '#94a3b8'}">●</span>
        <strong>${escapeHtml(b.name)}</strong>
        <span class="muted-xs">(${escapeHtml(b.shortName)})</span>
      </span>
      <span class="pts">${b.base}đ${invText} · x${b.nightMult}</span>
    `;
    item.addEventListener('mousedown', (e) => {
      e.preventDefault();
      selectBoss(b.id);
    });
    dom.bossDropdown.appendChild(item);
  });
  dom.bossDropdown.classList.remove('hidden');
}

// ==================== PARTICIPANT OCR (MULTI-IMAGE + MALRUK >500k) ====================
let ocrPendingJobs = 0;

async function handleImageBlobs(blobs) {
  const imageBlobs = Array.from(blobs || []).filter((b) => b && (!b.type || b.type.startsWith('image/')));
  if (imageBlobs.length === 0) return;

  if (!state.geminiKey) {
    showToast('Vào Cài đặt nhập Gemini API Key (miễn phí) để quét ảnh!', 'error', 3600);
    return;
  }
  if (state.members.length === 0) {
    showToast('Cần tải danh sách thành viên trước khi quét ảnh.', 'error');
    return;
  }

  const wasReplaceMode = !state.ocrAppendMode;
  if (wasReplaceMode) {
    state.selectedMemberRows.clear();
    state.malruk500kRows.clear();
    state.ocrUncertain = [];
    state.ocrScanCount = 0;
    resetOcrAudit();
    renderMembers();
    renderOcrSummary();
    renderOcrUncertain();
  }
  state.ocrAppendMode = true;
  renderOcrMode();

  ocrPendingJobs += 1;
  dom.ocrDropzone.classList.add('scanning');
  dom.ocrStatusText.textContent = `Đang đọc ${imageBlobs.length} ảnh bằng Gemini Vision...`;

  try {
    const base64DataUrls = await Promise.all(imageBlobs.map((b) => blobToDataUrl(b)));
    const rosterNames = state.members.map((m) => m.name);
    const currentBoss = getSelectedBoss();
    const isMalrukBoss = currentBoss?.specialRule === 'malruk_500k';

    const result = await scanScreenshotsWithGemini({
      apiKey: state.geminiKey,
      model: state.geminiModel,
      base64DataUrls,
      rosterNames,
      extractDamage: isMalrukBoss
    });

    if (result.usedModel && result.usedModel !== state.geminiModel) {
      state.geminiModel = result.usedModel;
      ensureModelOption(result.usedModel);
      dom.settingGeminiModel.value = result.usedModel;
      saveStorage({ geminiModel: result.usedModel });
    }

    state.ocrScanCount += imageBlobs.length;

    if (result.bossName && !state.selectedBossId && state.workMode !== 'queue') {
      const matchedBoss = matchBossByName(result.bossName, state.bosses, { timeStr: result.time });
      if (matchedBoss) selectBoss(matchedBoss.id, { keepSelections: true });
    }
    if (result.time && /^\d{1,2}:\d{2}$/.test(result.time) && state.workMode !== 'queue') {
      dom.bossTimeInput.value = parseTimeStr(result.time).formatted;
      updateScorePreview();
    }

    const { matched, uncertain, stats } = matchNamesToRoster(
      result.players,
      state.members,
      state.ocrAliases
    );
    let newlyAdded = 0;
    for (const m of matched) {
      const rk = normalizeForOCR(m.rawName) || stripAccents(m.rawName);
      if (rk && !state.ocrAudit.rawSeen.has(rk)) {
        state.ocrAudit.rawSeen.add(rk);
        if (state.ocrAudit.matchedRows.has(m.member.row)) {
          state.ocrAudit.overlapMergedCount += 1;
        } else {
          state.ocrAudit.matchedRows.add(m.member.row);
          if (m.viaAlias) state.ocrAudit.learnedHits += 1;
        }
      }
      if (!state.selectedMemberRows.has(m.member.row)) {
        state.selectedMemberRows.add(m.member.row);
        newlyAdded += 1;
      }
    }

    if (isMalrukBoss && Array.isArray(result.playerDamages) && result.playerDamages.length > 0) {
      const overNames = result.playerDamages
        .filter((d) => d.damage != null && d.damage > 500000)
        .map((d) => d.name);
      if (overNames.length > 0) {
        const overMatched = matchNamesToRoster(overNames, state.members, state.ocrAliases).matched;
        for (const om of overMatched) {
          state.selectedMemberRows.add(om.member.row);
          state.malruk500kRows.add(om.member.row);
        }
      }
    }

    for (const u of uncertain) {
      const rk = normalizeForOCR(u.rawName) || stripAccents(u.rawName);
      if (rk && !state.ocrAudit.rawSeen.has(rk)) {
        state.ocrAudit.rawSeen.add(rk);
      }
      if (!state.ocrUncertain.some((x) => x.rawName === u.rawName)) {
        state.ocrUncertain.push(u);
      }
    }

    renderMembers();
    renderOcrSummary();
    renderOcrUncertain();

    const dmgNote = isMalrukBoss ? ` · ${state.malruk500kRows.size} người >500k` : '';
    const batchRaw = stats?.totalInput ?? (matched.length + uncertain.length);
    dom.ocrStatusText.textContent = `✓ Đã quét ${state.ocrScanCount} ảnh — ${state.selectedMemberRows.size} người (+${newlyAdded})${dmgNote}`;
    showToast(
      `AI đọc ${batchRaw} dòng = Khớp ${matched.length} + Chưa khớp ${uncertain.length}${dmgNote}`,
      uncertain.length > 0 ? 'info' : 'success',
      3200
    );
  } catch (err) {
    if (wasReplaceMode && state.ocrScanCount === 0) {
      state.ocrAppendMode = false;
      renderOcrMode();
    }
    dom.ocrStatusText.textContent = `✕ ${err.message}`;
    showToast(err.message, 'error', 4000);
  } finally {
    ocrPendingJobs = Math.max(0, ocrPendingJobs - 1);
    if (ocrPendingJobs === 0) dom.ocrDropzone.classList.remove('scanning');
  }
}

// ==================== SUBMIT / EDIT / DELETE ====================
async function submitBossColumn() {
  const boss = getSelectedBoss();
  if (!boss || state.selectedMemberRows.size === 0 || state.isSubmitting) return;

  const timeParsed = parseTimeStr(dom.bossTimeInput.value);
  dom.bossTimeInput.value = timeParsed.formatted;
  const dateStr = dom.bossDateInput.value || getTodayDateStr();
  const scoreRes = getCurrentScoreResult();

  const entries = [];
  for (const row of state.selectedMemberRows) {
    const member = state.members.find((m) => m.row === row);
    if (!member) continue;
    entries.push({
      row: member.row,
      name: member.name,
      score: getMemberFinalScore(member, scoreRes, boss, state.malruk500kRows)
    });
  }

  const queueCol = !state.editingEntry ? getActiveQueueColumn() : null;
  const actionType = state.editingEntry ? 'updateBoss' : queueCol ? 'fillColumn' : 'addBoss';
  const isInvasionCol = queueCol
    ? Boolean(/\bxl\b/i.test(queueCol.bossTitle || '') || boss.id === 'rong_xl' || boss.id === 'orfen_xl')
    : Boolean(state.invasionEnemy || boss.id === 'rong_xl' || boss.id === 'orfen_xl');
  let finalBossTitle = boss.shortName;
  if (isInvasionCol && !queueCol && !/\bxl\b/i.test(finalBossTitle)) {
    finalBossTitle = `${finalBossTitle} XL`;
  }

  const payload = {
    action: actionType,
    sheetName: state.selectedSheet,
    colIndex: state.editingEntry ? state.editingEntry.colIndex : queueCol ? queueCol.colIndex : undefined,
    preserveHeader: Boolean(queueCol),
    bossTitle: finalBossTitle,
    time: timeParsed.formatted,
    dropNote: scoreRes.row3Text,
    fontColor: boss.sheetColor || '#434343',
    isTop5Tag: Boolean(boss.top5Tag),
    isInvasion: isInvasionCol,
    sheetStyle: state.sheetStyle,
    entries
  };

  state.isSubmitting = true;
  updateFooter();

  try {
    let colIndex = state.editingEntry?.colIndex || queueCol?.colIndex || state.history.length + 3;
    let colLetter = state.editingEntry?.colLetter || queueCol?.colLetter || 'LOCAL';

    if (state.scriptUrl) {
      const resp = await callAppsScriptPost(payload);
      colIndex = resp.colIndex;
      colLetter = resp.colLetter;
    }

    const submittedRows = Array.from(state.selectedMemberRows);
    const historyItem = {
      id: state.editingEntry?.id || (queueCol ? `sheet_${state.selectedSheet}_${colIndex}` : `log_${Date.now()}`),
      colIndex,
      colLetter,
      sheetName: state.selectedSheet || 'Local',
      bossId: boss.id,
      bossName: boss.name,
      shortName: boss.shortName,
      time: timeParsed.formatted,
      date: dateStr,
      row3Text: scoreRes.row3Text,
      regularScore: scoreRes.regularScore,
      memberRows: submittedRows,
      malruk500kRows: Array.from(state.malruk500kRows),
      dropCounts: { ...state.dropCounts },
      extraDropPoints: Number(dom.extraDropInput.value) || 0,
      invasionEnemy: state.invasionEnemy,
      multOverride: dom.multOverrideSelect.value,
      timestamp: Date.now()
    };

    const existingIdx = state.history.findIndex(
      (h) => h.id === historyItem.id || (h.sheetName === historyItem.sheetName && h.colIndex === colIndex)
    );
    if (existingIdx >= 0) state.history[existingIdx] = historyItem;
    else state.history.unshift(historyItem);

    if (queueCol) {
      queueCol.filledCount = submittedRows.length;
      queueCol.memberRows = submittedRows;
      queueCol.dropNote = scoreRes.row3Text || queueCol.dropNote;
      queueCol.sampleScore = scoreRes.regularScore;
    } else if (!state.editingEntry && state.scriptUrl) {
      state.sheetColumns.push({
        colIndex,
        colLetter,
        bossTitle: boss.shortName,
        time: timeParsed.formatted,
        dropNote: scoreRes.row3Text,
        filledCount: submittedRows.length,
        memberRows: submittedRows,
        sampleScore: scoreRes.regularScore
      });
    }

    state.lastSubmittedRows = submittedRows;
    state.recentBossIds = [boss.id, ...state.recentBossIds.filter((id) => id !== boss.id)].slice(0, 6);

    await saveStorage({
      history: state.history.slice(0, 150),
      lastSubmittedRows: state.lastSubmittedRows,
      recentBossIds: state.recentBossIds
    });

    if (queueCol) {
      const nextCol = findNextUnfilledColumn(queueCol.colIndex);
      if (nextCol) {
        loadQueueColumn(nextCol.colIndex, true);
        showToast(`✓ Ghi Cột ${colLetter} (${entries.length} ng) → Tiếp: ${nextCol.colLetter} (${nextCol.bossTitle})`, 'success', 3000);
      } else {
        clearSelectionAndOcr();
        renderQueueControls();
        renderMembers();
        showToast(`🎉 Đã chấm xong toàn bộ các cột trên Sheet!`, 'success', 3800);
      }
    } else {
      showToast(`✓ Đã ghi ${boss.shortName} vào Cột ${colLetter} (${entries.length} ng)`, 'success');
      resetFormAfterSubmit();
    }

    renderRecentBosses();
    renderHistory();
  } catch (err) {
    showToast(`✕ Ghi Sheet thất bại: ${err.message}`, 'error', 4500);
  } finally {
    state.isSubmitting = false;
    updateFooter();
  }
}

function resetFormAfterSubmit() {
  state.editingEntry = null;
  dom.editModeBanner.classList.add('hidden');
  state.selectedBossId = null;
  dom.bossSearchInput.value = '';
  dom.malrukHint.classList.add('hidden');
  state.dropCounts = {};
  dom.extraDropInput.value = '0';
  dom.manualBaseInput.value = '';
  dom.multOverrideSelect.value = 'auto';

  clearSelectionAndOcr();
  setCurrentTime();
  renderQueueControls();
  renderDrops();
  renderMembers();
  checkDuplicateBoss();
}

function startEditHistory(item) {
  state.editingEntry = item;
  dom.editColLabel.textContent = `${item.colLetter} (${item.shortName} ${item.time})`;
  dom.editModeBanner.classList.remove('hidden');

  clearSelectionAndOcr();
  if (item.bossId) selectBoss(item.bossId, { keepSelections: true });
  dom.bossTimeInput.value = item.time || parseTimeStr('').formatted;
  dom.bossDateInput.value = item.date || getTodayDateStr();
  const parsedDrop = parseRow3DropNote(item.row3Text);
  state.dropCounts = Object.keys(item.dropCounts || {}).length > 0 ? { ...item.dropCounts } : parsedDrop.dropCounts;
  dom.multOverrideSelect.value = item.multOverride && item.multOverride !== 'auto' ? item.multOverride : parsedDrop.multOverride;
  dom.extraDropInput.value = String(item.extraDropPoints || 0);
  state.selectedMemberRows = new Set(item.memberRows || []);
  state.malruk500kRows = new Set(item.malruk500kRows || []);

  renderDrops();
  renderMembers();
  updateScorePreview();
  switchTab('checkin');
}

async function deleteHistoryColumn(item) {
  if (!confirm(`Xóa cột ${item.colLetter} (${item.shortName} ${item.time})?`)) return;
  try {
    if (state.scriptUrl && item.colIndex) {
      await callAppsScriptPost({ action: 'deleteBoss', sheetName: item.sheetName || state.selectedSheet, colIndex: item.colIndex });
    }
    state.history = state.history.filter((h) => h.id !== item.id);
    await saveStorage({ history: state.history });
    renderHistory();
    showToast(`Đã xóa cột ${item.colLetter}`, 'success');
  } catch (err) {
    showToast(`Lỗi xóa cột: ${err.message}`, 'error');
  }
}

// ==================== TAB NAVIGATION (SLIDING PILL) ====================
function switchTab(tabName) {
  state.activeTab = tabName;
  const idxMap = { batch: 0, checkin: 1, history: 2, rules: 3, settings: 4 };
  const idx = idxMap[tabName] ?? 1;
  dom.segIndicator.style.transform = `translateX(${idx * 100}%)`;

  // Tự mở rộng khung Web App khi xem Luật & Boss hoặc Tiến độ
  document.body.classList.toggle('wide-tab-active', tabName === 'rules' || tabName === 'history');

  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tabName}`);
  });

  if (tabName === 'batch') renderBatchList();
  if (tabName === 'history') {
    renderHistory();
    if (state.scriptUrl && Date.now() - state.lastSyncTs > 4000) {
      syncFromGoogleSheets(state.selectedSheet, true, { keepCurrentSelection: true });
    }
  }
  if (tabName === 'rules') {
    renderClanRulesInputs();
    renderBossConfigList();
  }
  if (tabName === 'settings') {
    renderPresets();
    renderOcrAliasList();
  }
}

// ==================== BATCH BOSS HEADER CREATOR (CHUNKED + TOPO SORT) ====================
function computeAutoDropNoteForBatch(boss, timeStr, dropHint = '') {
  const parts = [];
  const cleanHint = String(dropHint || '')
    .replace(/\bxl\b/gi, '')
    .replace(/\bx\s*(2|4)\b/gi, '')
    .replace(/\btop\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleanHint) parts.push(cleanHint);
  if (timeStr && isNightWindow(timeStr, state.clanRules)) {
    const mult = boss?.nightMult || 2;
    if (mult > 1) parts.push(`x${mult}`);
  }
  if (boss?.top5Tag && (state.sheetStyle.top5Mark || 'text_top') === 'text_top') {
    parts.push('top');
  }
  return parts.join(' ').trim();
}

function findExistingSheetDupCol(boss, rawName, timeStr) {
  const normTime = timeStr ? parseTimeStr(timeStr).formatted : '';
  const wantTitle = stripAccents(boss?.shortName || rawName || '');
  if (!wantTitle) return null;

  for (const col of state.sheetColumns) {
    const colBoss = matchBossByName(col.bossTitle, state.bosses, { timeStr: col.time });
    const sameBoss = (boss && colBoss && boss.id === colBoss.id) || stripAccents(col.bossTitle) === wantTitle;
    if (!sameBoss) continue;
    const colTime = col.time ? parseTimeStr(col.time).formatted : '';
    if (normTime && colTime && normTime === colTime) return col.colLetter;
  }
  return null;
}

function refreshBatchDuplicates() {
  for (const item of state.batchItems) {
    const boss = state.bosses.find((b) => b.id === item.bossId) || null;
    item.dupColLetter = findExistingSheetDupCol(boss, item.rawName, item.time);
  }
}

function makeBatchItemKey(item) {
  const bossPart = item.bossId || stripAccents(item.rawName || item.shortName || '');
  return `${bossPart}|${item.date || ''}|${item.time || ''}`;
}

function makeDateTimeCmp(date, time) {
  return `${date || '9999-99-99'} ${time || '99:99'}`;
}

async function handleBatchHistoryImages(blobs) {
  const imageBlobs = Array.from(blobs || []).filter((b) => b && (!b.type || b.type.startsWith('image/')));
  if (imageBlobs.length === 0) return;

  if (!state.geminiKey) {
    showToast('Vào Cài đặt nhập Gemini API Key để quét Lịch sử Boss!', 'error', 4000);
    return;
  }

  dom.batchDropzone.classList.add('scanning');
  const CHUNK_SIZE = 4;
  let totalRowsRead = 0;
  let added = 0;
  let skippedOverlap = 0;

  try {
    const allDataUrls = await Promise.all(imageBlobs.map((b) => blobToDataUrl(b)));

    for (let start = 0; start < allDataUrls.length; start += CHUNK_SIZE) {
      const end = Math.min(allDataUrls.length, start + CHUNK_SIZE);
      const chunk = allDataUrls.slice(start, end);
      dom.batchStatusText.textContent = `Đang đọc ảnh ${start + 1}–${end} / ${allDataUrls.length}...`;

      const result = await scanBossHistoryWithGemini({
        apiKey: state.geminiKey,
        model: state.geminiModel,
        base64DataUrls: chunk,
        knownBosses: state.bosses
      });

      if (result.usedModel && result.usedModel !== state.geminiModel) {
        state.geminiModel = result.usedModel;
        ensureModelOption(result.usedModel);
        dom.settingGeminiModel.value = result.usedModel;
        saveStorage({ geminiModel: result.usedModel });
      }

      for (let pIdx = 0; pIdx < (result.pages || []).length; pIdx++) {
        const page = result.pages[pIdx];
        const rawEntries = Array.isArray(page.entries) ? page.entries : [];
        if (rawEntries.length === 0) continue;
        totalRowsRead += rawEntries.length;

        // Quét đồ rơi + huy hiệu Xâm Lược tím trực tiếp bằng Canvas (NCC pixel — 0% AI đoán mò)
        const pageDataUrl = chunk[page.imageIndex] ?? chunk[pIdx] ?? null;
        if (pageDataUrl) {
          try {
            const cvRes = await analyzeBossHistoryPageWithCanvas(pageDataUrl, rawEntries);
            for (let ei = 0; ei < rawEntries.length; ei++) {
              rawEntries[ei].dropHint = cvRes.drops[ei] || '';
              rawEntries[ei].canvasInvasionBadge = cvRes.invasionBadges[ei];
            }
          } catch (cvErr) {
            console.warn('Canvas drop/badge detection skipped:', cvErr);
          }
        }

        const bottomUp = rawEntries.slice().reverse();
        let pageMinDt = '9999-99-99 99:99';
        let pageMaxDt = '0000-00-00 00:00';
        const prepared = bottomUp.map((entry, posIdx) => {
          const timeFormatted = entry.time ? parseTimeStr(entry.time).formatted : '';
          const literalXlText = /\bxam\s*luoc\b|\bxl\b/.test(stripAccents(entry.bossName));
          // Ưu tiên kết quả quét huy hiệu tím bằng Canvas (true/false chắc chắn), dự phòng Gemini khi null
          let isInvasion =
            entry.canvasInvasionBadge !== null && entry.canvasInvasionBadge !== undefined
              ? Boolean(entry.canvasInvasionBadge)
              : Boolean(entry.isInvasion);
          if (literalXlText) isInvasion = true;

          // Rào chắn lịch Xâm Lược: cổng XL chỉ mở Thứ 2, 4, 6 từ 08:00 trở đi -> không bao giờ nhầm boss 0-8h hoặc T3/T5/T7/CN!
          if (isInvasion && !literalXlText) {
            if (timeFormatted && parseTimeStr(timeFormatted).hours < 8) {
              isInvasion = false;
            } else if (entry.date && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && !isInvasionSchedule(entry.date, timeFormatted || '12:00')) {
              isInvasion = false;
            }
          }

          const matchedBoss = matchBossByName(entry.bossName, state.bosses, {
            isInvasion,
            timeStr: timeFormatted,
            dateStr: entry.date
          });
          const dt = makeDateTimeCmp(entry.date, timeFormatted);
          if (entry.time) {
            if (dt < pageMinDt) pageMinDt = dt;
            if (dt > pageMaxDt) pageMaxDt = dt;
          }
          return { entry, isInvasion, matchedBoss, timeFormatted, posIdx };
        });

        let prevKey = null;
        for (const p of prepared) {
          const { entry, isInvasion, matchedBoss, timeFormatted, posIdx } = p;
          const bossPart = matchedBoss ? matchedBoss.id : stripAccents(entry.bossName);

          let existing = state.batchItems.find((it) => {
            const itBoss = it.bossId || stripAccents(it.rawName);
            return itBoss === bossPart && it.time === timeFormatted && (!entry.date || !it.date || it.date === entry.date);
          });

          if (existing) {
            skippedOverlap++;
            if (!existing.date && entry.date) existing.date = entry.date;
            if (isInvasion && !existing.isInvasion) existing.isInvasion = true;
            if (existing.participantCount == null && entry.participantCount != null) existing.participantCount = entry.participantCount;
            if (!existing.dropNote && entry.dropHint) {
              existing.dropNote = computeAutoDropNoteForBatch(matchedBoss, timeFormatted, entry.dropHint);
            }
            const existingKey = makeBatchItemKey(existing);
            if (prevKey && prevKey !== existingKey) state.batchEdges.push([prevKey, existingKey]);
            prevKey = existingKey;
          } else {
            const dupCol = findExistingSheetDupCol(matchedBoss, entry.bossName, timeFormatted);
            const toolRule = evaluateWhiteToolBossRule(matchedBoss, {
              dayMode: state.dayMode,
              timeStr: timeFormatted,
              maintOpenTime: state.maintOpenTime
            });
            const newItem = {
              id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              bossId: matchedBoss ? matchedBoss.id : '',
              rawName: entry.bossName,
              shortName: matchedBoss ? matchedBoss.shortName : entry.bossName,
              isInvasion,
              date: entry.date || '',
              time: timeFormatted,
              participantCount: entry.participantCount,
              pageMinDt,
              pageMaxDt,
              posInPage: posIdx,
              dropNote: computeAutoDropNoteForBatch(matchedBoss, timeFormatted, entry.dropHint),
              fontColor: matchedBoss ? matchedBoss.sheetColor || '#000000' : '#000000',
              checked: !dupCol && !toolRule.skipped,
              manualCheckOverride: false,
              toolSkipped: toolRule.skipped,
              toolReason: toolRule.reason,
              dupColLetter: dupCol
            };
            state.batchItems.push(newItem);
            added++;
            const newKey = makeBatchItemKey(newItem);
            if (prevKey && prevKey !== newKey) state.batchEdges.push([prevKey, newKey]);
            prevKey = newKey;
          }
        }
      }

      // Lưu số người tham gia đọc từ ảnh Lịch sử để đối chiếu ngay ở Tab 2. Chấm
      let savedAnyHint = false;
      for (const item of state.batchItems) {
        if (item.participantCount != null && item.participantCount > 0) {
          recordParticipantHint({
            sheetName: state.selectedSheet,
            bossId: item.bossId,
            shortName: item.shortName || item.rawName,
            timeStr: item.time,
            count: item.participantCount
          });
          savedAnyHint = true;
        }
      }
      if (savedAnyHint) pruneAndSaveParticipantHints();

      sortBatchItemsByTime();
      renderBatchList();
    }

    dom.batchStatusText.textContent = `✓ Đọc ${imageBlobs.length} ảnh (${totalRowsRead} dòng) — +${added} boss mới${skippedOverlap ? `, gộp ${skippedOverlap} trùng` : ''}`;
    showToast(`Đã đọc ${imageBlobs.length} ảnh (+${added} boss xếp chuẩn)!`, 'success');
  } catch (err) {
    dom.batchStatusText.textContent = `✕ ${err.message}`;
    showToast(err.message, 'error', 4500);
  } finally {
    dom.batchDropzone.classList.remove('scanning');
  }
}

function sortBatchItemsByTime() {
  if (state.batchItems.length <= 1) return;
  const itemByKey = new Map();
  const keys = [];
  for (const item of state.batchItems) {
    const k = makeBatchItemKey(item);
    if (!itemByKey.has(k)) {
      itemByKey.set(k, item);
      keys.push(k);
    }
  }

  const adj = new Map();
  const indeg = new Map();
  for (const k of keys) {
    adj.set(k, new Set());
    indeg.set(k, 0);
  }

  for (const [u, v] of state.batchEdges) {
    if (!itemByKey.has(u) || !itemByKey.has(v) || u === v) continue;
    const itemU = itemByKey.get(u);
    const itemV = itemByKey.get(v);
    if (itemU.time && itemV.time && makeDateTimeCmp(itemU.date, itemU.time) > makeDateTimeCmp(itemV.date, itemV.time)) continue;
    if (!adj.get(u).has(v)) {
      adj.get(u).add(v);
      indeg.set(v, (indeg.get(v) || 0) + 1);
    }
  }

  const compareKeys = (ka, kb) => {
    const a = itemByKey.get(ka);
    const b = itemByKey.get(kb);
    if (a.date && b.date && a.date !== b.date) return a.date.localeCompare(b.date);
    const ta = a.time || '99:99';
    const tb = b.time || '99:99';
    if (ta !== tb) return ta.localeCompare(tb);
    const minA = a.pageMinDt || '9999-99-99 99:99';
    const minB = b.pageMinDt || '9999-99-99 99:99';
    if (minA !== minB) return minA.localeCompare(minB);
    const maxA = a.pageMaxDt || '9999-99-99 99:99';
    const maxB = b.pageMaxDt || '9999-99-99 99:99';
    if (maxA !== maxB) return maxA.localeCompare(maxB);
    return (a.posInPage ?? 0) - (b.posInPage ?? 0);
  };

  const remaining = new Set(keys);
  const ordered = [];
  while (remaining.size > 0) {
    const ready = [];
    for (const k of remaining) {
      if ((indeg.get(k) || 0) === 0) ready.push(k);
    }
    const pool = ready.length > 0 ? ready : Array.from(remaining);
    pool.sort(compareKeys);
    const pick = pool[0];
    remaining.delete(pick);
    ordered.push(itemByKey.get(pick));
    for (const nxt of adj.get(pick) || []) {
      if (remaining.has(nxt)) indeg.set(nxt, Math.max(0, (indeg.get(nxt) || 0) - 1));
    }
  }
  state.batchItems = ordered;
}

function renderBatchList() {
  refreshBatchDuplicates();
  const total = state.batchItems.length;
  const selected = state.batchItems.filter((it) => it.checked).length;
  const uncheckedCount = total - selected;

  dom.batchTotalCount.textContent = total;
  dom.batchSelectedCount.textContent = selected;
  if (dom.btnBatchHideUnchecked) {
    dom.btnBatchHideUnchecked.classList.toggle('active', state.batchHideUnchecked);
    dom.btnBatchHideUnchecked.textContent = state.batchHideUnchecked
      ? `Đang ẩn (${uncheckedCount})`
      : uncheckedCount > 0
        ? `Ẩn bỏ tick (${uncheckedCount})`
        : 'Ẩn bỏ tick';
  }
  dom.btnCreateBatchColumns.disabled = selected === 0 || state.isBatchSubmitting;
  dom.batchSubmitText.textContent = state.isBatchSubmitting
    ? `Đang tạo ${selected} cột lên Google Sheets...`
    : `Tạo ${selected} cột lên Google Sheets`;

  if (total === 0) {
    dom.batchBossList.innerHTML = '<div class="empty-state">Chụp màn hình <strong>Lịch sử hạ Boss</strong> trong game rồi bấm <span class="kbd">Ctrl+V</span> vào đây (hỗ trợ chọn 1 lúc 20+ ảnh).</div>';
    return;
  }

  dom.batchBossList.innerHTML = '';
  if (state.batchHideUnchecked && selected === 0) {
    dom.batchBossList.innerHTML = `<div class="empty-state">Đang ẩn toàn bộ <strong>${total}</strong> dòng đã bỏ tick — bấm <strong>Đang ẩn (${uncheckedCount})</strong> ở trên để xem lại.</div>`;
    return;
  }

  state.batchItems.forEach((item, idx) => {
    if (state.batchHideUnchecked && !item.checked) return;
    const row = document.createElement('div');
    row.className = `batch-row ${item.dupColLetter ? 'is-dup' : ''} ${!item.checked ? 'unchecked' : ''}`;

    const top = document.createElement('div');
    top.className = 'batch-row-top';

    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = item.checked;
    chk.addEventListener('change', () => {
      item.checked = chk.checked;
      item.manualCheckOverride = true;
      renderBatchList();
    });

    const bossSel = document.createElement('select');
    bossSel.className = 'input input-xs';
    if (!item.bossId) {
      const customOpt = document.createElement('option');
      customOpt.value = '';
      customOpt.textContent = `⚠ ${item.rawName}`;
      bossSel.appendChild(customOpt);
    }
    for (const b of state.bosses) {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = `${b.name} (${b.shortName})`;
      if (b.id === item.bossId) opt.selected = true;
      bossSel.appendChild(opt);
    }
    bossSel.addEventListener('change', () => {
      const b = state.bosses.find((x) => x.id === bossSel.value) || null;
      item.bossId = b ? b.id : '';
      item.shortName = b ? b.shortName : item.rawName;
      item.fontColor = b ? b.sheetColor || '#000000' : '#000000';
      item.dropNote = computeAutoDropNoteForBatch(b, item.time, item.dropNote);
      const toolRule = evaluateWhiteToolBossRule(b, {
        dayMode: state.dayMode,
        timeStr: item.time,
        maintOpenTime: state.maintOpenTime
      });
      item.toolSkipped = toolRule.skipped;
      item.toolReason = toolRule.reason;
      if (!item.manualCheckOverride) item.checked = !item.dupColLetter && !toolRule.skipped;
      renderBatchList();
    });

    const btnUp = document.createElement('button');
    btnUp.className = 'btn-outline batch-move-btn';
    btnUp.textContent = '↑';
    btnUp.disabled = idx === 0;
    btnUp.addEventListener('click', () => {
      if (idx > 0) {
        [state.batchItems[idx - 1], state.batchItems[idx]] = [state.batchItems[idx], state.batchItems[idx - 1]];
        renderBatchList();
      }
    });

    const btnDown = document.createElement('button');
    btnDown.className = 'btn-outline batch-move-btn';
    btnDown.textContent = '↓';
    btnDown.disabled = idx === total - 1;
    btnDown.addEventListener('click', () => {
      if (idx < total - 1) {
        [state.batchItems[idx + 1], state.batchItems[idx]] = [state.batchItems[idx], state.batchItems[idx + 1]];
        renderBatchList();
      }
    });

    const btnDel = document.createElement('button');
    btnDel.className = 'btn-outline batch-move-btn danger';
    btnDel.textContent = '✕';
    btnDel.addEventListener('click', () => {
      state.batchItems.splice(idx, 1);
      renderBatchList();
    });

    top.append(chk, bossSel, btnUp, btnDown, btnDel);

    const bottom = document.createElement('div');
    bottom.className = 'batch-row-bottom';

    const timeInp = document.createElement('input');
    timeInp.type = 'text';
    timeInp.className = 'input input-xs mono batch-time-input';
    timeInp.value = item.time || '';
    timeInp.placeholder = 'HH:MM';
    timeInp.maxLength = 5;
    timeInp.addEventListener('change', () => {
      item.time = timeInp.value.trim() ? parseTimeStr(timeInp.value).formatted : '';
      const b = state.bosses.find((x) => x.id === item.bossId) || null;
      item.dropNote = computeAutoDropNoteForBatch(b, item.time, item.dropNote);
      const toolRule = evaluateWhiteToolBossRule(b, {
        dayMode: state.dayMode,
        timeStr: item.time,
        maintOpenTime: state.maintOpenTime
      });
      item.toolSkipped = toolRule.skipped;
      item.toolReason = toolRule.reason;
      if (!item.manualCheckOverride) item.checked = !item.dupColLetter && !toolRule.skipped;
      renderBatchList();
    });

    const dropInp = document.createElement('input');
    dropInp.type = 'text';
    dropInp.className = 'input input-xs batch-drop-input';
    dropInp.value = item.dropNote || '';
    dropInp.placeholder = 'Drop (VD: x2, 1 hồn, 1 Đỏ)';
    dropInp.addEventListener('input', () => { item.dropNote = dropInp.value; });

    bottom.append(timeInp, dropInp);

    const isInvRow = Boolean(item.isInvasion || item.bossId === 'rong_xl' || item.bossId === 'orfen_xl');
    const xlBtn = document.createElement('button');
    xlBtn.type = 'button';
    xlBtn.className = `batch-xl-tag ${isInvRow ? 'active' : 'inactive'}`;
    xlBtn.textContent = 'XL';
    xlBtn.title = isInvRow
      ? 'Boss Xâm Lược (tự thêm "XL" vào tên cột + nền cam nhạt #fce5cd) — Bấm để tắt'
      : 'Bấm để đánh dấu Boss Xâm Lược (thêm "XL" vào tên cột + nền cam nhạt #fce5cd)';
    xlBtn.addEventListener('click', () => {
      item.isInvasion = !isInvRow;
      renderBatchList();
    });
    bottom.appendChild(xlBtn);
    if (item.toolReason) {
      const tTag = document.createElement('span');
      tTag.className = `batch-tool-tag ${item.toolSkipped ? '' : 'maint'}`;
      tTag.textContent = item.toolSkipped ? `🤖 ${item.toolReason}` : `🔧 ${item.toolReason}`;
      tTag.title = item.toolSkipped
        ? 'Boss nhỏ chạy tool (tự bỏ tick theo chế độ ngày — có thể tick tay lại nếu cần)'
        : 'Boss nhỏ trong khung 1 tiếng sau bảo trì (được tính điểm)';
      bottom.appendChild(tTag);
    }
    if (item.participantCount != null) {
      const pTag = document.createElement('span');
      pTag.className = 'muted-xs';
      pTag.textContent = `${item.participantCount}ng`;
      bottom.appendChild(pTag);
    }
    if (item.dupColLetter) {
      const dupTag = document.createElement('span');
      dupTag.className = 'batch-dup-tag';
      dupTag.textContent = `Đã có ${item.dupColLetter}`;
      bottom.appendChild(dupTag);
    }

    row.append(top, bottom);
    dom.batchBossList.appendChild(row);
  });
}

async function submitBatchColumns() {
  const toCreate = state.batchItems.filter((it) => it.checked);
  if (toCreate.length === 0 || state.isBatchSubmitting) return;
  if (!state.scriptUrl) {
    showToast('Cần kết nối Google Sheets trong tab Cài đặt trước!', 'error', 3600);
    return;
  }

  state.isBatchSubmitting = true;
  renderBatchList();

  try {
    const columnsPayload = toCreate.map((it) => {
      const b = state.bosses.find((x) => x.id === it.bossId) || null;
      // Nếu dòng 3 vừa có drop/x2 vừa có "top" -> xuống dòng gọn thành "1 Đỏ\ntop" giống bảng mẫu
      let formattedDrop = (it.dropNote || '').trim();
      if (/\s+top$/i.test(formattedDrop)) {
        formattedDrop = formattedDrop.replace(/\s+top$/i, '\ntop');
      }
      const isInv = Boolean(it.isInvasion || b?.id === 'rong_xl' || b?.id === 'orfen_xl');
      let title = b ? b.shortName : it.shortName || it.rawName;
      if (isInv && !/\bxl\b/i.test(title)) {
        title = `${title} XL`;
      }
      return {
        bossTitle: title,
        time: it.time || '',
        dropNote: formattedDrop,
        fontColor: b ? b.sheetColor || '#434343' : it.fontColor || '#434343',
        isTop5Tag: Boolean(b?.top5Tag),
        isInvasion: isInv
      };
    });

    const resp = await callAppsScriptPost({
      action: 'addBossHeadersBatch',
      sheetName: state.selectedSheet,
      sheetStyle: state.sheetStyle,
      columns: columnsPayload
    });

    // Lưu đối chiếu chính xác từng số cột (colIndex) vừa tạo với số người Tham gia (N) từ ảnh Lịch sử
    let hasHints = false;
    toCreate.forEach((it, idx) => {
      if (it.participantCount != null && it.participantCount > 0) {
        recordParticipantHint({
          sheetName: state.selectedSheet,
          colIndex: resp.startCol ? resp.startCol + idx : null,
          bossId: it.bossId,
          shortName: it.shortName || it.rawName,
          timeStr: it.time,
          count: it.participantCount
        });
        hasHints = true;
      }
    });
    if (hasHints) pruneAndSaveParticipantHints();

    state.batchItems = [];
    state.batchEdges = [];
    state.batchHideUnchecked = false;
    dom.batchStatusText.textContent = 'Chia lô 4 ảnh · Xếp dưới → trên · Tự đọc đồ rơi, huy hiệu XL & x2';

    await syncFromGoogleSheets(state.selectedSheet, true, { keepCurrentSelection: true });
    if (resp.startCol) loadQueueColumn(resp.startCol, true);
    switchTab('checkin');
    showToast(`✓ Đã tạo ${resp.createdCount} cột (${resp.startColLetter} → ${resp.endColLetter})!`, 'success', 4000);
  } catch (err) {
    showToast(`Lỗi tạo cột hàng loạt: ${err.message}`, 'error', 4500);
  } finally {
    state.isBatchSubmitting = false;
    renderBatchList();
  }
}

// ==================== DEMO ROSTER ====================
function loadDemoRoster() {
  const sampleNames = [
    'EML', 'DaddyHao', 'PepeTonyy', 'NKB', 'zZRichardZz',
    '33', 'AKM47 (CRYS)', 'AnhMin', 'Miles (Lxx)', 'VitteR0TH',
    'Aphrodie', 'BeelzeR0TH (CucVanKi)', 'Brandd', 'Cinderella',
    'KeRu (heoheochuacay)', 'Lggg (Vipcr)', 'Forzanor', 'HeoPeppa',
    'HPDLa', 'KuBep', 'Moria', 'zLightz (BapLuocDe)'
  ];
  state.members = sampleNames.map((name, idx) => ({
    row: idx + 4,
    stt: idx + 1,
    name,
    isTop5: idx < 5
  }));
  saveStorage({ cachedMembers: state.members });
  showOnboardingScreen(false);
  renderSheetDropdown();
  renderMembers();
  selectBoss('malruk', { keepSelections: true });
  switchTab('checkin');
  showToast('Đã mở chế độ dùng thử với 22 thành viên mẫu!', 'success');
}

function ensureModelOption(modelId) {
  if (!modelId) return;
  const exists = Array.from(dom.settingGeminiModel.options).some((o) => o.value === modelId);
  if (!exists) {
    const opt = document.createElement('option');
    opt.value = modelId;
    opt.textContent = modelId;
    dom.settingGeminiModel.prepend(opt);
  }
}

function highlightDropdown(items) {
  items.forEach((el, idx) => el.classList.toggle('highlighted', idx === state.dropdownIndex));
  items[state.dropdownIndex]?.scrollIntoView({ block: 'nearest' });
}

// ==================== EVENT LISTENERS ====================
function bindEvents() {
  // Theme toggles
  dom.btnThemeToggle.addEventListener('click', toggleTheme);
  dom.btnOnbTheme.addEventListener('click', toggleTheme);

  // Onboarding
  dom.btnOnbCopyGs.addEventListener('click', copyCodeGsToClipboard);
  dom.btnSettingsCopyGs.addEventListener('click', copyCodeGsToClipboard);

  dom.onbImportJson.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await importClanConfigJson(f);
    dom.onbImportJson.value = '';
  });

  dom.btnOnbConnect.addEventListener('click', async () => {
    const url = dom.onbScriptUrl.value.trim();
    const token = dom.onbSecretToken.value.trim();
    const key = dom.onbGeminiKey.value.trim();
    if (!url) {
      showToast('Hãy dán đường dẫn Web App URL ở Bước 2 (hoặc bấm dùng thử bên dưới).', 'error', 3500);
      return;
    }
    state.scriptUrl = url;
    state.secretToken = token;
    if (key) state.geminiKey = key;
    dom.settingScriptUrl.value = state.scriptUrl;
    dom.settingSecretToken.value = state.secretToken;
    dom.settingGeminiKey.value = state.geminiKey;
    await saveStorage({ scriptUrl: state.scriptUrl, secretToken: state.secretToken, geminiKey: state.geminiKey });

    dom.btnOnbConnect.textContent = 'Đang kết nối...';
    const ok = await syncFromGoogleSheets('');
    dom.btnOnbConnect.textContent = 'Kết nối & Bắt đầu chấm công →';
    if (ok) {
      showOnboardingScreen(false);
      switchTab('checkin');
    }
  });

  dom.btnOnbDemo.addEventListener('click', loadDemoRoster);
  dom.btnReopenOnboarding.addEventListener('click', () => showOnboardingScreen(true));

  // Quick Guide Modal
  const closeGuide = () => dom.quickGuideModal.classList.add('hidden');
  dom.btnOpenGuide.addEventListener('click', () => dom.quickGuideModal.classList.remove('hidden'));
  dom.btnCloseGuide.addEventListener('click', closeGuide);
  dom.btnGuideOk.addEventListener('click', closeGuide);
  dom.quickGuideModal.addEventListener('click', (e) => {
    if (e.target === dom.quickGuideModal) closeGuide();
  });
  dom.btnGuideOnboarding.addEventListener('click', () => {
    closeGuide();
    showOnboardingScreen(true);
  });

  // Tabs
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Sheet switcher
  dom.sheetSelect.addEventListener('change', () => {
    state.selectedSheet = dom.sheetSelect.value;
    saveStorage({ selectedSheet: state.selectedSheet });
    if (state.scriptUrl) syncFromGoogleSheets(state.selectedSheet);
  });
  dom.btnSyncSheet.addEventListener('click', () => syncFromGoogleSheets(state.selectedSheet));

  // Day Mode toggle (cycles: normal -> xl_enemy -> maintenance -> normal)
  dom.btnInvasionToggle.addEventListener('click', () => {
    const order = ['normal', 'xl_enemy', 'maintenance'];
    const next = order[(order.indexOf(state.dayMode) + 1) % order.length];
    setDayMode(next);
  });

  if (dom.batchDayModeSeg) {
    dom.batchDayModeSeg.addEventListener('click', (e) => {
      const btn = e.target.closest('.dm-btn');
      if (btn && btn.dataset.daymode) setDayMode(btn.dataset.daymode);
    });
  }

  if (dom.maintOpenTimeInput) {
    dom.maintOpenTimeInput.addEventListener('change', async () => {
      state.maintOpenTime = parseTimeStr(dom.maintOpenTimeInput.value || '08:00').formatted;
      dom.maintOpenTimeInput.value = state.maintOpenTime;
      await saveStorage({ maintOpenTime: state.maintOpenTime });
      renderInvasionToggle();
      applyDayModeFilterToBatch();
      renderBatchList();
    });
  }

  // Queue controls
  dom.btnModeQueue.addEventListener('click', () => {
    if (state.sheetColumns.length === 0) return;
    state.workMode = 'queue';
    const target = findNextUnfilledColumn(0) || state.sheetColumns[0];
    loadQueueColumn(target.colIndex);
  });

  dom.btnModeNew.addEventListener('click', () => {
    state.workMode = 'new';
    state.activeQueueColIndex = null;
    resetFormAfterSubmit();
    dom.bossSearchInput.focus();
  });

  dom.queueColumnSelect.addEventListener('change', () => loadQueueColumn(Number(dom.queueColumnSelect.value)));

  dom.btnQueuePrev.addEventListener('click', () => {
    const idx = state.sheetColumns.findIndex((c) => c.colIndex === state.activeQueueColIndex);
    if (idx > 0) loadQueueColumn(state.sheetColumns[idx - 1].colIndex);
  });

  dom.btnQueueNext.addEventListener('click', () => {
    const idx = state.sheetColumns.findIndex((c) => c.colIndex === state.activeQueueColIndex);
    if (idx >= 0 && idx < state.sheetColumns.length - 1) loadQueueColumn(state.sheetColumns[idx + 1].colIndex);
  });

  dom.btnQueueNextUnfilled.addEventListener('click', () => {
    const next = findNextUnfilledColumn(state.activeQueueColIndex || 0);
    if (next) loadQueueColumn(next.colIndex);
    else showToast('🎉 Không còn cột nào chưa chấm!', 'success');
  });

  // Toggle Collapsible Override Drawer
  dom.btnToggleBossDrawer.addEventListener('click', () => {
    dom.bossAdvancedDrawer.classList.toggle('hidden');
  });

  dom.btnCancelEdit.addEventListener('click', () => {
    resetFormAfterSubmit();
    showToast('Đã hủy sửa cột', 'info', 1400);
  });

  // Boss Search
  dom.bossSearchInput.addEventListener('focus', showBossDropdown);
  dom.bossSearchInput.addEventListener('input', showBossDropdown);
  dom.bossSearchInput.addEventListener('blur', () => setTimeout(() => dom.bossDropdown.classList.add('hidden'), 150));
  dom.bossSearchInput.addEventListener('keydown', (e) => {
    const items = dom.bossDropdown.querySelectorAll('.dropdown-item');
    if (dom.bossDropdown.classList.contains('hidden') || items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.dropdownIndex = (state.dropdownIndex + 1) % items.length;
      highlightDropdown(items);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      state.dropdownIndex = (state.dropdownIndex - 1 + items.length) % items.length;
      highlightDropdown(items);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = getFilteredBosses(dom.bossSearchInput.value)[Math.max(0, state.dropdownIndex)];
      if (target) selectBoss(target.id);
    } else if (e.key === 'Escape') {
      dom.bossDropdown.classList.add('hidden');
    }
  });

  // Time / Multiplier / Drops
  dom.btnNowTime.addEventListener('click', setCurrentTime);
  dom.bossTimeInput.addEventListener('change', () => {
    dom.bossTimeInput.value = parseTimeStr(dom.bossTimeInput.value).formatted;
    updateScorePreview();
  });
  dom.bossTimeInput.addEventListener('input', updateScorePreview);
  dom.bossDateInput.addEventListener('change', updateScorePreview);
  dom.multOverrideSelect.addEventListener('change', updateScorePreview);
  dom.chkUseTop5Special.addEventListener('change', updateScorePreview);
  dom.extraDropInput.addEventListener('input', updateScorePreview);
  dom.manualBaseInput.addEventListener('input', updateScorePreview);

  dom.btnClearDrops.addEventListener('click', () => {
    state.dropCounts = {};
    dom.extraDropInput.value = '0';
    dom.manualBaseInput.value = '';
    renderDrops();
    updateScorePreview();
  });

  // OCR Mode
  dom.btnOcrMode.addEventListener('click', (e) => {
    e.stopPropagation();
    state.ocrAppendMode = !state.ocrAppendMode;
    renderOcrMode();
    showToast(state.ocrAppendMode ? 'Cộng thêm (trang 2)' : 'Thay mới (xóa tick cũ)', 'info', 1600);
  });

  // Roster Quick Actions
  dom.btnCopyPrev.addEventListener('click', () => {
    if (state.lastSubmittedRows.length === 0) {
      showToast('Chưa có danh sách boss trước để copy.', 'info');
      return;
    }
    state.selectedMemberRows = new Set(state.lastSubmittedRows);
    renderMembers();
    showToast(`Đã copy ${state.selectedMemberRows.size} người từ boss trước`, 'success', 1500);
  });

  dom.btnToggleTop5.addEventListener('click', () => {
    const top5Rows = state.members.filter((m) => m.isTop5).map((m) => m.row);
    const allIn = top5Rows.length > 0 && top5Rows.every((r) => state.selectedMemberRows.has(r));
    for (const r of top5Rows) {
      if (allIn) state.selectedMemberRows.delete(r);
      else state.selectedMemberRows.add(r);
    }
    renderMembers();
  });

  dom.btnSelectedOnly.addEventListener('click', () => {
    state.selectedOnlyFilter = !state.selectedOnlyFilter;
    dom.btnSelectedOnly.classList.toggle('active', state.selectedOnlyFilter);
    renderMembers();
  });

  dom.btnClearMembers.addEventListener('click', () => {
    clearSelectionAndOcr();
    renderMembers();
  });

  dom.memberSearchInput.addEventListener('input', renderMembers);
  dom.memberSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = stripAccents(dom.memberSearchInput.value);
      if (!q) return;
      const matches = state.members.filter((m) => stripAccents(m.name).includes(q));
      if (matches.length >= 1) {
        const m = matches[0];
        if (state.selectedMemberRows.has(m.row)) state.selectedMemberRows.delete(m.row);
        else state.selectedMemberRows.add(m.row);
        dom.memberSearchInput.value = '';
        renderMembers();
      }
    }
  });

  // Preset quick apply from dropdown
  dom.presetSelect.addEventListener('change', () => {
    const preset = state.presets.find((p) => p.id === dom.presetSelect.value);
    if (!preset) return;
    for (const r of preset.rows) state.selectedMemberRows.add(r);
    dom.presetSelect.value = '';
    renderMembers();
    showToast(`Đã áp dụng nhóm "${preset.name}"`, 'success', 1500);
  });

  dom.btnSavePreset.addEventListener('click', async () => {
    if (state.selectedMemberRows.size === 0) {
      showToast('Hãy tick thành viên ở tab Chấm trước khi lưu nhóm.', 'info');
      return;
    }
    const name = prompt('Đặt tên cho nhóm mẫu (VD: Team Đêm, Core Boss):');
    if (!name || !name.trim()) return;
    state.presets.push({ id: `preset_${Date.now()}`, name: name.trim(), rows: Array.from(state.selectedMemberRows) });
    await saveStorage({ presets: state.presets });
    renderPresets();
    showToast(`Đã lưu nhóm "${name.trim()}"`, 'success');
  });

  // Global Paste & Drag-Drop (auto-routes by active tab)
  window.addEventListener('paste', (e) => {
    if (!dom.onboardingScreen.classList.contains('hidden')) return;
    const blobs = [];
    for (const f of Array.from(e.clipboardData?.files || [])) {
      if (f.type.startsWith('image/')) blobs.push(f);
    }
    if (blobs.length === 0) {
      for (const item of Array.from(e.clipboardData?.items || [])) {
        if (item.type.startsWith('image/')) {
          const b = item.getAsFile();
          if (b) blobs.push(b);
        }
      }
    }
    if (blobs.length > 0) {
      e.preventDefault();
      if (state.activeTab === 'batch') handleBatchHistoryImages(blobs);
      else handleImageBlobs(blobs);
    }
  });

  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      if (state.activeTab === 'batch') dom.batchDropzone.classList.add('dragover');
      else dom.ocrDropzone.classList.add('dragover');
    }
  });
  window.addEventListener('dragleave', () => {
    dom.ocrDropzone.classList.remove('dragover');
    dom.batchDropzone.classList.remove('dragover');
  });
  window.addEventListener('drop', (e) => {
    dom.ocrDropzone.classList.remove('dragover');
    dom.batchDropzone.classList.remove('dragover');
    const files = Array.from(e.dataTransfer?.files || []).filter((f) => f.type.startsWith('image/'));
    if (files.length > 0) {
      e.preventDefault();
      if (state.activeTab === 'batch') handleBatchHistoryImages(files);
      else handleImageBlobs(files);
    }
  });

  dom.ocrFileInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) await handleImageBlobs(files);
    dom.ocrFileInput.value = '';
  });

  // Batch tab events
  if (dom.btnBatchHideUnchecked) {
    dom.btnBatchHideUnchecked.addEventListener('click', () => {
      state.batchHideUnchecked = !state.batchHideUnchecked;
      renderBatchList();
    });
  }
  dom.batchFileInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) await handleBatchHistoryImages(files);
    dom.batchFileInput.value = '';
  });
  dom.btnBatchSortTime.addEventListener('click', () => {
    sortBatchItemsByTime();
    renderBatchList();
    showToast('Đã sắp theo chuỗi thời gian', 'info', 1400);
  });
  dom.btnBatchReverse.addEventListener('click', () => {
    state.batchItems.reverse();
    renderBatchList();
  });
  dom.btnBatchAddRow.addEventListener('click', () => {
    const b = state.bosses[0];
    const nowTime = parseTimeStr('').formatted;
    state.batchItems.push({
      id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      bossId: b.id,
      rawName: b.name,
      shortName: b.shortName,
      date: getTodayDateStr(),
      time: nowTime,
      dropNote: computeAutoDropNoteForBatch(b, nowTime),
      fontColor: b.sheetColor || '#000000',
      checked: true,
      manualCheckOverride: true,
      toolSkipped: false,
      toolReason: '',
      dupColLetter: null
    });
    renderBatchList();
  });
  dom.btnBatchClear.addEventListener('click', () => {
    state.batchItems = [];
    state.batchEdges = [];
    state.batchHideUnchecked = false;
    dom.batchStatusText.textContent = 'Chia lô 4 ảnh · Xếp dưới → trên · Tự đọc đồ rơi, huy hiệu XL & x2';
    renderBatchList();
  });
  dom.btnCreateBatchColumns.addEventListener('click', submitBatchColumns);

  // Global Ctrl+Enter
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      if (state.activeTab === 'batch' && !dom.btnCreateBatchColumns.disabled) {
        e.preventDefault();
        submitBatchColumns();
      } else if (state.activeTab === 'checkin' && !dom.btnSubmitBoss.disabled) {
        e.preventDefault();
        submitBossColumn();
      }
    }
  });
  dom.btnSubmitBoss.addEventListener('click', submitBossColumn);

  // Progress tab
  dom.btnRefreshHistory.addEventListener('click', () =>
    syncFromGoogleSheets(state.selectedSheet, false, { keepCurrentSelection: true })
  );
  document.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.historyFilter = btn.dataset.hfilter;
      renderHistory();
    });
  });
  dom.historySearchInput.addEventListener('input', renderHistory);
  dom.btnBuildSummary.addEventListener('click', handleBuildSummary);

  // Settings — unified Save Connection & OCR
  dom.btnSaveAllSettings.addEventListener('click', async () => {
    state.scriptUrl = dom.settingScriptUrl.value.trim();
    state.secretToken = dom.settingSecretToken.value.trim();
    state.geminiKey = dom.settingGeminiKey.value.trim();
    state.geminiModel = dom.settingGeminiModel.value;
    await saveStorage({
      scriptUrl: state.scriptUrl,
      secretToken: state.secretToken,
      geminiKey: state.geminiKey,
      geminiModel: state.geminiModel
    });
    if (state.scriptUrl) {
      await syncFromGoogleSheets('');
    } else {
      dom.connDot.classList.remove('online');
      dom.settingsConnBadge.textContent = 'Chưa nối';
      dom.settingsConnBadge.classList.remove('ok');
      showToast('✓ Đã lưu cài đặt', 'success');
    }
  });

  dom.btnFetchModels.addEventListener('click', async () => {
    const key = dom.settingGeminiKey.value.trim() || state.geminiKey;
    if (!key) {
      showToast('Hãy nhập Gemini API Key trước.', 'error');
      return;
    }
    dom.btnFetchModels.textContent = '...';
    try {
      const models = await fetchAvailableGeminiModels(key);
      if (models.length === 0) throw new Error('Không tìm thấy model khả dụng.');
      dom.settingGeminiModel.innerHTML = '';
      for (const m of models) {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.id;
        dom.settingGeminiModel.appendChild(opt);
      }
      state.geminiModel = models[0].id;
      dom.settingGeminiModel.value = state.geminiModel;
      await saveStorage({ geminiKey: key, geminiModel: state.geminiModel });
      showToast(`Đã tải ${models.length} model (${state.geminiModel})`, 'success');
    } catch (err) {
      showToast(err.message, 'error', 4000);
    } finally {
      dom.btnFetchModels.textContent = 'Tải DS';
    }
  });

  // Tab Luật & Boss — Sub-tab navigation
  if (dom.rulesSubNav) {
    dom.rulesSubNav.addEventListener('click', (e) => {
      const btn = e.target.closest('.rsub-btn');
      if (btn) switchRulesSubTab(btn.dataset.rsub);
    });
  }

  // Tab Luật & Boss — Night timeline, Drop steppers & live calculator
  document.querySelectorAll('.step-btn[data-step-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = $(btn.dataset.stepTarget);
      if (!inp) return;
      const nextVal = Math.max(0, (Number(inp.value) || 0) + (Number(btn.dataset.delta) || 0));
      inp.value = nextVal;
      renderNightTimelineAndCalc();
    });
  });
  [
    dom.ruleNightEnabled,
    dom.ruleNightStart,
    dom.ruleNightEnd,
    dom.ruleDropHonDo,
    dom.ruleDropDoDo,
    dom.ruleDropHonTim,
    dom.ruleDropManhCt,
    dom.ruleDropDoTim,
    dom.ruleCalcNight
  ].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', renderNightTimelineAndCalc);
    el.addEventListener('change', renderNightTimelineAndCalc);
  });

  async function saveAllClanRulesAndStyle(toastMsg) {
    state.clanRules = {
      nightEnabled: dom.ruleNightEnabled.checked,
      nightStartHour: Math.max(0, Math.min(23, Number(dom.ruleNightStart.value) || 0)),
      nightEndHour: Math.max(0, Math.min(24, Number(dom.ruleNightEnd.value) || 0)),
      dropPoints: {
        hon_do: Math.max(0, Number(dom.ruleDropHonDo.value) || 0),
        do_do: Math.max(0, Number(dom.ruleDropDoDo.value) || 0),
        hon_tim: Math.max(0, Number(dom.ruleDropHonTim.value) || 0),
        manh_ct: Math.max(0, Number(dom.ruleDropManhCt.value) || 0),
        do_tim: Math.max(0, Number(dom.ruleDropDoTim.value) || 0)
      }
    };
    const rawFs = dom.styleFontSize.value.trim();
    const fsNum = rawFs ? Number(rawFs) : null;
    state.sheetStyle = {
      boldHeader: dom.styleBoldHeader.checked,
      boldDrop: dom.styleBoldDrop.checked,
      boldScores: dom.styleBoldScores.checked,
      colorScores: dom.styleColorScores.checked,
      top5Mark: dom.styleTop5Mark.value || 'text_top',
      top5BgColor: dom.styleTop5BgColor.value || '#fce5cd',
      fontSize: fsNum && fsNum >= 6 && fsNum <= 36 ? fsNum : null
    };
    await saveStorage({ clanRules: state.clanRules, sheetStyle: state.sheetStyle });
    for (const item of state.batchItems) {
      const b = state.bosses.find((x) => x.id === item.bossId) || null;
      item.dropNote = computeAutoDropNoteForBatch(b, item.time, item.dropNote);
    }
    renderBatchList();
    renderDrops();
    updateScorePreview();
    showToast(toastMsg || '✓ Đã lưu quy tắc & Style chữ Sheet', 'success');
  }

  if (dom.btnSaveDropsRules) {
    dom.btnSaveDropsRules.addEventListener('click', () =>
      saveAllClanRulesAndStyle('✓ Đã lưu Giờ đêm & Điểm đồ rơi')
    );
  }

  // Style live preview + neutral 1-click presets
  [
    dom.styleBoldHeader,
    dom.styleBoldDrop,
    dom.styleBoldScores,
    dom.styleColorScores,
    dom.styleTop5Mark,
    dom.styleTop5BgColor,
    dom.styleFontSize
  ].forEach((el) => {
    if (!el) return;
    el.addEventListener('change', () => {
      dom.styleTop5BgColor.classList.toggle('hidden', dom.styleTop5Mark.value !== 'bg_fill');
      renderStyleMiniSheet();
    });
    el.addEventListener('input', renderStyleMiniSheet);
  });

  if (dom.btnStylePresetStd) {
    dom.btnStylePresetStd.addEventListener('click', () => {
      dom.styleBoldHeader.checked = true;
      dom.styleBoldDrop.checked = true;
      dom.styleBoldScores.checked = false;
      dom.styleColorScores.checked = false;
      dom.styleTop5Mark.value = 'text_top';
      dom.styleTop5BgColor.classList.add('hidden');
      renderStyleMiniSheet();
    });
  }
  if (dom.btnStylePresetColor) {
    dom.btnStylePresetColor.addEventListener('click', () => {
      dom.styleBoldHeader.checked = true;
      dom.styleBoldDrop.checked = true;
      dom.styleBoldScores.checked = false;
      dom.styleColorScores.checked = true;
      dom.styleTop5Mark.value = 'red_border';
      dom.styleTop5BgColor.classList.add('hidden');
      renderStyleMiniSheet();
    });
  }

  dom.btnSaveClanRules.addEventListener('click', () =>
    saveAllClanRulesAndStyle('✓ Đã lưu Style chữ Google Sheets')
  );

  // Tab Luật & Boss — Tier filter & Inline Boss Editor Drawer
  if (dom.bossTierFilter) {
    dom.bossTierFilter.addEventListener('click', (e) => {
      const btn = e.target.closest('.tchip');
      if (!btn) return;
      state.bossTierFilter = btn.dataset.tier || 'all';
      dom.bossTierFilter.querySelectorAll('.tchip').forEach((c) => {
        c.classList.toggle('active', c === btn);
      });
      renderBossConfigList();
    });
  }
  dom.bossConfigSearch.addEventListener('input', renderBossConfigList);
  dom.btnAddBoss.addEventListener('click', () => openBossEditor(null));
  if (dom.btnCloseBossEditor) dom.btnCloseBossEditor.addEventListener('click', closeBossEditor);
  if (dom.btnCancelBossEditor) dom.btnCancelBossEditor.addEventListener('click', closeBossEditor);

  if (dom.edBossColorDots) {
    dom.edBossColorDots.addEventListener('click', (e) => {
      const dot = e.target.closest('.cdot');
      if (!dot) return;
      dom.edBossColorDots.querySelectorAll('.cdot').forEach((d) => d.classList.toggle('active', d === dot));
      dom.edBossColorCustom.value = dot.dataset.color;
    });
    dom.edBossColorCustom.addEventListener('input', () => {
      const c = dom.edBossColorCustom.value.toLowerCase();
      dom.edBossColorDots.querySelectorAll('.cdot').forEach((d) => d.classList.toggle('active', d.dataset.color === c));
    });
  }

  if (dom.btnSaveBossEditor) {
    dom.btnSaveBossEditor.addEventListener('click', async () => {
      const name = dom.edBossName.value.trim();
      if (!name) {
        showToast('Vui lòng nhập Tên Boss!', 'error');
        dom.edBossName.focus();
        return;
      }
      const shortName = dom.edBossShort.value.trim() || name;
      const base = Math.max(0, Number(dom.edBossBase.value) || 0);
      const invRaw = dom.edBossInvasion.value.trim();
      const invasion = invRaw === '' ? null : Math.max(0, Number(invRaw) || 0);
      const t5Raw = dom.edBossTop5.value.trim();
      const top5Base = t5Raw === '' ? null : Math.max(0, Number(t5Raw) || 0);
      const nightMult = Math.max(1, Number(dom.edBossNightMult.value) || 2);
      const t5Mode = dom.edBossTop5Mode.value || 'none';
      const top5Tag = t5Mode === 'required';
      const top5CountInSum = t5Mode === 'required' || t5Mode === 'special';
      const sheetColor = dom.edBossColorCustom.value || '#434343';
      const isWhiteToolBoss = Boolean(dom.edBossWhiteTool?.checked);

      if (state.editingBossId && state.editingBossId !== '__new__') {
        const b = state.bosses.find((x) => x.id === state.editingBossId);
        if (b) {
          b.name = name;
          b.shortName = shortName;
          b.base = base;
          b.invasion = invasion;
          b.top5Base = top5Base;
          b.nightMult = nightMult;
          b.top5Tag = top5Tag;
          b.top5CountInSum = top5CountInSum;
          b.top5Required = top5Tag;
          b.sheetColor = sheetColor;
          b.isWhiteToolBoss = isWhiteToolBoss;
        }
      } else {
        state.bosses.unshift({
          id: `custom_${Date.now()}`,
          name,
          shortName,
          aliases: [name.toLowerCase(), shortName.toLowerCase()],
          tier: isWhiteToolBoss ? 'blue_small' : base <= 1 ? 'green_1' : base <= 2 ? 'blue_mid' : base <= 3 ? 'blue_3' : 'red',
          base,
          invasion,
          nightMult,
          isWhiteToolBoss,
          top5Base,
          top5Tag,
          top5CountInSum,
          top5Required: top5Tag,
          sheetColor
        });
      }
      await saveStorage({ bosses: state.bosses });
      closeBossEditor();
      renderBossConfigList();
      updateScorePreview();
      showToast(`✓ Đã lưu Boss "${shortName}"`, 'success', 2000);
    });
  }

  if (dom.btnDeleteBoss) {
    dom.btnDeleteBoss.addEventListener('click', async () => {
      if (!state.editingBossId || state.editingBossId === '__new__') return;
      const b = state.bosses.find((x) => x.id === state.editingBossId);
      if (!b || !confirm(`Xóa boss "${b.name}" khỏi danh sách?`)) return;
      state.bosses = state.bosses.filter((x) => x.id !== state.editingBossId);
      await saveStorage({ bosses: state.bosses });
      closeBossEditor();
      renderBossConfigList();
      updateScorePreview();
      showToast(`Đã xóa "${b.name}"`, 'info');
    });
  }

  dom.btnResetBosses.addEventListener('click', async () => {
    if (!confirm(`Khôi phục bảng điểm ${DEFAULT_BOSSES.length} boss về mặc định?`)) return;
    state.bosses = structuredClone(DEFAULT_BOSSES);
    await saveStorage({ bosses: state.bosses });
    closeBossEditor();
    renderBossConfigList();
    updateScorePreview();
    showToast('Đã khôi phục mặc định', 'info');
  });

  // Settings — OCR Alias Dictionary + Shared Sheet Sync
  if (dom.btnSyncOcrCloud) {
    dom.btnSyncOcrCloud.addEventListener('click', async () => {
      dom.btnSyncOcrCloud.disabled = true;
      await syncOcrAliasesToSheet({ replace: false, silent: false });
      dom.btnSyncOcrCloud.disabled = false;
    });
  }
  dom.btnClearOcrAliases.addEventListener('click', async () => {
    const count = Object.keys(state.ocrAliases || {}).length;
    if (count === 0) return;
    if (!confirm(`Xóa toàn bộ ${count} tên trong Từ điển OCR đã học?`)) return;
    state.ocrAliases = {};
    await saveStorage({ ocrAliases: {} });
    renderOcrAliasList();
    syncOcrAliasesToSheet({ replace: true, silent: true });
    showToast('Đã xóa toàn bộ Từ điển OCR', 'info');
  });

  // Web App Auto-Update & Manual Check buttons
  if (dom.btnApplyWebUpdate) {
    dom.btnApplyWebUpdate.addEventListener('click', () => applyWebAppUpdate());
  }
  if (dom.btnCheckUpdate) {
    dom.btnCheckUpdate.addEventListener('click', () => checkForWebAppUpdate(true));
  }
  if (dom.btnForceUpdate) {
    dom.btnForceUpdate.addEventListener('click', () => applyWebAppUpdate());
  }

  // Settings — Export / Import JSON
  dom.btnExportJson.addEventListener('click', exportClanConfigJson);
  dom.inputImportJson.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await importClanConfigJson(f);
    dom.inputImportJson.value = '';
  });
}

// ==================== INIT ====================
async function init() {
  await loadStorage();
  applyTheme(state.theme);

  dom.settingScriptUrl.value = state.scriptUrl;
  dom.settingSecretToken.value = state.secretToken;
  dom.settingGeminiKey.value = state.geminiKey;
  ensureModelOption(state.geminiModel);
  dom.settingGeminiModel.value = state.geminiModel;

  bindEvents();
  setCurrentTime();
  renderInvasionToggle();
  renderOcrMode();
  renderSheetDropdown();
  renderRecentBosses();
  renderDrops();
  renderPresets();
  renderOcrAliasList();
  renderClanRulesInputs();
  renderQueueControls();
  renderMembers();
  renderHistory();

  // Chỉ mở màn hình Onboarding nếu là người dùng mới hoàn toàn (chưa nối Sheet & chưa có thành viên)
  if (!state.scriptUrl && state.members.length === 0) {
    showOnboardingScreen(true);
  } else {
    showOnboardingScreen(false);
    switchTab('checkin');
    if (state.scriptUrl) {
      syncFromGoogleSheets(state.selectedSheet, true);
    }
  }
  // Hiển thị thông tin phiên bản & tự động kiểm tra bản mới từ GitHub Pages
  initVersionCardUI();
  checkForWebAppUpdate(false);
}

init();
