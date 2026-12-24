"use strict";

const SVG_NS = "http://www.w3.org/2000/svg";
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const state = {
  screen: "loading",
  activeView: "accounts",
  theme: "light",
  touchId: { supported: false, enabled: false, autoEnable: true },
  security: { requirePassword: true, autoUnlockAvailable: false, autoUnlockReady: false },
  touchIdAutoAttempted: false,
  touchIdAutoUnlockAttempted: false,
  accounts: [],
  websites: [],
  query: "",
  editingId: null,
  editingWebsiteId: null,
  environmentDrafts: [],
  hiddenPasswords: new Set(),
  expandedAccounts: new Set(),
  draggedAccountId: null,
  dragDropHandled: false,
  busy: false,
  lastActivitySent: 0,
  toastTimer: null,
  confirmResolver: null,
};

const elements = {
  setupScreen: $("#setup-screen"),
  lockScreen: $("#lock-screen"),
  vaultScreen: $("#vault-screen"),
  setupForm: $("#setup-form"),
  setupPassword: $("#setup-password"),
  setupConfirm: $("#setup-confirm"),
  setupStrength: $("#setup-strength"),
  setupError: $("#setup-error"),
  setupSubmit: $("#setup-submit"),
  unlockForm: $("#unlock-form"),
  unlockPassword: $("#unlock-password"),
  unlockError: $("#unlock-error"),
  unlockSubmit: $("#unlock-submit"),
  touchIdUnlockBtn: $("#touch-id-unlock-btn"),
  autoUnlockBtn: $("#auto-unlock-btn"),
  restoreFromLock: $("#restore-from-lock"),
  resetFromLock: $("#reset-from-lock"),
  mainPanel: $(".main-panel"),
  accountsView: $("#accounts-view"),
  websitesView: $("#websites-view"),
  navAccounts: $("#nav-accounts"),
  navWebsites: $("#nav-websites"),
  accountSearchBox: $("#account-search-box"),
  accountCount: $("#sidebar-count"),
  websiteCount: $("#website-count"),
  searchInput: $("#search-input"),
  clearSearch: $("#clear-search"),
  listTitle: $("#list-title"),
  listSubtitle: $("#list-subtitle"),
  accountsGrid: $("#accounts-grid"),
  emptyState: $("#empty-state"),
  emptyTitle: $("#empty-title"),
  emptyCopy: $("#empty-copy"),
  emptyAddBtn: $("#empty-add-btn"),
  websitesGrid: $("#websites-grid"),
  websitesEmpty: $("#websites-empty"),
  addWebsiteBtn: $("#add-website-btn"),
  emptyAddWebsiteBtn: $("#empty-add-website-btn"),
  addAccountBtn: $("#add-account-btn"),
  lockBtn: $("#lock-btn"),
  changePasswordBtn: $("#change-password-btn"),
  exportBackupBtn: $("#export-backup-btn"),
  importBackupBtn: $("#import-backup-btn"),
  toggleTouchIdBtn: $("#toggle-touch-id-btn"),
  toggleRequirePasswordBtn: $("#toggle-require-password-btn"),
  accountDialog: $("#account-dialog"),
  accountForm: $("#account-form"),
  accountKicker: $("#account-kicker"),
  accountDialogTitle: $("#account-dialog-title"),
  accountName: $("#account-name"),
  accountNotes: $("#account-notes"),
  accountError: $("#account-error"),
  saveAccountBtn: $("#save-account-btn"),
  deleteAccountBtn: $("#delete-account-btn"),
  addEnvironmentBtn: $("#add-environment-btn"),
  environmentList: $("#environment-list"),
  passwordDialog: $("#password-dialog"),
  passwordForm: $("#password-form"),
  currentMasterPassword: $("#current-master-password"),
  newMasterPassword: $("#new-master-password"),
  confirmMasterPassword: $("#confirm-master-password"),
  passwordStrength: $("#password-strength"),
  passwordError: $("#password-error"),
  savePasswordBtn: $("#save-password-btn"),
  importDialog: $("#import-dialog"),
  importForm: $("#import-form"),
  importFileName: $("#import-file-name"),
  importPassword: $("#import-password"),
  importError: $("#import-error"),
  confirmImportBtn: $("#confirm-import-btn"),
  websiteDialog: $("#website-dialog"),
  websiteForm: $("#website-form"),
  websiteKicker: $("#website-kicker"),
  websiteDialogTitle: $("#website-dialog-title"),
  websiteTitle: $("#website-title"),
  websiteUrl: $("#website-url"),
  websitePurpose: $("#website-purpose"),
  websiteError: $("#website-error"),
  saveWebsiteBtn: $("#save-website-btn"),
  confirmDialog: $("#confirm-dialog"),
  confirmForm: $("#confirm-form"),
  confirmTitle: $("#confirm-title"),
  confirmMessage: $("#confirm-message"),
  confirmActionBtn: $("#confirm-action-btn"),
  resetDialog: $("#reset-dialog"),
  resetForm: $("#reset-form"),
  resetConfirmation: $("#reset-confirmation"),
  resetError: $("#reset-error"),
  confirmResetBtn: $("#confirm-reset-btn"),
  toast: $("#toast"),
  toastMessage: $("#toast-message"),
};

function icon(name) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#icon-${name}`);
  svg.append(use);
  return svg;
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function showError(element, message) {
  element.textContent = message;
  element.classList.remove("hidden");
}

function clearError(element) {
  element.textContent = "";
  element.classList.add("hidden");
}

function setBusy(button, busy, busyLabel = "处理中…") {
  if (busy) {
    if (!button.dataset.originalHtml) {
      button.dataset.originalHtml = button.innerHTML;
    }
    button.textContent = busyLabel;
    button.disabled = true;
  } else {
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
    button.disabled = false;
  }
}

function showToast(message) {
  elements.toastMessage.textContent = message;
  elements.toast.classList.add("show");
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
  }
  state.toastTimer = setTimeout(() => {
    elements.toast.classList.remove("show");
    state.toastTimer = null;
  }, 2800);
}

function initialTheme() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme, persist = false) {
  const normalized = theme === "dark" ? "dark" : "light";
  state.theme = normalized;
  document.documentElement.dataset.theme = normalized;
  const nextTheme = normalized === "dark" ? "light" : "dark";
  const nextLabel = nextTheme === "dark" ? "深色模式" : "浅色模式";
  $$("[data-theme-toggle]").forEach((button) => {
    const use = $("use", button);
    if (use) {
      use.setAttribute("href", nextTheme === "dark" ? "#icon-moon" : "#icon-sun");
    }
    const label = $("[data-theme-label]", button);
    if (label) {
      label.textContent = nextLabel;
    }
    button.setAttribute("aria-label", `切换到${nextLabel}`);
    button.title = `切换到${nextLabel}`;
  });
  if (persist) {
    const save = window.acount?.preferences?.setTheme;
    if (typeof save === "function") {
      save(normalized).catch(() => {});
    }
  }
}

