"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  powerMonitor,
  safeStorage,
  shell,
  systemPreferences,
} = require("electron");
const { VaultError, VaultStore } = require("./vault");
const {
  shouldRunIdleTimer,
  shouldLockForPowerEvent,
} = require("./security-policy");

const APP_NAME = "Acount";
const BRAND_NAME = "Coffer";
const AUTO_LOCK_MS = 10 * 60 * 1000;
const CLIPBOARD_CLEAR_MS = 30 * 1000;

app.setName(APP_NAME);

const DATA_DIRECTORY =
  !app.isPackaged && process.env.ACOUNT_DATA_DIR
    ? path.resolve(process.env.ACOUNT_DATA_DIR)
    : path.join(app.getPath("appData"), app.isPackaged ? APP_NAME : `${APP_NAME} Dev`);
app.setPath("userData", DATA_DIRECTORY);

let mainWindow = null;
let store = null;
let autoLockTimer = null;
let clipboardTimer = null;
let clipboardDigest = null;
let pendingImportPath = null;
let quitting = false;
let requirePasswordOnUnlock = true;
let cachedPreferences = null;

const singleInstanceLock = app.requestSingleInstanceLock();

if (!singleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });
}

function dataDirectory() {
  return DATA_DIRECTORY;
}

function storageFilePath() {
  return path.join(dataDirectory(), "vault.json");
}

function preferencesFilePath() {
  return path.join(dataDirectory(), "preferences.json");
}

async function readPreferences() {
  try {
    const raw = await fs.readFile(preferencesFilePath(), "utf8");
    const parsed = JSON.parse(raw);
    const prefs =
      parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    cachedPreferences = prefs;
    return prefs;
  } catch {
    cachedPreferences = {};
    return {};
  }
}

