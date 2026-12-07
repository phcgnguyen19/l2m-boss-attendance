// Nếu bạn muốn đóng gói sẵn link cho Clan/Yi để mở lên chạy luôn không cần dán tay,
// chỉ cần điền link GitHub Pages của bạn vào dòng dưới đây:
// VD: const DEFAULT_WEB_APP_URL = 'https://ten-cua-ban.github.io/l2m-boss-attendance/';
const DEFAULT_WEB_APP_URL = 'https://phcgnguyen19.github.io/l2m-boss-attendance/';

const appFrame = document.getElementById('appFrame');
const setupScreen = document.getElementById('setupScreen');
const webUrlInput = document.getElementById('webUrlInput');
const errText = document.getElementById('errText');
const urlLabel = document.getElementById('urlLabel');
const btnSaveUrl = document.getElementById('btnSaveUrl');
const btnCancelEdit = document.getElementById('btnCancelEdit');
const btnReload = document.getElementById('btnReload');
const btnOpenTab = document.getElementById('btnOpenTab');
const btnEditUrl = document.getElementById('btnEditUrl');

let currentUrl = '';

function normalizeAppUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

function loadAppInFrame(url, bustCache = false) {
  currentUrl = url;
  const hostLabel = url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  urlLabel.textContent = hostLabel;
  urlLabel.title = url;
  setupScreen.classList.add('hidden');

  if (bustCache) {
    const u = new URL(url);
    u.searchParams.set('_r', String(Date.now()));
    appFrame.src = u.toString();
  } else {
    appFrame.src = url;
  }
}

function openSetup(allowCancel) {
  webUrlInput.value = currentUrl || DEFAULT_WEB_APP_URL || '';
  errText.textContent = '';
  btnCancelEdit.classList.toggle('hidden', !allowCancel);
  setupScreen.classList.remove('hidden');
  webUrlInput.focus();
}

btnSaveUrl.addEventListener('click', async () => {
  const clean = normalizeAppUrl(webUrlInput.value);
  if (!clean) {
    errText.textContent = 'Đường link không hợp lệ (cần bắt đầu bằng https://...).';
    return;
  }
  await chrome.storage.local.set({ launcherWebAppUrl: clean });
  loadAppInFrame(clean, true);
});

webUrlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') btnSaveUrl.click();
});

btnCancelEdit.addEventListener('click', () => {
  if (currentUrl) setupScreen.classList.add('hidden');
});

btnReload.addEventListener('click', () => {
  if (currentUrl) loadAppInFrame(currentUrl, true);
});

btnOpenTab.addEventListener('click', () => {
  if (currentUrl) window.open(currentUrl, '_blank', 'noopener');
});

btnEditUrl.addEventListener('click', () => {
  openSetup(Boolean(currentUrl));
});

async function initLauncher() {
  const data = await chrome.storage.local.get(['launcherWebAppUrl']);
  const saved = normalizeAppUrl(data.launcherWebAppUrl || DEFAULT_WEB_APP_URL);
  if (saved) {
    loadAppInFrame(saved, false);
  } else {
    openSetup(false);
  }
}

initLauncher();