function toggleTheme() {
  applyTheme(state.theme === "dark" ? "light" : "dark", true);
}

function updateTouchIdUi() {
  const { supported, enabled } = state.touchId;
  elements.touchIdUnlockBtn.classList.toggle("hidden", !(supported && enabled));
  elements.toggleTouchIdBtn.classList.toggle("hidden", !supported);
  const label = enabled ? "关闭 Touch ID 解锁" : "启用 Touch ID 解锁";
  const labelElement = $("#touch-id-label", elements.toggleTouchIdBtn);
  if (labelElement) {
    labelElement.textContent = label;
  }
  elements.toggleTouchIdBtn.title = label;
  elements.toggleTouchIdBtn.setAttribute("aria-label", label);
}

function setTouchIdState(touchId) {
  state.touchId = {
    supported: Boolean(touchId && touchId.supported),
    enabled: Boolean(touchId && touchId.enabled),
    autoEnable: Boolean(touchId && touchId.autoEnable),
  };
  updateTouchIdUi();
}

function updateSecurityUi() {
  const { requirePassword, autoUnlockReady } = state.security;
  elements.toggleRequirePasswordBtn.setAttribute("aria-checked", String(requirePassword));
  const toggleLabel = requirePassword
    ? "每次打开需验证：已开启"
    : "每次打开需验证：已关闭，将免密启动";
  elements.toggleRequirePasswordBtn.title = toggleLabel;
  elements.toggleRequirePasswordBtn.setAttribute("aria-label", toggleLabel);
  elements.autoUnlockBtn.classList.toggle(
    "hidden",
    !(!requirePassword && autoUnlockReady),
  );
}

function setSecurityState(security) {
  state.security = {
    requirePassword: !security || security.requirePassword !== false,
    autoUnlockAvailable: Boolean(security && security.autoUnlockAvailable),
    autoUnlockReady: Boolean(security && security.autoUnlockReady),
  };
  updateSecurityUi();
}

async function tryAutoUnlock(automatic = false) {
  if (!automatic) {
    clearError(elements.unlockError);
    setBusy(elements.autoUnlockBtn, true, "正在免密解锁…");
  }
  try {
    const result = await window.acount.vault.autoUnlock();
    setTouchIdState(result.touchId);
    setSecurityState(result.security);
    showVault(result.accounts);
    return true;
  } catch (error) {
    setSecurityState({
      ...state.security,
      autoUnlockReady: false,
    });
    if (!automatic && state.screen === "lock") {
      showError(elements.unlockError, error.message || "免密解锁失败，请输入主密码。");
      elements.unlockPassword.focus();
    }
    return false;
  } finally {
    if (!automatic) {
      setBusy(elements.autoUnlockBtn, false);
    }
  }
}

async function maybeAutoEnableTouchId() {
  if (
    state.touchIdAutoAttempted ||
    !state.touchId.supported ||
    state.touchId.enabled ||
    !state.touchId.autoEnable
  ) {
    return;
  }
  state.touchIdAutoAttempted = true;
  try {
    const nextState = await window.acount.touchId.enable();
    setTouchIdState(nextState);
    if (nextState.enabled) {
      showToast("已默认启用 Touch ID 解锁");
    }
  } catch (error) {
    if (error.code === "TOUCH_ID_FAILED") {
      try {
        const nextState = await window.acount.touchId.disable();
        setTouchIdState(nextState);
      } catch {
        // Keep the current fingerprint-preference state if it cannot be updated.
      }
      return;
    }
    showToast(error.message || "Touch ID 自动启用失败，可稍后手动开启。");
  }
}

async function unlockWithTouchId(automatic = false) {
  if (state.screen !== "lock") {
    return;
  }
  if (!automatic) {
    clearError(elements.unlockError);
  }
  setBusy(elements.touchIdUnlockBtn, true, "等待 Touch ID…");
  try {
    const result = await window.acount.touchId.unlock();
    setTouchIdState(result.touchId);
    setSecurityState(result.security);
    showVault(result.accounts);
  } catch (error) {
    if (error.code !== "TOUCH_ID_FAILED") {
      setTouchIdState({
        supported: state.touchId.supported,
        enabled: false,
        autoEnable: true,
      });
      showError(elements.unlockError, error.message || "Touch ID 解锁失败，请使用主密码。");
      elements.unlockPassword.focus();
    }
  } finally {
    setBusy(elements.touchIdUnlockBtn, false);
  }
}

async function maybeAutoUnlockWithTouchId() {
  if (
    state.touchIdAutoUnlockAttempted ||
    state.screen !== "lock" ||
    !state.touchId.supported ||
    !state.touchId.enabled
  ) {
    return;
  }
  state.touchIdAutoUnlockAttempted = true;
  await unlockWithTouchId(true);
}

function updateStrength(input, target) {
  const length = Array.from(input.value.normalize("NFC")).length;
  let level = 0;
  let label = target === elements.passwordStrength ? "输入新主密码" : "输入主密码";
  if (length > 0 && length < 8) {
    level = 1;
    label = "太短了";
  } else if (length >= 8 && length < 12) {
    level = 2;
    label = "还可以";
  } else if (length >= 12 && length < 16) {
    level = 3;
    label = "不错";
  } else if (length >= 16) {
    level = 4;
    label = "很强";
  }
  target.dataset.level = String(level);
  $("span", target).textContent = label;
}

function closeDialog(dialog) {
  if (dialog.open) {
    dialog.close();
  }
}

function closeAllDialogs() {
  $$("dialog[open]").forEach((dialog) => dialog.close());
}

function clearHiddenPasswords() {
  state.hiddenPasswords.clear();
}

function clearExpandedAccounts() {
  state.expandedAccounts.clear();
}

function setPasswordVisibility(input, button, visible) {
  input.type = visible ? "text" : "password";
  button.setAttribute("aria-label", visible ? "隐藏密码" : "显示密码");
  const use = $("use", button);
  use.setAttribute("href", visible ? "#icon-eye-off" : "#icon-eye");
}

function resetAccountForm() {
  elements.accountForm.reset();
  clearError(elements.accountError);
  state.environmentDrafts = [];
  elements.environmentList.replaceChildren();
  elements.deleteAccountBtn.classList.add("hidden");
  state.editingId = null;
}

function resetWebsiteForm() {
  elements.websiteForm.reset();
  clearError(elements.websiteError);
  state.editingWebsiteId = null;
}