async function writePreferences(preferences) {
  const target = preferencesFilePath();
  const directory = path.dirname(target);
  const temp = `${target}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  try {
    await fs.writeFile(temp, JSON.stringify(preferences, null, 2), { mode: 0o600 });
    await fs.rename(temp, target);
  } catch (error) {
    await fs.unlink(temp).catch(() => {});
    throw error;
  }
}

async function updatePreferences(patch) {
  const current = await readPreferences();
  const next = { ...current, ...patch };
  for (const [key, value] of Object.entries(next)) {
    if (value === null || value === undefined) {
      delete next[key];
    }
  }
  await writePreferences(next);
  cachedPreferences = next;
  return next;
}

async function readThemePreference() {
  const preferences = await readPreferences();
  return preferences.theme === "light" || preferences.theme === "dark" ? preferences.theme : null;
}

async function writeThemePreference(theme) {
  if (theme !== "light" && theme !== "dark") {
    throw new VaultError("INVALID_INPUT", "主题设置无效。");
  }
  await updatePreferences({ theme });
}

async function touchIdSupported() {
  if (process.platform !== "darwin") {
    return false;
  }
  try {
    return (await safeStorage.isAsyncEncryptionAvailable()) && systemPreferences.canPromptTouchID();
  } catch {
    return false;
  }
}

async function readTouchIdBlob() {
  const preferences = await readPreferences();
  const blob = preferences.touchIdBlob;
  return typeof blob === "string" && blob.length > 0 && blob.length <= 8192 ? blob : null;
}

async function getTouchIdState() {
  const [supported, preferences] = await Promise.all([touchIdSupported(), readPreferences()]);
  const blob = preferences.touchIdBlob;
  return {
    supported,
    enabled:
      supported && typeof blob === "string" && blob.length > 0 && blob.length <= 8192,
    autoEnable: supported && preferences.touchIdAutoEnable !== false,
  };
}

async function promptTouchId(reason) {
  try {
    await systemPreferences.promptTouchID(reason);
  } catch {
    throw new VaultError("TOUCH_ID_FAILED", "Touch ID 验证未通过或已取消。");
  }
}

async function storeCurrentSessionKeyForTouchId() {
  const key = store.getSessionKey();
  try {
    const encrypted = await safeStorage.encryptStringAsync(key.toString("base64"));
    await updatePreferences({
      touchIdBlob: encrypted.toString("base64"),
      touchIdAutoEnable: true,
    });
  } finally {
    key.fill(0);
  }
}

async function clearTouchIdCredential() {
  const preferences = await readPreferences();
  if (preferences.touchIdBlob) {
    await updatePreferences({ touchIdBlob: null });
  }
}

async function autoUnlockSupported() {
  if (process.platform !== "darwin" && process.platform !== "win32") {
    return false;
  }
  try {
    return await safeStorage.isAsyncEncryptionAvailable();
  } catch {
    return false;
  }
}

async function getSecurityState() {
  const [supported, preferences] = await Promise.all([autoUnlockSupported(), readPreferences()]);
  cachedPreferences = preferences;
  const requirePassword = preferences.requirePasswordOnUnlock !== false;
  requirePasswordOnUnlock = requirePassword;
  const blob = preferences.deviceAutoUnlockBlob;
  return {
    requirePassword,
    idleAutoLock: preferences.idleAutoLock === true,
    lockOnSystemLock: preferences.lockOnSystemLock === true,
    autoUnlockAvailable: supported,
    autoUnlockReady:
      supported &&
      !requirePassword &&
      typeof blob === "string" &&
      blob.length > 0 &&
      blob.length <= 8192,
  };
}

async function decryptSafeStorageBlob(blob, preferenceKey) {
  let result = await safeStorage.decryptStringAsync(Buffer.from(blob, "base64"));
  if (result.shouldReEncrypt) {
    result = await safeStorage.decryptStringAsync(Buffer.from(blob, "base64"));
    const refreshed = await safeStorage.encryptStringAsync(result.result);
    await updatePreferences({ [preferenceKey]: refreshed.toString("base64") });
  }
  return result.result;
}

async function storeSessionKeyForAutoUnlock(disableRequirement = false) {
  const key = store.getSessionKey();
  try {
    const encrypted = await safeStorage.encryptStringAsync(key.toString("base64"));
    await updatePreferences({
      deviceAutoUnlockBlob: encrypted.toString("base64"),
      ...(disableRequirement ? { requirePasswordOnUnlock: false } : {}),
    });
  } finally {
    key.fill(0);
  }
}

async function refreshAutoUnlockCredential() {
  const preferences = await readPreferences();
  if (preferences.requirePasswordOnUnlock !== false) {
    requirePasswordOnUnlock = true;
    if (preferences.deviceAutoUnlockBlob) {
      await updatePreferences({ deviceAutoUnlockBlob: null });
    }
    return;
  }
  if (!(await autoUnlockSupported())) {
    requirePasswordOnUnlock = true;
    await updatePreferences({
      requirePasswordOnUnlock: true,
      deviceAutoUnlockBlob: null,
    });
    return;
  }
  await storeSessionKeyForAutoUnlock();
  requirePasswordOnUnlock = false;
}

function resetAutoLock() {
  if (autoLockTimer) {
    clearTimeout(autoLockTimer);
    autoLockTimer = null;
  }
  if (
    store &&
    shouldRunIdleTimer({
      unlocked: store.isUnlocked(),
      preferences: cachedPreferences || { idleAutoLock: false },
    })
  ) {
    autoLockTimer = setTimeout(() => lockVault("idle"), AUTO_LOCK_MS);
  }
}

function digestText(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest();
}

function clearOwnClipboard() {
  if (clipboardTimer) {
    clearTimeout(clipboardTimer);
    clipboardTimer = null;
  }
  if (clipboardDigest) {
    try {
      const currentDigest = digestText(clipboard.readText());
      if (
        currentDigest.length === clipboardDigest.length &&
        crypto.timingSafeEqual(currentDigest, clipboardDigest)
      ) {
        clipboard.clear();
      }
    } catch {
      clipboard.clear();
    }
    clipboardDigest.fill(0);
    clipboardDigest = null;
  }
}

function copySensitiveText(text) {
  clearOwnClipboard();
  clipboard.writeText(text);
  clipboardDigest = digestText(text);
  clipboardTimer = setTimeout(clearOwnClipboard, CLIPBOARD_CLEAR_MS);
}

function lockVault(reason = "manual") {
  if (store) {
    store.lock();
  }
  if (autoLockTimer) {
    clearTimeout(autoLockTimer);
    autoLockTimer = null;
  }
  clearOwnClipboard();
  pendingImportPath = null;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("vault:locked", { reason });
  }
}

function registerHandler(channel, handler) {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return { ok: true, data: await handler(...args) };
    } catch (error) {
      if (error instanceof VaultError) {
        return { ok: false, error: { code: error.code, message: error.message } };
      }
      console.error(`[${channel}]`, error && error.message ? error.message : "Unexpected error");
      return {
        ok: false,
        error: { code: "INTERNAL_ERROR", message: "操作没有完成，请稍后重试。" },
      };
    }
  });
}

function registerIpcHandlers() {
  registerHandler("vault:status", async () => ({
    exists: await store.exists(),
    unlocked: store.isUnlocked(),
    platform: process.platform,
    touchId: await getTouchIdState(),
    security: await getSecurityState(),
  }));

  registerHandler("preferences:get-theme", () => readThemePreference());

  registerHandler("preferences:set-theme", (theme) => writeThemePreference(theme));

  registerHandler("vault:create", async (password) => {
    await updatePreferences({
      touchIdBlob: null,
      touchIdAutoEnable: true,
      deviceAutoUnlockBlob: null,
      requirePasswordOnUnlock: true,
    });
    requirePasswordOnUnlock = true;
    await store.create(password);
    resetAutoLock();
    return {
      accounts: store.listAccounts(),
      touchId: await getTouchIdState(),
      security: await getSecurityState(),
    };
  });

  registerHandler("vault:unlock", async (password) => {
    await store.unlock(password);
    await refreshAutoUnlockCredential().catch(() => {
      requirePasswordOnUnlock = true;
    });
    resetAutoLock();
    return {
      accounts: store.listAccounts(),
      touchId: await getTouchIdState(),
      security: await getSecurityState(),
    };
  });

  registerHandler("vault:lock", async () => {
    lockVault("manual");
    return true;
  });

  registerHandler("vault:change-password", async (currentPassword, newPassword) => {
    await store.changePassword(currentPassword, newPassword);
    if (await readTouchIdBlob()) {
      try {
        await storeCurrentSessionKeyForTouchId();
      } catch {
        await clearTouchIdCredential().catch(() => {});
      }
    }
    await refreshAutoUnlockCredential().catch(() => {
      requirePasswordOnUnlock = true;
    });
    resetAutoLock();
    return { touchId: await getTouchIdState(), security: await getSecurityState() };
  });

  registerHandler("vault:activity", async () => {
    resetAutoLock();
    return true;
  });

  registerHandler("vault:reset", async (confirmation) => {
    if (confirmation !== "重置") {
      throw new VaultError("INVALID_INPUT", "请输入“重置”确认删除。");
    }
    await updatePreferences({
      touchIdBlob: null,
      touchIdAutoEnable: true,
      deviceAutoUnlockBlob: null,
      requirePasswordOnUnlock: true,
    });
    requirePasswordOnUnlock = true;
    await store.reset();
    lockVault("reset");
    return true;
  });

  registerHandler("touch-id:enable", async () => {
    if (!(await touchIdSupported())) {
      throw new VaultError("TOUCH_ID_UNAVAILABLE", "这台设备当前无法使用 Touch ID 解锁。");
    }
    store.requireUnlocked();
    await promptTouchId(`启用 Touch ID 解锁 ${BRAND_NAME}`);
    await storeCurrentSessionKeyForTouchId();
    return getTouchIdState();
  });

  registerHandler("touch-id:disable", async () => {
    await updatePreferences({ touchIdBlob: null, touchIdAutoEnable: false });
    return getTouchIdState();
  });

  registerHandler("touch-id:unlock", async () => {
    if (!(await touchIdSupported())) {
      throw new VaultError("TOUCH_ID_UNAVAILABLE", "这台设备当前无法使用 Touch ID 解锁。");
    }
    const blob = await readTouchIdBlob();
    if (!blob) {
      throw new VaultError("TOUCH_ID_NOT_ENABLED", "尚未启用 Touch ID 解锁，请先用主密码解锁。");
    }
    await promptTouchId(`解锁 ${BRAND_NAME} 保险库`);
    let decoded;
    let key;
    try {
      decoded = await decryptSafeStorageBlob(blob, "touchIdBlob");
      key = Buffer.from(decoded, "base64");
    } catch {
      await clearTouchIdCredential();
      throw new VaultError(
        "TOUCH_ID_INVALID",
        "Touch ID 解锁凭据已失效，请使用主密码解锁并重新启用。",
      );
    } finally {
      decoded = null;
    }
    if (!key || key.length !== 32) {
      if (key) {
        key.fill(0);
      }
      await clearTouchIdCredential();
      throw new VaultError(
        "TOUCH_ID_INVALID",
        "Touch ID 解锁凭据已失效，请使用主密码解锁并重新启用。",
      );
    }
    try {
      await store.unlockWithSessionKey(key);
    } catch (error) {
      await clearTouchIdCredential();
      throw error instanceof VaultError
        ? error
        : new VaultError(
            "TOUCH_ID_INVALID",
            "Touch ID 解锁凭据已失效，请使用主密码解锁并重新启用。",
          );
    }
    await refreshAutoUnlockCredential().catch(() => {
      requirePasswordOnUnlock = true;
    });
    resetAutoLock();
    return {
      accounts: store.listAccounts(),
      touchId: await getTouchIdState(),
      security: await getSecurityState(),
    };
  });

  registerHandler("security:set-require-password", async (required) => {
    if (typeof required !== "boolean") {
      throw new VaultError("INVALID_INPUT", "设置无效。");
    }
    if (required) {
      await updatePreferences({
        requirePasswordOnUnlock: true,
        deviceAutoUnlockBlob: null,
      });
      requirePasswordOnUnlock = true;
      resetAutoLock();
      return getSecurityState();
    }
    if (!(await autoUnlockSupported())) {
      throw new VaultError(
        "AUTO_UNLOCK_UNAVAILABLE",
        "当前系统安全存储不可用，无法开启免密解锁。",
      );
    }
    store.requireUnlocked();
    await storeSessionKeyForAutoUnlock(true);
    requirePasswordOnUnlock = false;
    resetAutoLock();
    return getSecurityState();
  });

  registerHandler("security:set-lock-preferences", async (patch) => {
    const clean = {};
    if (patch && typeof patch.idleAutoLock === "boolean") {
      clean.idleAutoLock = patch.idleAutoLock;
    }
    if (patch && typeof patch.lockOnSystemLock === "boolean") {
      clean.lockOnSystemLock = patch.lockOnSystemLock;
    }
    if (Object.keys(clean).length > 0) {
      await updatePreferences(clean);
    }
    resetAutoLock();
    return getSecurityState();
  });

  registerHandler("vault:auto-unlock", async () => {
    const preferences = await readPreferences();
    if (preferences.requirePasswordOnUnlock !== false) {
      throw new VaultError("AUTO_UNLOCK_UNAVAILABLE", "当前已开启每次验证，请输入主密码。");
    }
    if (!(await autoUnlockSupported())) {
      throw new VaultError("AUTO_UNLOCK_UNAVAILABLE", "当前系统安全存储不可用，请输入主密码。");
    }
    const blob = preferences.deviceAutoUnlockBlob;
    if (typeof blob !== "string" || blob.length === 0 || blob.length > 8192) {
      throw new VaultError("AUTO_UNLOCK_UNAVAILABLE", "免密解锁凭据不存在，请输入主密码。");
    }
    let decoded;
    let key;
    try {
      decoded = await decryptSafeStorageBlob(blob, "deviceAutoUnlockBlob");
      key = Buffer.from(decoded, "base64");
    } catch {
      await updatePreferences({ deviceAutoUnlockBlob: null }).catch(() => {});
      throw new VaultError("AUTO_UNLOCK_INVALID", "免密解锁凭据已失效，请输入主密码。");
    } finally {
      decoded = null;
    }
    if (!key || key.length !== 32) {
      if (key) {
        key.fill(0);
      }
      await updatePreferences({ deviceAutoUnlockBlob: null }).catch(() => {});
      throw new VaultError("AUTO_UNLOCK_INVALID", "免密解锁凭据已失效，请输入主密码。");
    }
    try {
      await store.unlockWithSessionKey(key);
    } catch (error) {
      await updatePreferences({ deviceAutoUnlockBlob: null }).catch(() => {});
      throw error instanceof VaultError
        ? error
        : new VaultError("AUTO_UNLOCK_INVALID", "免密解锁凭据已失效，请输入主密码。");
    }
    requirePasswordOnUnlock = false;
    resetAutoLock();
    return {
      accounts: store.listAccounts(),
      touchId: await getTouchIdState(),
      security: await getSecurityState(),
    };
  });

  registerHandler("accounts:list", async (query) => {
    resetAutoLock();
    return store.listAccounts(query);
  });

  registerHandler("accounts:get", async (id) => {
    resetAutoLock();
    return store.getAccount(id);
  });

  registerHandler("accounts:create", async (input) => {
    resetAutoLock();
    return store.createAccount(input);
  });

  registerHandler("accounts:update", async (id, input) => {
    resetAutoLock();
    return store.updateAccount(id, input);
  });

  registerHandler("accounts:delete", async (id) => {
    resetAutoLock();
    return store.deleteAccount(id);
  });

  registerHandler("accounts:reorder", async (orderedIds) => {
    resetAutoLock();
    return store.reorderAccounts(orderedIds);
  });

  registerHandler("accounts:copy", async (id, environmentId, field) => {
    resetAutoLock();
    const labels = { username: "用户名", password: "密码", website: "网站", notes: "备注" };
    if (!Object.hasOwn(labels, field)) {
      throw new VaultError("INVALID_INPUT", "无法复制该字段。");
    }
    const account = store.getAccount(id);
    if (field === "notes") {
      if (!account.notes) {
        throw new VaultError("EMPTY_FIELD", "这个账号还没有填写备注。");
      }
      copySensitiveText(account.notes);
      return { copied: true, clearAfterSeconds: CLIPBOARD_CLEAR_MS / 1000 };
    }
    const environment = account.environments.find((item) => item.id === environmentId);
    if (!environment) {
      throw new VaultError("ENVIRONMENT_NOT_FOUND", "没有找到这个环境。");
    }
    const value = environment[field];
    if (!value) {
      throw new VaultError("EMPTY_FIELD", `这个账号还没有填写${labels[field]}。`);
    }
    copySensitiveText(value);
    return { copied: true, clearAfterSeconds: CLIPBOARD_CLEAR_MS / 1000 };
  });

  registerHandler("groups:list", async () => {
    resetAutoLock();
    return store.listGroups();
  });

  registerHandler("groups:create", async (name) => {
    resetAutoLock();
    return store.createGroup(name);
  });

  registerHandler("groups:rename", async (name, nextName) => {
    resetAutoLock();
    return store.renameGroup(name, nextName);
  });

  registerHandler("groups:delete", async (name) => {
    resetAutoLock();
    return store.deleteGroup(name);
  });

  registerHandler("todos:list", async () => {
    resetAutoLock();
    return store.listTodos();
  });

  registerHandler("todos:create", async (input) => {
    resetAutoLock();
    return store.createTodo(input);
  });

  registerHandler("todos:update", async (id, input) => {
    resetAutoLock();
    return store.updateTodo(id, input);
  });

  registerHandler("todos:toggle", async (id) => {
    resetAutoLock();
    return store.toggleTodo(id);
  });

  registerHandler("todos:delete", async (id) => {
    resetAutoLock();
    return store.deleteTodo(id);
  });

  registerHandler("todos:clear-completed", async () => {
    resetAutoLock();
    return store.clearCompletedTodos();
  });

  registerHandler("todos:reorder", async (orderedIds) => {
    resetAutoLock();
    return store.reorderTodos(orderedIds);
  });

  registerHandler("memos:list", async (query) => {
    resetAutoLock();
    return store.listMemos(query);
  });

  registerHandler("memos:create", async (input) => {
    resetAutoLock();
    return store.createMemo(input);
  });

  registerHandler("memos:update", async (id, input) => {
    resetAutoLock();
    return store.updateMemo(id, input);
  });

  registerHandler("memos:delete", async (id) => {
    resetAutoLock();
    return store.deleteMemo(id);
  });

  registerHandler("configs:list", async (query) => {
    resetAutoLock();
    return store.listConfigs(query);
  });

  registerHandler("configs:create", async (input) => {
    resetAutoLock();
    return store.createConfig(input);
  });

  registerHandler("configs:update", async (id, input) => {
    resetAutoLock();
    return store.updateConfig(id, input);
  });

  registerHandler("configs:delete", async (id) => {
    resetAutoLock();
    return store.deleteConfig(id);
  });

  registerHandler("websites:list", async () => {
    resetAutoLock();
    return store.listWebsites();
  });

  registerHandler("websites:create", async (input) => {
    resetAutoLock();
    return store.createWebsite(input);
  });

  registerHandler("websites:update", async (id, input) => {
    resetAutoLock();
    return store.updateWebsite(id, input);
  });

  registerHandler("websites:delete", async (id) => {
    resetAutoLock();
    return store.deleteWebsite(id);
  });

  registerHandler("websites:open", async (id) => {
    resetAutoLock();
    const website = store.getWebsite(id);
    const parsed = new URL(website.url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new VaultError("INVALID_INPUT", "网站链接只支持 http 或 https。");
    }
    await shell.openExternal(parsed.toString());
    return true;
  });

  registerHandler("websites:copy", async (id) => {
    resetAutoLock();
    const website = store.getWebsite(id);
    copySensitiveText(website.url);
    return { copied: true, clearAfterSeconds: CLIPBOARD_CLEAR_MS / 1000 };
  });

  registerHandler("environments:open", async (id, environmentId) => {
    resetAutoLock();
    const account = store.getAccount(id);
    const environment = account.environments.find((item) => item.id === environmentId);
    if (!environment || !environment.website) {
      throw new VaultError("EMPTY_FIELD", "这个环境还没有填写网站。");
    }
    let raw = environment.website.trim();
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
      raw = `https://${raw}`;
    }
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:" || !parsed.hostname) {
      throw new VaultError("INVALID_INPUT", "网站链接只支持 http 或 https。");
    }
    await shell.openExternal(parsed.toString());
    return true;
  });

  registerHandler("backup:export", async () => {
    store.requireUnlocked();
    const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
    const result = await dialog.showSaveDialog(mainWindow, {
      title: "导出加密备份",
      defaultPath: path.join(app.getPath("documents"), `Acount-backup-${date}.acvault`),
      filters: [{ name: "Acount 加密备份", extensions: ["acvault"] }],
    });
    if (result.canceled || !result.filePath) {
      return { cancelled: true };
    }
    const destination = result.filePath.toLowerCase().endsWith(".acvault")
      ? result.filePath
      : `${result.filePath}.acvault`;
    await store.exportBackup(destination);
    resetAutoLock();
    return { cancelled: false, path: destination };
  });

  registerHandler("backup:choose", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "选择加密备份",
      properties: ["openFile"],
      filters: [
        { name: "Acount 加密备份", extensions: ["acvault"] },
        { name: "所有文件", extensions: ["*"] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true };
    }
    pendingImportPath = result.filePaths[0];
    return { cancelled: false, name: path.basename(pendingImportPath) };
  });

  registerHandler("backup:import", async (password) => {
    if (!pendingImportPath) {
      throw new VaultError("INVALID_INPUT", "请先选择要恢复的备份文件。");
    }
    const accounts = await store.importBackup(pendingImportPath, password);
    await clearTouchIdCredential();
    await refreshAutoUnlockCredential().catch(() => {
      requirePasswordOnUnlock = true;
    });
    pendingImportPath = null;
    resetAutoLock();
    return {
      accounts,
      touchId: await getTouchIdState(),
      security: await getSecurityState(),
    };
  });
}

function buildApplicationMenu() {
  if (process.platform !== "darwin") {
    return;
  }
  const template = [
    {
      label: BRAND_NAME,
      submenu: [
        { role: "about" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "编辑",
      submenu: [
        { role: "undo", label: "撤销" },
        { role: "redo", label: "重做" },
        { type: "separator" },
        { role: "cut", label: "剪切" },
        { role: "copy", label: "复制" },
        { role: "paste", label: "粘贴" },
        { role: "pasteAndMatchStyle", label: "粘贴并匹配样式" },
        { role: "delete", label: "删除" },
        { role: "selectAll", label: "全选" },
      ],
    },
    {
      label: "窗口",
      submenu: [
        { role: "minimize", label: "最小化" },
        { role: "zoom", label: "缩放" },
        { type: "separator" },
        { role: "front", label: "前置全部窗口" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 800,
    minWidth: 980,
    minHeight: 620,
    show: false,
    title: BRAND_NAME,
    backgroundColor: "#101828",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  mainWindow.webContents.on("will-attach-webview", (event) => event.preventDefault());
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
    if (!quitting) {
      lockVault("window-closed");
    }
  });

  mainWindow.loadFile(path.join(__dirname, "..", "renderer", "index.html"));
}

app.whenReady().then(() => {
  if (!singleInstanceLock) {
    return;
  }
  store = new VaultStore(storageFilePath());
  registerIpcHandlers();
  buildApplicationMenu();
  createWindow();

  powerMonitor.on("lock-screen", () => {
    if (shouldLockForPowerEvent("lock-screen", cachedPreferences)) {
      lockVault("system-lock");
    }
  });
  powerMonitor.on("suspend", () => {
    if (shouldLockForPowerEvent("suspend", cachedPreferences)) {
      lockVault("suspend");
    }
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("before-quit", () => {
  quitting = true;
  if (store) {
    store.lock();
  }
  clearOwnClipboard();
  if (autoLockTimer) {
    clearTimeout(autoLockTimer);
    autoLockTimer = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