function createEnvironmentDraft(environment = {}) {
  const clientId =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `env-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return {
    clientId,
    id: typeof environment.id === "string" && environment.id ? environment.id : null,
    label: typeof environment.label === "string" ? environment.label : "",
    username: typeof environment.username === "string" ? environment.username : "",
    password: typeof environment.password === "string" ? environment.password : "",
    website: typeof environment.website === "string" ? environment.website : "",
  };
}

function renderEnvironmentEditors() {
  elements.environmentList.replaceChildren();
  state.environmentDrafts.forEach((draft, index) => {
    const editor = createElement("div", "environment-editor");
    editor.dataset.clientId = draft.clientId;

    const head = createElement("div", "environment-editor-head");
    const number = createElement("span", "environment-index", String(index + 1));
    const labelWrap = createElement("div", "input-wrap");
    labelWrap.append(icon("shield"));
    const labelInput = document.createElement("input");
    labelInput.type = "text";
    labelInput.maxLength = 80;
    labelInput.className = "environment-label-input";
    labelInput.placeholder = index === 0 ? "例如：默认环境、生产环境" : "例如：开发环境、测试环境";
    labelInput.value = draft.label;
    labelInput.setAttribute("aria-label", `环境 ${index + 1} 名称`);
    labelInput.addEventListener("input", () => {
      draft.label = labelInput.value;
    });
    labelWrap.append(labelInput);

    const removeButton = createElement("button", "icon-btn environment-remove");
    removeButton.type = "button";
    removeButton.title = state.environmentDrafts.length === 1 ? "至少保留一个环境" : "删除这个环境";
    removeButton.setAttribute("aria-label", removeButton.title);
    removeButton.disabled = state.environmentDrafts.length === 1;
    removeButton.append(icon("trash"));
    removeButton.addEventListener("click", () => {
      if (state.environmentDrafts.length === 1) {
        return;
      }
      state.environmentDrafts = state.environmentDrafts.filter(
        (item) => item.clientId !== draft.clientId,
      );
      renderEnvironmentEditors();
    });
    head.append(number, labelWrap, removeButton);

    const fields = createElement("div", "environment-fields");

    const usernameWrap = createElement("div", "input-wrap");
    usernameWrap.append(icon("user"));
    const usernameInput = document.createElement("input");
    usernameInput.type = "text";
    usernameInput.maxLength = 300;
    usernameInput.placeholder = "用户名 / 邮箱";
    usernameInput.value = draft.username;
    usernameInput.autocomplete = "off";
    usernameInput.setAttribute("aria-label", `环境 ${index + 1} 用户名`);
    usernameInput.addEventListener("input", () => {
      draft.username = usernameInput.value;
    });
    usernameWrap.append(usernameInput);

    const passwordWrap = createElement("div", "input-wrap");
    passwordWrap.append(icon("key"));
    const passwordInput = document.createElement("input");
    passwordInput.type = "password";
    passwordInput.maxLength = 4096;
    passwordInput.placeholder = "密码";
    passwordInput.value = draft.password;
    passwordInput.autocomplete = "new-password";
    passwordInput.setAttribute("aria-label", `环境 ${index + 1} 密码`);
    passwordInput.addEventListener("input", () => {
      draft.password = passwordInput.value;
    });
    const passwordToggle = createElement("button", "input-action");
    passwordToggle.type = "button";
    passwordToggle.setAttribute("aria-label", "显示密码");
    passwordToggle.append(icon("eye"));
    passwordToggle.addEventListener("click", () => {
      setPasswordVisibility(passwordInput, passwordToggle, passwordInput.type === "password");
    });
    passwordWrap.append(passwordInput, passwordToggle);

    const websiteWrap = createElement("div", "input-wrap");
    websiteWrap.append(icon("globe"));
    const websiteInput = document.createElement("input");
    websiteInput.type = "text";
    websiteInput.maxLength = 600;
    websiteInput.placeholder = "网站（可选）";
    websiteInput.value = draft.website;
    websiteInput.autocomplete = "off";
    websiteInput.setAttribute("aria-label", `环境 ${index + 1} 网站`);
    websiteInput.addEventListener("input", () => {
      draft.website = websiteInput.value;
    });
    websiteWrap.append(websiteInput);

    fields.append(usernameWrap, passwordWrap, websiteWrap);
    editor.append(head, fields);
    elements.environmentList.append(editor);
  });
  elements.addEnvironmentBtn.disabled = state.environmentDrafts.length >= 20;
}

function clearSensitiveUi() {
  clearHiddenPasswords();
  clearExpandedAccounts();
  closeAllDialogs();
  state.activeView = "accounts";
  state.accounts = [];
  state.websites = [];
  state.query = "";
  state.editingId = null;
  state.editingWebsiteId = null;
  state.draggedAccountId = null;
  state.dragDropHandled = false;
  elements.accountsGrid.replaceChildren();
  elements.websitesGrid.replaceChildren();
  elements.websitesGrid.classList.add("hidden");
  elements.websitesEmpty.classList.add("hidden");
  elements.websiteCount.textContent = "0";
  elements.searchInput.value = "";
  elements.clearSearch.classList.add("hidden");
  elements.unlockPassword.value = "";
  elements.setupForm.reset();
  elements.unlockForm.reset();
  resetAccountForm();
  resetWebsiteForm();
  elements.passwordForm.reset();
  elements.importForm.reset();
  elements.resetForm.reset();
  clearError(elements.setupError);
  clearError(elements.unlockError);
  clearError(elements.accountError);
  clearError(elements.passwordError);
  clearError(elements.importError);
  clearError(elements.resetError);
  updateStrength(elements.setupPassword, elements.setupStrength);
  updateStrength(elements.newMasterPassword, elements.passwordStrength);
  setActiveView("accounts");
}

function showScreen(name) {
  state.screen = name;
  elements.setupScreen.classList.toggle("hidden", name !== "setup");
  elements.lockScreen.classList.toggle("hidden", name !== "lock");
  elements.vaultScreen.classList.toggle("hidden", name !== "vault");
}

function setActiveView(view) {
  const target = view === "websites" ? "websites" : "accounts";
  state.activeView = target;
  elements.accountsView.classList.toggle("hidden", target !== "accounts");
  elements.websitesView.classList.toggle("hidden", target !== "websites");
  elements.navAccounts.classList.toggle("active", target === "accounts");
  elements.navWebsites.classList.toggle("active", target === "websites");
  elements.accountSearchBox.classList.toggle("hidden", target !== "accounts");
  if (elements.mainPanel) {
    elements.mainPanel.scrollTop = 0;
  }
  if (target === "websites") {
    renderWebsites();
    void loadWebsites();
  }
}

async function loadWebsites({ render = true } = {}) {
  try {
    const websites = await window.acount.websites.list();
    state.websites = Array.isArray(websites) ? websites : [];
    elements.websiteCount.textContent = String(state.websites.length);
    if (render) {
      renderWebsites();
    }
  } catch (error) {
    showToast(error.message || "读取网站列表失败。");
  }
}

function showSetup() {
  clearSensitiveUi();
  showScreen("setup");
  requestAnimationFrame(() => elements.setupPassword.focus());
}

function showLock() {
  clearSensitiveUi();
  showScreen("lock");
  requestAnimationFrame(() => elements.unlockPassword.focus());
}

function showVault(accounts) {
  clearHiddenPasswords();
  clearExpandedAccounts();
  state.accounts = Array.isArray(accounts) ? accounts : [];
  state.websites = [];
  state.query = "";
  elements.websitesGrid.replaceChildren();
  elements.websiteCount.textContent = "0";
  elements.searchInput.value = "";
  elements.clearSearch.classList.add("hidden");
  setActiveView("accounts");
  showScreen("vault");
  renderAccounts();
  void loadWebsites({ render: false });
}

function toneFor(name) {
  let hash = 0;
  for (const character of name) {
    hash = (hash * 31 + character.codePointAt(0)) >>> 0;
  }
  return hash % 6;
}

function formatShortDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const now = new Date();
  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function filteredAccounts() {
  const query = state.query.trim().toLocaleLowerCase();
  if (!query) {
    return state.accounts;
  }
  return state.accounts.filter((account) =>
    [
      account.name,
      account.notes,
      ...(account.environments || []).flatMap((environment) => [
        environment.label,
        environment.username,
        environment.website,
      ]),
    ]
      .join("\n")
      .toLocaleLowerCase()
      .includes(query),
  );
}

function togglePasswordVisibility(accountId, environmentId) {
  const key = `${accountId}:${environmentId}`;
  if (state.hiddenPasswords.has(key)) {
    state.hiddenPasswords.delete(key);
  } else {
    state.hiddenPasswords.add(key);
  }
  renderAccounts();
}

async function copyAccountField(accountId, environmentId, field) {
  try {
    const result = await window.acount.accounts.copyField(accountId, environmentId, field);
    showToast(
      field === "password"
        ? `密码已复制，${result.clearAfterSeconds} 秒后自动清除`
        : `用户名已复制，${result.clearAfterSeconds} 秒后自动清除`,
    );
  } catch (error) {
    showToast(error.message || "复制失败。");
  }
}

async function deleteAccountFromCard(account) {
  const confirmed = await askConfirm({
    title: "删除账号？",
    message: `“${account.name}”将从本地保险库中永久删除，无法恢复。`,
    actionLabel: "确认删除",
  });
  if (!confirmed) {
    return;
  }
  try {
    const accounts = await window.acount.accounts.remove(account.id);
    state.accounts = accounts;
    state.hiddenPasswords.clear();
    state.expandedAccounts.delete(account.id);
    renderAccounts();
    showToast("账号已删除");
  } catch (error) {
    showToast(error.message || "删除失败，请重试。");
  }
}

function buildAccountCard(account) {
  const card = createElement("article", "account-card");
  card.dataset.id = account.id;

  const top = createElement("div", "account-top");
  const avatar = createElement("div", "avatar", Array.from(account.name.trim())[0]?.toUpperCase() || "?");
  avatar.dataset.tone = String(toneFor(account.name));

  const identity = createElement("div", "account-identity");
  const name = createElement("h3", "account-name", account.name);
  const summary = createElement(
    "div",
    "username-line",
    account.environmentCount > 1
      ? `${account.environmentCount} 个环境`
      : account.environments[0]?.label || "默认环境",
  );
  identity.append(name, summary);

  const searchActive = state.query.trim().length > 0;
  const isExpanded = state.expandedAccounts.has(account.id);
  const visibleEnvironments =
    isExpanded || searchActive ? account.environments : account.environments.slice(0, 1);

  const actions = createElement("div", "card-actions");
  if (!searchActive && account.environments.length > 1) {
    const toggleButton = createElement("button", "card-environment-toggle");
    toggleButton.type = "button";
    toggleButton.setAttribute("aria-expanded", String(isExpanded));
    toggleButton.title = isExpanded
      ? "收起环境"
      : `展开其余 ${account.environments.length - 1} 个环境`;
    toggleButton.setAttribute("aria-label", toggleButton.title);
    toggleButton.append(
      createElement("span", "", isExpanded ? "收起" : "展开"),
      icon("chevron"),
    );
    toggleButton.addEventListener("click", () => {
      if (state.expandedAccounts.has(account.id)) {
        state.expandedAccounts.delete(account.id);
      } else {
        state.expandedAccounts.add(account.id);
      }
      renderAccounts();
    });
    actions.append(toggleButton);
  }
  const editButton = createElement("button", "icon-btn");
  editButton.type = "button";
  editButton.title = "编辑账号";
  editButton.setAttribute("aria-label", `编辑 ${account.name}`);
  editButton.append(icon("edit"));
  editButton.addEventListener("click", () => openAccountForEdit(account.id));
  actions.append(editButton);
  const deleteButton = createElement("button", "icon-btn danger-icon");
  deleteButton.type = "button";
  deleteButton.title = "删除账号";
  deleteButton.setAttribute("aria-label", `删除 ${account.name}`);
  deleteButton.append(icon("trash"));
  deleteButton.addEventListener("click", () => {
    void deleteAccountFromCard(account);
  });
  actions.append(deleteButton);

  if (!searchActive && state.accounts.length > 1) {
    let allowCardDrag = true;
    card.draggable = true;
    card.classList.add("sortable");
    card.addEventListener("pointerdown", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      allowCardDrag = !(
        target &&
        target.closest(
          "button, a, input, textarea, select, .account-env-row, .account-name, .username-line",
        )
      );
    });
    card.addEventListener("dragstart", (event) => {
      if (!allowCardDrag) {
        event.preventDefault();
        return;
      }
      state.draggedAccountId = account.id;
      state.dragDropHandled = false;
      card.classList.add("dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", account.id);
    });
    card.addEventListener("dragend", () => {
      card.classList.remove("dragging");
      const handled = state.dragDropHandled;
      state.draggedAccountId = null;
      state.dragDropHandled = false;
      if (!handled) {
        renderAccounts();
      }
    });
    card.addEventListener("dragover", (event) => {
      if (!state.draggedAccountId || state.draggedAccountId === account.id) {
        return;
      }
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
      }
      const draggingCard = $$(".account-card", elements.accountsGrid).find(
        (item) => item.dataset.id === state.draggedAccountId,
      );
      if (!draggingCard || draggingCard === card) {
        return;
      }
      const rect = card.getBoundingClientRect();
      const placeAfter = event.clientY > rect.top + rect.height / 2;
      if (placeAfter) {
        card.after(draggingCard);
      } else {
        card.before(draggingCard);
      }
    });
    card.addEventListener("drop", async (event) => {
      if (!state.draggedAccountId) {
        return;
      }
      event.preventDefault();
      state.dragDropHandled = true;
      const orderedIds = $$(".account-card", elements.accountsGrid).map(
        (item) => item.dataset.id,
      );
      try {
        const accounts = await window.acount.accounts.reorder(orderedIds);
        state.accounts = accounts;
        state.draggedAccountId = null;
        renderAccounts();
        showToast("账号顺序已保存");
      } catch (error) {
        state.dragDropHandled = false;
        showToast(error.message || "排序保存失败，请重试。");
        renderAccounts();
      }
    });
  }
  top.append(avatar, identity, actions);

  const environments = createElement("div", "account-environments");
  for (const environment of visibleEnvironments) {
    const environmentRow = createElement("div", "account-env-row");
    environmentRow.dataset.environmentId = environment.id;

    const environmentHead = createElement("div", "account-env-head");
    environmentHead.append(
      createElement("span", "env-pill", environment.label),
      createElement("span", "env-site", environment.website || "未填写网站"),
    );

    const usernameRow = createElement("div", "env-username-row");
    usernameRow.append(
      createElement("span", "env-username", environment.username || "未填写用户名"),
    );
    if (environment.username) {
      const copyUsername = createElement("button", "mini-copy");
      copyUsername.type = "button";
      copyUsername.title = "复制用户名";
      copyUsername.setAttribute(
        "aria-label",
        `复制 ${account.name} / ${environment.label} 的用户名`,
      );
      copyUsername.append(icon("copy"));
      copyUsername.addEventListener("click", () =>
        copyAccountField(account.id, environment.id, "username"),
      );
      usernameRow.append(copyUsername);
    }

    const passwordRow = createElement("div", "password-row");
    const passwordKey = `${account.id}:${environment.id}`;
    const isHidden = state.hiddenPasswords.has(passwordKey);
    const passwordCode = createElement(
      "code",
      `password-code${isHidden ? "" : " visible"}`,
      isHidden ? "••••••••••••" : environment.password || "未填写密码",
    );
    passwordCode.title = isHidden ? "" : environment.password || "";
    const visibilityButton = createElement("button", "icon-btn");
    visibilityButton.type = "button";
    visibilityButton.title = isHidden ? "显示密码" : "隐藏密码";
    visibilityButton.setAttribute(
      "aria-label",
      isHidden
        ? `显示 ${account.name} / ${environment.label} 的密码`
        : `隐藏 ${account.name} / ${environment.label} 的密码`,
    );
    visibilityButton.append(icon(isHidden ? "eye-off" : "eye"));
    visibilityButton.addEventListener("click", () =>
      togglePasswordVisibility(account.id, environment.id),
    );

    const copyPasswordButton = createElement("button", "copy-password-btn");
    copyPasswordButton.type = "button";
    copyPasswordButton.append(icon("copy"), document.createTextNode("复制密码"));
    copyPasswordButton.addEventListener("click", () =>
      copyAccountField(account.id, environment.id, "password"),
    );
    passwordRow.append(passwordCode, visibilityButton, copyPasswordButton);
    environmentRow.append(environmentHead, usernameRow, passwordRow);
    environments.append(environmentRow);
  }

  const foot = createElement("div", "account-foot");
  const note = createElement("span", "site-text");
  note.append(icon("shield"), document.createTextNode(account.notes || "本地加密保存"));
  note.title = account.notes || "本地加密保存";
  const updated = createElement(
    "span",
    "updated-text",
    `更新于 ${formatShortDate(account.updatedAt)}`,
  );
  foot.append(note, updated);

  card.append(top, environments, foot);
  return card;
}

function renderAccounts() {
  const accounts = filteredAccounts();
  const hasAny = state.accounts.length > 0;
  const searching = state.query.trim().length > 0;

  elements.accountCount.textContent = String(state.accounts.length);
  elements.clearSearch.classList.toggle("hidden", !searching);
  elements.listTitle.textContent = searching ? "搜索结果" : "我的账号";
  elements.listSubtitle.textContent = searching
    ? `找到 ${accounts.length} 个匹配账号`
    : hasAny
      ? `共 ${state.accounts.length} 个账号，全部经过本地加密`
      : "所有账号信息都经过本地加密";

  elements.accountsGrid.replaceChildren(...accounts.map(buildAccountCard));
  elements.accountsGrid.classList.toggle("hidden", accounts.length === 0);
  elements.emptyState.classList.toggle("hidden", accounts.length !== 0);

  if (accounts.length === 0) {
    if (hasAny && searching) {
      elements.emptyTitle.textContent = "没有找到匹配的账号";
      elements.emptyCopy.textContent = "换一个关键词试试，或者清空搜索查看全部账号。";
      elements.emptyAddBtn.classList.add("hidden");
    } else {
      elements.emptyTitle.textContent = "还没有保存任何账号";
      elements.emptyCopy.textContent = "把常用网站的账号和密码记下来，下一次登录时不用再费力回忆。";
      elements.emptyAddBtn.classList.remove("hidden");
    }
  }
}

async function openWebsite(website) {
  try {
    await window.acount.websites.open(website.id);
  } catch (error) {
    showToast(error.message || "无法打开网站链接。");
  }
}

function buildWebsiteCard(website) {
  const card = createElement("article", "website-card");
  card.dataset.id = website.id;

  const top = createElement("div", "website-top");
  const siteIcon = createElement("div", "website-icon");
  siteIcon.append(icon("globe"));

  const identity = createElement("div", "website-identity");
  const title = createElement("h3", "website-title", website.title);
  const linkButton = createElement("button", "website-link");
  linkButton.type = "button";
  linkButton.title = "在默认浏览器中打开";
  linkButton.setAttribute("aria-label", `打开 ${website.title}`);
  linkButton.append(createElement("span", "", website.url), icon("external"));
  linkButton.addEventListener("click", () => {
    void openWebsite(website);
  });
  identity.append(title, linkButton);

  const actions = createElement("div", "card-actions");
  const editButton = createElement("button", "icon-btn");
  editButton.type = "button";
  editButton.title = "编辑网站";
  editButton.setAttribute("aria-label", `编辑 ${website.title}`);
  editButton.append(icon("edit"));
  editButton.addEventListener("click", () => openWebsiteDialog(website));

  const deleteButton = createElement("button", "icon-btn danger-icon");
  deleteButton.type = "button";
  deleteButton.title = "删除网站";
  deleteButton.setAttribute("aria-label", `删除 ${website.title}`);
  deleteButton.append(icon("trash"));
  deleteButton.addEventListener("click", () => {
    void deleteWebsiteFromCard(website);
  });
  actions.append(editButton, deleteButton);
  top.append(siteIcon, identity, actions);

  const purpose = createElement("p", "website-purpose", website.purpose || "未填写用途");
  card.append(top, purpose);
  return card;
}

function renderWebsites() {
  elements.websiteCount.textContent = String(state.websites.length);
  elements.websitesGrid.replaceChildren(...state.websites.map(buildWebsiteCard));
  elements.websitesGrid.classList.toggle("hidden", state.websites.length === 0);
  elements.websitesEmpty.classList.toggle("hidden", state.websites.length !== 0);
}

function openWebsiteDialog(website = null) {
  resetWebsiteForm();
  if (website) {
    state.editingWebsiteId = website.id;
    elements.websiteKicker.textContent = "网站详情";
    elements.websiteDialogTitle.textContent = "编辑网站";
    elements.websiteTitle.value = website.title;
    elements.websiteUrl.value = website.url;
    elements.websitePurpose.value = website.purpose;
  } else {
    elements.websiteKicker.textContent = "网站入口";
    elements.websiteDialogTitle.textContent = "添加网站";
  }
  elements.websiteDialog.showModal();
  requestAnimationFrame(() => elements.websiteTitle.focus());
}

async function deleteWebsiteFromCard(website) {
  const confirmed = await askConfirm({
    title: "删除网站？",
    message: `“${website.title}”将从网站列表中删除，无法恢复。`,
    actionLabel: "确认删除",
  });
  if (!confirmed) {
    return;
  }
  try {
    const websites = await window.acount.websites.remove(website.id);
    state.websites = websites;
    renderWebsites();
    showToast("网站已删除");
  } catch (error) {
    showToast(error.message || "删除失败，请重试。");
  }
}

function openAccountDialog(account = null) {
  resetAccountForm();
  if (account) {
    state.editingId = account.id;
    elements.accountKicker.textContent = "账号详情";
    elements.accountDialogTitle.textContent = "编辑账号";
    elements.accountName.value = account.name;
    elements.accountNotes.value = account.notes;
    state.environmentDrafts = account.environments.map((environment) =>
      createEnvironmentDraft(environment),
    );
    elements.deleteAccountBtn.classList.remove("hidden");
  } else {
    elements.accountKicker.textContent = "新条目";
    elements.accountDialogTitle.textContent = "添加账号";
    state.environmentDrafts = [createEnvironmentDraft({ label: "默认环境" })];
    elements.deleteAccountBtn.classList.add("hidden");
  }
  renderEnvironmentEditors();
  elements.accountDialog.showModal();
  requestAnimationFrame(() => elements.accountName.focus());
}

async function openAccountForEdit(id) {
  try {
    const account = await window.acount.accounts.get(id);
    openAccountDialog(account);
  } catch (error) {
    showToast(error.message || "无法读取这个账号。");
  }
}

function askConfirm({ title, message, actionLabel = "确认删除" }) {
  return new Promise((resolve) => {
    state.confirmResolver = resolve;
    elements.confirmTitle.textContent = title;
    elements.confirmMessage.textContent = message;
    elements.confirmActionBtn.textContent = actionLabel;
    elements.confirmDialog.showModal();
    requestAnimationFrame(() => elements.confirmActionBtn.focus());
  });
}

function resolveConfirm(accepted) {
  const resolver = state.confirmResolver;
  state.confirmResolver = null;
  if (elements.confirmDialog.open) {
    elements.confirmDialog.close();
  }
  if (resolver) {
    resolver(accepted);
  }
}

async function chooseAndImportBackup() {
  try {
    const selected = await window.acount.vault.chooseBackup();
    if (selected.cancelled) {
      return;
    }
    elements.importForm.reset();
    clearError(elements.importError);
    elements.importFileName.textContent = selected.name;
    elements.importDialog.showModal();
    requestAnimationFrame(() => elements.importPassword.focus());
  } catch (error) {
    showToast(error.message || "无法选择备份文件。");
  }
}

async function lockVault() {
  try {
    await window.acount.vault.lock();
  } catch {
    // If IPC fails, still clear the sensitive view immediately.
  }
  if (state.screen !== "lock") {
    showLock();
  }
}

function markActivity() {
  if (state.screen !== "vault") {
    return;
  }
  const now = Date.now();
  if (now - state.lastActivitySent > 25000) {
    state.lastActivitySent = now;
    window.acount.vault.activity().catch(() => {});
  }
}

function bindEvents() {
  elements.setupPassword.addEventListener("input", () =>
    updateStrength(elements.setupPassword, elements.setupStrength),
  );
  elements.newMasterPassword.addEventListener("input", () =>
    updateStrength(elements.newMasterPassword, elements.passwordStrength),
  );

  $$("[data-theme-toggle]").forEach((button) => {
    button.addEventListener("click", toggleTheme);
  });

  elements.setupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearError(elements.setupError);
    const password = elements.setupPassword.value.normalize("NFC");
    const confirmation = elements.setupConfirm.value.normalize("NFC");
    if (Array.from(password).length < 8) {
      showError(elements.setupError, "主密码至少需要 8 个字符。");
      elements.setupPassword.focus();
      return;
    }
    if (password !== confirmation) {
      showError(elements.setupError, "两次输入的主密码不一致。");
      elements.setupConfirm.focus();
      return;
    }
    setBusy(elements.setupSubmit, true, "正在创建…");
    try {
      const result = await window.acount.vault.create(password);
      elements.setupForm.reset();
      updateStrength(elements.setupPassword, elements.setupStrength);
      setTouchIdState(result.touchId);
      setSecurityState(result.security);
      showVault(result.accounts);
      showToast("本地保险库已创建");
      void maybeAutoEnableTouchId();
    } catch (error) {
      showError(elements.setupError, error.message || "创建失败，请重试。");
    } finally {
      setBusy(elements.setupSubmit, false);
    }
  });

  elements.unlockForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearError(elements.unlockError);
    if (!elements.unlockPassword.value) {
      showError(elements.unlockError, "请输入主密码。");
      elements.unlockPassword.focus();
      return;
    }
    setBusy(elements.unlockSubmit, true, "正在解锁…");
    try {
      const result = await window.acount.vault.unlock(elements.unlockPassword.value);
      elements.unlockForm.reset();
      setTouchIdState(result.touchId);
      setSecurityState(result.security);
      showVault(result.accounts);
      void maybeAutoEnableTouchId();
    } catch (error) {
      showError(elements.unlockError, error.message || "解锁失败，请重试。");
      elements.unlockPassword.select();
    } finally {
      setBusy(elements.unlockSubmit, false);
    }
  });

  elements.touchIdUnlockBtn.addEventListener("click", () => {
    void unlockWithTouchId(false);
  });

  elements.autoUnlockBtn.addEventListener("click", () => {
    void tryAutoUnlock(false);
  });

  elements.toggleRequirePasswordBtn.addEventListener("click", async () => {
    const nextRequirePassword = !state.security.requirePassword;
    if (!nextRequirePassword) {
      if (!state.security.autoUnlockAvailable) {
        showToast("当前系统安全存储不可用，无法开启免密启动。");
        return;
      }
      const confirmed = await askConfirm({
        title: "关闭每次验证？",
        message:
          "关闭后，启动应用会使用系统钥匙串免密自动解锁，并停用闲置自动锁定。手动锁定或系统锁屏后，可点击“免密解锁”，无需输入主密码。",
        actionLabel: "关闭验证",
      });
      if (!confirmed) {
        return;
      }
    }
    setBusy(elements.toggleRequirePasswordBtn, true, "正在更新…");
    try {
      const nextState = await window.acount.security.setRequirePassword(nextRequirePassword);
      setSecurityState(nextState);
      showToast(nextRequirePassword ? "已恢复每次打开验证" : "已开启启动免密解锁");
    } catch (error) {
      showToast(error.message || "设置失败，请重试。");
    } finally {
      setBusy(elements.toggleRequirePasswordBtn, false);
      updateSecurityUi();
    }
  });

  elements.toggleTouchIdBtn.addEventListener("click", async () => {
    const enabling = !state.touchId.enabled;
    setBusy(elements.toggleTouchIdBtn, true, enabling ? "等待 Touch ID…" : "正在关闭…");
    try {
      const nextState = enabling
        ? await window.acount.touchId.enable()
        : await window.acount.touchId.disable();
      setTouchIdState(nextState);
      showToast(enabling ? "已启用 Touch ID 解锁" : "已关闭 Touch ID 解锁");
    } catch (error) {
      showToast(error.message || "Touch ID 设置失败。");
    } finally {
      setBusy(elements.toggleTouchIdBtn, false);
      updateTouchIdUi();
    }
  });

  elements.restoreFromLock.addEventListener("click", chooseAndImportBackup);
  elements.importBackupBtn.addEventListener("click", chooseAndImportBackup);

  elements.resetFromLock.addEventListener("click", () => {
    elements.resetForm.reset();
    clearError(elements.resetError);
    elements.resetDialog.showModal();
    requestAnimationFrame(() => elements.resetConfirmation.focus());
  });

  elements.resetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearError(elements.resetError);
    if (elements.resetConfirmation.value.trim() !== "重置") {
      showError(elements.resetError, "请输入“重置”确认删除。");
      elements.resetConfirmation.focus();
      return;
    }
    setBusy(elements.confirmResetBtn, true, "正在清除…");
    try {
      await window.acount.vault.reset("重置");
      state.touchIdAutoAttempted = false;
      setTouchIdState({
        supported: state.touchId.supported,
        enabled: false,
        autoEnable: true,
      });
      setSecurityState({
        requirePassword: true,
        autoUnlockAvailable: state.security.autoUnlockAvailable,
        autoUnlockReady: false,
      });
      closeDialog(elements.resetDialog);
      showSetup();
      showToast("本地保险库已清除");
    } catch (error) {
      showError(elements.resetError, error.message || "清除失败，请重试。");
    } finally {
      setBusy(elements.confirmResetBtn, false);
    }
  });

  elements.addAccountBtn.addEventListener("click", () => openAccountDialog());
  elements.emptyAddBtn.addEventListener("click", () => openAccountDialog());
  elements.addWebsiteBtn.addEventListener("click", () => openWebsiteDialog());
  elements.emptyAddWebsiteBtn.addEventListener("click", () => openWebsiteDialog());
  elements.lockBtn.addEventListener("click", lockVault);

  elements.navAccounts.addEventListener("click", () => {
    if (state.activeView === "accounts") {
      return;
    }
    setActiveView("accounts");
    renderAccounts();
  });

  elements.navWebsites.addEventListener("click", () => {
    if (state.activeView === "websites") {
      return;
    }
    setActiveView("websites");
  });

  elements.searchInput.addEventListener("input", () => {
    state.query = elements.searchInput.value;
    renderAccounts();
  });

  elements.clearSearch.addEventListener("click", () => {
    elements.searchInput.value = "";
    state.query = "";
    renderAccounts();
    elements.searchInput.focus();
  });

  elements.addEnvironmentBtn.addEventListener("click", () => {
    if (state.environmentDrafts.length >= 20) {
      return;
    }
    state.environmentDrafts.push(createEnvironmentDraft());
    renderEnvironmentEditors();
    const editors = $$(".environment-editor", elements.environmentList);
    const lastEditor = editors[editors.length - 1];
    const labelInput = lastEditor ? $(".environment-label-input", lastEditor) : null;
    if (labelInput) {
      labelInput.focus();
    }
  });

  elements.accountForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearError(elements.accountError);
    const environments = state.environmentDrafts.map((draft) => ({
      ...(draft.id ? { id: draft.id } : {}),
      label: draft.label,
      username: draft.username,
      password: draft.password,
      website: draft.website,
    }));
    const input = {
      name: elements.accountName.value,
      environments,
      notes: elements.accountNotes.value,
    };
    if (!input.name.trim()) {
      showError(elements.accountError, "请填写账号名称。");
      elements.accountName.focus();
      return;
    }
    if (environments.length === 0) {
      showError(elements.accountError, "请至少添加一个环境。");
      return;
    }
    const blankIndex = environments.findIndex((environment) => !environment.label.trim());
    if (blankIndex !== -1) {
      showError(elements.accountError, "请填写每个环境的名称。");
      const inputElement = $$(".environment-label-input", elements.environmentList)[blankIndex];
      if (inputElement) {
        inputElement.focus();
      }
      return;
    }
    const labels = environments.map((environment) => environment.label.trim().toLocaleLowerCase());
    if (new Set(labels).size !== labels.length) {
      showError(elements.accountError, "同一账号下的环境名称不能重复。");
      return;
    }
    setBusy(elements.saveAccountBtn, true, "正在保存…");
    const wasEditing = Boolean(state.editingId);
    try {
      const accounts = state.editingId
        ? await window.acount.accounts.update(state.editingId, input)
        : await window.acount.accounts.create(input);
      closeDialog(elements.accountDialog);
      state.accounts = accounts;
      clearHiddenPasswords();
      renderAccounts();
      showToast(wasEditing ? "账号已更新" : "账号已保存");
    } catch (error) {
      showError(elements.accountError, error.message || "保存失败，请重试。");
    } finally {
      setBusy(elements.saveAccountBtn, false);
    }
  });

  elements.websiteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearError(elements.websiteError);
    const input = {
      title: elements.websiteTitle.value,
      url: elements.websiteUrl.value,
      purpose: elements.websitePurpose.value,
    };
    if (!input.title.trim()) {
      showError(elements.websiteError, "请填写网站标题。");
      elements.websiteTitle.focus();
      return;
    }
    if (!input.url.trim()) {
      showError(elements.websiteError, "请填写网站链接。");
      elements.websiteUrl.focus();
      return;
    }
    setBusy(elements.saveWebsiteBtn, true, "正在保存…");
    const wasEditing = Boolean(state.editingWebsiteId);
    try {
      const websites = state.editingWebsiteId
        ? await window.acount.websites.update(state.editingWebsiteId, input)
        : await window.acount.websites.create(input);
      closeDialog(elements.websiteDialog);
      state.websites = websites;
      renderWebsites();
      showToast(wasEditing ? "网站已更新" : "网站已保存");
    } catch (error) {
      showError(elements.websiteError, error.message || "保存失败，请重试。");
    } finally {
      setBusy(elements.saveWebsiteBtn, false);
    }
  });

  elements.deleteAccountBtn.addEventListener("click", async () => {
    if (!state.editingId) {
      return;
    }
    const idToDelete = state.editingId;
    const accountName = elements.accountName.value.trim() || "这个账号";
    const confirmed = await askConfirm({
      title: "删除账号？",
      message: `“${accountName}”将从本地保险库中永久删除，无法恢复。`,
      actionLabel: "确认删除",
    });
    if (!confirmed) {
      return;
    }
    setBusy(elements.deleteAccountBtn, true, "正在删除…");
    try {
      const accounts = await window.acount.accounts.remove(idToDelete);
      closeDialog(elements.accountDialog);
      state.accounts = accounts;
      clearHiddenPasswords();
      renderAccounts();
      showToast("账号已删除");
    } catch (error) {
      showError(elements.accountError, error.message || "删除失败，请重试。");
    } finally {
      setBusy(elements.deleteAccountBtn, false);
    }
  });

  elements.changePasswordBtn.addEventListener("click", () => {
    elements.passwordForm.reset();
    clearError(elements.passwordError);
    updateStrength(elements.newMasterPassword, elements.passwordStrength);
    elements.passwordDialog.showModal();
    requestAnimationFrame(() => elements.currentMasterPassword.focus());
  });

  elements.passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearError(elements.passwordError);
    const current = elements.currentMasterPassword.value;
    const next = elements.newMasterPassword.value.normalize("NFC");
    const confirmation = elements.confirmMasterPassword.value.normalize("NFC");
    if (!current) {
      showError(elements.passwordError, "请输入当前主密码。");
      elements.currentMasterPassword.focus();
      return;
    }
    if (Array.from(next).length < 8) {
      showError(elements.passwordError, "新主密码至少需要 8 个字符。");
      elements.newMasterPassword.focus();
      return;
    }
    if (next !== confirmation) {
      showError(elements.passwordError, "两次输入的新主密码不一致。");
      elements.confirmMasterPassword.focus();
      return;
    }
    setBusy(elements.savePasswordBtn, true, "正在更新…");
    try {
      const touchIdWasEnabled = state.touchId.enabled;
      const result = await window.acount.vault.changePassword(current, next);
      setTouchIdState(result.touchId);
      if (result.security) {
        setSecurityState(result.security);
      }
      closeDialog(elements.passwordDialog);
      showToast(
        touchIdWasEnabled && !state.touchId.enabled
          ? "主密码已更新，请重新启用 Touch ID 解锁"
          : "主密码已更新",
      );
      if (touchIdWasEnabled && !state.touchId.enabled) {
        state.touchIdAutoAttempted = false;
        void maybeAutoEnableTouchId();
      }
    } catch (error) {
      showError(elements.passwordError, error.message || "更新失败，请重试。");
    } finally {
      setBusy(elements.savePasswordBtn, false);
    }
  });

  elements.exportBackupBtn.addEventListener("click", async () => {
    setBusy(elements.exportBackupBtn, true, "正在导出…");
    try {
      const result = await window.acount.vault.exportBackup();
      if (!result.cancelled) {
        showToast("加密备份已导出");
      }
    } catch (error) {
      showToast(error.message || "导出失败，请重试。");
    } finally {
      setBusy(elements.exportBackupBtn, false);
    }
  });

  elements.importForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearError(elements.importError);
    if (!elements.importPassword.value) {
      showError(elements.importError, "请输入备份的主密码。");
      elements.importPassword.focus();
      return;
    }
    setBusy(elements.confirmImportBtn, true, "正在恢复…");
    try {
      const result = await window.acount.vault.importBackup(elements.importPassword.value);
      setTouchIdState(result.touchId);
      setSecurityState(result.security);
      closeDialog(elements.importDialog);
      showVault(result.accounts);
      showToast("加密备份已恢复");
      void maybeAutoEnableTouchId();
    } catch (error) {
      showError(elements.importError, error.message || "恢复失败，请检查主密码或备份文件。");
      elements.importPassword.select();
    } finally {
      setBusy(elements.confirmImportBtn, false);
    }
  });

  elements.confirmForm.addEventListener("submit", (event) => {
    event.preventDefault();
    resolveConfirm(true);
  });
  $$("[data-confirm-cancel]", elements.confirmDialog).forEach((button) =>
    button.addEventListener("click", () => resolveConfirm(false)),
  );
  elements.confirmDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    resolveConfirm(false);
  });
  elements.confirmDialog.addEventListener("close", () => {
    if (state.confirmResolver) {
      const resolver = state.confirmResolver;
      state.confirmResolver = null;
      resolver(false);
    }
  });

  $$("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => closeDialog(button.closest("dialog")));
  });

  elements.accountDialog.addEventListener("close", resetAccountForm);
  elements.websiteDialog.addEventListener("close", resetWebsiteForm);
  elements.passwordDialog.addEventListener("close", () => {
    elements.passwordForm.reset();
    clearError(elements.passwordError);
    updateStrength(elements.newMasterPassword, elements.passwordStrength);
  });
  elements.importDialog.addEventListener("close", () => {
    elements.importForm.reset();
    clearError(elements.importError);
  });
  elements.resetDialog.addEventListener("close", () => {
    elements.resetForm.reset();
    clearError(elements.resetError);
  });

  document.addEventListener("keydown", (event) => {
    const modifier = event.metaKey || event.ctrlKey;
    if (!modifier || state.screen !== "vault") {
      return;
    }
    const key = event.key.toLocaleLowerCase();
    if (key === "l") {
      event.preventDefault();
      lockVault();
    } else if (key === "k" && state.activeView === "accounts") {
      event.preventDefault();
      elements.searchInput.focus();
    }
  });

  window.addEventListener("pointerdown", markActivity, { passive: true });
  window.addEventListener("keydown", markActivity, { passive: true });
}

async function initialize() {
  let savedTheme = null;
  try {
    savedTheme = await window.acount.preferences.getTheme();
  } catch {
    savedTheme = null;
  }
  applyTheme(savedTheme || initialTheme());
  const shortcut = $("#lock-btn kbd");
  if (shortcut) {
    shortcut.textContent = window.acount.platform === "darwin" ? "⌘ L" : "Ctrl+L";
  }
  bindEvents();

  window.acount.vault.onLocked(({ reason }) => {
    if (reason === "reset") {
      return;
    }
    if (state.screen !== "lock") {
      showLock();
    }
    if (reason === "idle") {
      showToast("长时间未操作，保险库已自动锁定");
    }
  });

  try {
    const status = await window.acount.vault.status();
    setTouchIdState(status.touchId);
    setSecurityState(status.security);
    if (status.exists) {
      if (status.security?.requirePassword === false && status.security?.autoUnlockReady) {
        const unlocked = await tryAutoUnlock(true);
        if (unlocked) {
          return;
        }
        showLock();
        showError(elements.unlockError, "免密解锁凭据已失效，请输入主密码。");
        return;
      }
      showLock();
      if (status.touchId?.enabled) {
        setTimeout(() => {
          void maybeAutoUnlockWithTouchId();
        }, 300);
      }
    } else {
      showSetup();
    }
  } catch {
    showSetup();
    showToast("无法读取本地状态，请重新创建保险库");
  }
}

initialize();
