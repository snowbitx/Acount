"use strict";

const SVG_NS = "http://www.w3.org/2000/svg";
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const state = {
  screen: "loading",
  activeView: "accounts",
  theme: "light",
  touchId: { supported: false, enabled: false, autoEnable: true },
  security: {
    requirePassword: true,
    idleAutoLock: false,
    lockOnSystemLock: false,
    autoUnlockAvailable: false,
    autoUnlockReady: false,
  },
  touchIdAutoAttempted: false,
  touchIdAutoUnlockAttempted: false,
  accounts: [],
  websites: [],
  groups: [],
  selectedGroup: null,
  todos: [],
  todoFilter: "active",
  memos: [],
  memoQuery: "",
  configs: [],
  configQuery: "",
  query: "",
  editingId: null,
  editingWebsiteId: null,
  editingTodoId: null,
  editingMemoId: null,
  editingConfigId: null,
  detailAccountId: null,
  editingGroupOriginal: null,
  environmentDrafts: [],
  hiddenPasswords: new Set(),
  expandedAccounts: new Set(),
  detailHiddenPasswords: new Set(),
  busy: false,
  lastActivitySent: 0,
  toastTimer: null,
  confirmResolver: null,
};

let accountsSortable = null;
let todosSortable = null;
let accountOrderSavePending = false;
let accountOrderRevision = 0;
let todoOrderRevision = 0;
let lastAccountDragEndedAt = 0;
let lastTodoDragEndedAt = 0;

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
  todosView: $("#todos-view"),
  memosView: $("#memos-view"),
  configsView: $("#configs-view"),
  sidebarGroups: $("#sidebar-groups"),
  navAccounts: $("#nav-accounts"),
  navWebsites: $("#nav-websites"),
  navTodos: $("#nav-todos"),
  navMemos: $("#nav-memos"),
  memoCount: $("#memo-count"),
  navConfigs: $("#nav-configs"),
  configCount: $("#config-count"),
  todoCount: $("#todo-count"),
  groupNavList: $("#group-nav-list"),
  navUngrouped: $("#nav-ungrouped"),
  ungroupedCount: $("#ungrouped-count"),
  addGroupBtn: $("#add-group-btn"),
  clearGroupFilterBtn: $("#clear-group-filter-btn"),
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
  addTodoBtn: $("#add-todo-btn"),
  clearCompletedBtn: $("#clear-completed-btn"),
  todoQuickForm: $("#todo-quick-form"),
  todoQuickTitle: $("#todo-quick-title"),
  todoQuickPriority: $("#todo-quick-priority"),
  todoQuickDue: $("#todo-quick-due"),
  todoList: $("#todo-list"),
  todosEmpty: $("#todos-empty"),
  todoEmptyTitle: $("#todo-empty-title"),
  todoEmptyCopy: $("#todo-empty-copy"),
  todosTitle: $("#todos-title"),
  todosSubtitle: $("#todos-subtitle"),
  todoSummary: $("#todo-summary"),
  todoDialog: $("#todo-dialog"),
  todoForm: $("#todo-form"),
  todoKicker: $("#todo-kicker"),
  todoDialogTitle: $("#todo-dialog-title"),
  todoTitleInput: $("#todo-title-input"),
  todoPriorityInput: $("#todo-priority-input"),
  todoDueInput: $("#todo-due-input"),
  todoNotesInput: $("#todo-notes-input"),
  todoError: $("#todo-error"),
  saveTodoBtn: $("#save-todo-btn"),
  todoDeleteBtn: $("#todo-delete-btn"),
  addMemoBtn: $("#add-memo-btn"),
  memoQuickForm: $("#memo-quick-form"),
  memoQuickInput: $("#memo-quick-input"),
  memoSearchInput: $("#memo-search-input"),
  memoGrid: $("#memo-grid"),
  memosEmpty: $("#memos-empty"),
  memoEmptyTitle: $("#memo-empty-title"),
  memoEmptyCopy: $("#memo-empty-copy"),
  memosSubtitle: $("#memos-subtitle"),
  memoDialog: $("#memo-dialog"),
  memoForm: $("#memo-form"),
  memoDialogTitle: $("#memo-dialog-title"),
  memoTitleInput: $("#memo-title-input"),
  memoContentInput: $("#memo-content-input"),
  memoPinnedInput: $("#memo-pinned-input"),
  memoError: $("#memo-error"),
  saveMemoBtn: $("#save-memo-btn"),
  memoDeleteBtn: $("#memo-delete-btn"),
  addConfigBtn: $("#add-config-btn"),
  configQuickForm: $("#config-quick-form"),
  configQuickKey: $("#config-quick-key"),
  configQuickValue: $("#config-quick-value"),
  configSearchInput: $("#config-search-input"),
  configList: $("#config-list"),
  configsEmpty: $("#configs-empty"),
  configEmptyTitle: $("#config-empty-title"),
  configEmptyCopy: $("#config-empty-copy"),
  configsSubtitle: $("#configs-subtitle"),
  configDialog: $("#config-dialog"),
  configForm: $("#config-form"),
  configDialogTitle: $("#config-dialog-title"),
  configKeyInput: $("#config-key-input"),
  configValueInput: $("#config-value-input"),
  configNoteInput: $("#config-note-input"),
  configPinnedInput: $("#config-pinned-input"),
  configError: $("#config-error"),
  saveConfigBtn: $("#save-config-btn"),
  configDeleteBtn: $("#config-delete-btn"),
  addAccountBtn: $("#add-account-btn"),
  lockBtn: $("#lock-btn"),
  changePasswordBtn: $("#change-password-btn"),
  exportBackupBtn: $("#export-backup-btn"),
  importBackupBtn: $("#import-backup-btn"),
  toggleTouchIdBtn: $("#toggle-touch-id-btn"),
  settingsTouchIdRow: $("#settings-touch-id-row"),
  settingsDialog: $("#settings-dialog"),
  openSettingsBtn: $("#open-settings-btn"),
  toggleRequirePasswordBtn: $("#toggle-require-password-btn"),
  toggleIdleLockBtn: $("#toggle-idle-lock-btn"),
  toggleSystemLockBtn: $("#toggle-system-lock-btn"),
  accountDialog: $("#account-dialog"),
  accountForm: $("#account-form"),
  accountKicker: $("#account-kicker"),
  accountDialogTitle: $("#account-dialog-title"),
  accountName: $("#account-name"),
  accountGroup: $("#account-group"),
  groupSelectMenu: $("#group-select-menu"),
  groupSelectToggle: $("#group-select-toggle"),
  groupSelectWrap: $("#group-select-wrap"),
  accountNotes: $("#account-notes"),
  accountError: $("#account-error"),
  saveAccountBtn: $("#save-account-btn"),
  deleteAccountBtn: $("#delete-account-btn"),
  addEnvironmentBtn: $("#add-environment-btn"),
  environmentList: $("#environment-list"),
  detailDialog: $("#detail-dialog"),
  detailKicker: $("#detail-kicker"),
  detailTitle: $("#detail-title"),
  detailBody: $("#detail-body"),
  detailEditBtn: $("#detail-edit-btn"),
  detailDeleteBtn: $("#detail-delete-btn"),
  groupDialog: $("#group-dialog"),
  groupForm: $("#group-form"),
  groupDialogTitle: $("#group-dialog-title"),
  groupNameInput: $("#group-name-input"),
  groupError: $("#group-error"),
  saveGroupBtn: $("#save-group-btn"),
  groupDeleteBtn: $("#group-delete-btn"),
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
  if (elements.settingsTouchIdRow) {
    elements.settingsTouchIdRow.classList.toggle("hidden", !supported);
  }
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
  if (elements.toggleIdleLockBtn) {
    elements.toggleIdleLockBtn.setAttribute("aria-checked", String(Boolean(state.security.idleAutoLock)));
  }
  if (elements.toggleSystemLockBtn) {
    elements.toggleSystemLockBtn.setAttribute("aria-checked", String(Boolean(state.security.lockOnSystemLock)));
  }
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
    idleAutoLock: Boolean(security && security.idleAutoLock),
    lockOnSystemLock: Boolean(security && security.lockOnSystemLock),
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
  state.detailHiddenPasswords.clear();
}

function clearExpandedAccounts() {
  state.expandedAccounts.clear();
}

function resetAccountForm() {
  elements.accountForm.reset();
  clearError(elements.accountError);
  closeGroupMenu();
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

function resetTodoForm() {
  elements.todoForm.reset();
  clearError(elements.todoError);
  state.editingTodoId = null;
  elements.todoPriorityInput.value = "medium";
  elements.todoKicker.textContent = "工作清单";
  elements.todoDialogTitle.textContent = "新建待办";
  elements.todoDeleteBtn.classList.add("hidden");
}

function resetMemoForm() {
  elements.memoForm.reset();
  clearError(elements.memoError);
  state.editingMemoId = null;
  elements.memoDialogTitle.textContent = "新建备忘录";
  elements.memoPinnedInput.checked = false;
  elements.memoDeleteBtn.classList.add("hidden");
}

function resetConfigForm() {
  elements.configForm.reset();
  clearError(elements.configError);
  state.editingConfigId = null;
  elements.configDialogTitle.textContent = "新建配置项";
  elements.configPinnedInput.checked = false;
  elements.configDeleteBtn.classList.add("hidden");
}

function createEnvironmentDraft(environment = {}) {
  const clientId =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `env-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return {
    clientId,
    id: typeof environment.id === "string" && environment.id ? environment.id : null,
    label:
      typeof environment.label === "string" && environment.label !== "默认环境"
        ? environment.label
        : "",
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
    labelInput.placeholder = "环境名称（可选），如：生产环境";
    labelInput.value = draft.label;
    labelInput.setAttribute("aria-label", `凭据 ${index + 1} 环境名称`);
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
    const indexLabel = state.environmentDrafts.length > 1 ? `凭据 ${index + 1}` : "默认凭据";
    number.textContent = state.environmentDrafts.length > 1 ? String(index + 1) : "•";
    number.title = indexLabel;
    number.setAttribute("aria-label", indexLabel);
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
    usernameInput.setAttribute("aria-label", `凭据 ${index + 1} 用户名`);
    usernameInput.addEventListener("input", () => {
      draft.username = usernameInput.value;
    });
    usernameWrap.append(usernameInput);

    const passwordWrap = createElement("div", "input-wrap");
    passwordWrap.append(icon("key"));
    const passwordInput = document.createElement("input");
    passwordInput.type = "text";
    passwordInput.className = "password-plain-input";
    passwordInput.maxLength = 4096;
    passwordInput.placeholder = "密码";
    passwordInput.value = draft.password;
    passwordInput.autocomplete = "off";
    passwordInput.setAttribute("aria-label", `凭据 ${index + 1} 密码`);
    passwordInput.addEventListener("input", () => {
      draft.password = passwordInput.value;
    });
    passwordWrap.append(passwordInput);

    const websiteWrap = createElement("div", "input-wrap");
    websiteWrap.append(icon("globe"));
    const websiteInput = document.createElement("input");
    websiteInput.type = "text";
    websiteInput.maxLength = 600;
    websiteInput.placeholder = "网站（可选）";
    websiteInput.value = draft.website;
    websiteInput.autocomplete = "off";
    websiteInput.setAttribute("aria-label", `凭据 ${index + 1} 网站`);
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
  state.groups = [];
  state.selectedGroup = null;
  state.todos = [];
  state.todoFilter = "active";
  state.memos = [];
  state.memoQuery = "";
  state.configs = [];
  state.configQuery = "";
  state.detailAccountId = null;
  state.query = "";
  state.editingId = null;
  state.editingWebsiteId = null;
  state.editingTodoId = null;
  state.editingMemoId = null;
  state.editingConfigId = null;
  accountOrderRevision += 1;
  accountOrderSavePending = false;
  todoOrderRevision += 1;
  destroyAccountsSortable();
  destroyTodosSortable();
  elements.accountsGrid.replaceChildren();
  elements.websitesGrid.replaceChildren();
  elements.todoList.replaceChildren();
  elements.memoGrid.replaceChildren();
  elements.configList.replaceChildren();
  elements.websitesGrid.classList.add("hidden");
  elements.websitesEmpty.classList.add("hidden");
  elements.todosEmpty.classList.add("hidden");
  elements.memosEmpty.classList.add("hidden");
  elements.configsEmpty.classList.add("hidden");
  elements.websiteCount.textContent = "0";
  elements.todoCount.textContent = "0";
  elements.memoCount.textContent = "0";
  elements.configCount.textContent = "0";
  elements.memoQuickInput.value = "";
  elements.memoSearchInput.value = "";
  elements.configQuickForm.reset();
  elements.configSearchInput.value = "";
  elements.todoQuickForm.reset();
  elements.todoQuickPriority.value = "medium";
  elements.ungroupedCount.textContent = "0";
  elements.groupNavList.replaceChildren();
  elements.groupSelectMenu.replaceChildren();
  closeGroupMenu();
  elements.searchInput.value = "";
  elements.clearSearch.classList.add("hidden");
  elements.unlockPassword.value = "";
  elements.setupForm.reset();
  elements.unlockForm.reset();
  resetAccountForm();
  resetWebsiteForm();
  resetTodoForm();
  resetMemoForm();
  resetConfigForm();
  resetGroupForm();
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
  const target =
    view === "websites" || view === "todos" || view === "memos" || view === "configs"
      ? view
      : "accounts";
  state.activeView = target;
  elements.accountsView.classList.toggle("hidden", target !== "accounts");
  elements.websitesView.classList.toggle("hidden", target !== "websites");
  elements.todosView.classList.toggle("hidden", target !== "todos");
  elements.memosView.classList.toggle("hidden", target !== "memos");
  elements.configsView.classList.toggle("hidden", target !== "configs");
  elements.sidebarGroups.classList.toggle("hidden", target !== "accounts");
  elements.navAccounts.classList.toggle(
    "active",
    target === "accounts" && state.selectedGroup === null,
  );
  elements.navWebsites.classList.toggle("active", target === "websites");
  elements.navTodos.classList.toggle("active", target === "todos");
  elements.navMemos.classList.toggle("active", target === "memos");
  elements.navConfigs.classList.toggle("active", target === "configs");
  if (elements.mainPanel) {
    elements.mainPanel.scrollTop = 0;
  }
  if (target === "websites") {
    renderWebsites();
    void loadWebsites();
  } else if (target === "todos") {
    renderTodos();
    void loadTodos();
  } else if (target === "memos") {
    renderMemos();
    void loadMemos();
  } else if (target === "configs") {
    renderConfigs();
    void loadConfigs();
  } else {
    renderGroupNav();
  }
}

async function loadMemos({ render = true } = {}) {
  if (!window.acount.memos) {
    return;
  }
  try {
    state.memos = await window.acount.memos.list();
    elements.memoCount.textContent = String(state.memos.length);
    if (render) {
      renderMemos();
    }
  } catch (error) {
    showToast(error.message || "读取备忘录失败。");
  }
}

async function loadConfigs({ render = true } = {}) {
  if (!window.acount.configs) {
    return;
  }
  try {
    state.configs = await window.acount.configs.list();
    elements.configCount.textContent = String(state.configs.length);
    if (render) {
      renderConfigs();
    }
  } catch (error) {
    showToast(error.message || "读取配置项失败。");
  }
}

async function loadTodos({ render = true } = {}) {
  if (!window.acount.todos) {
    return;
  }
  try {
    const todos = await window.acount.todos.list();
    state.todos = Array.isArray(todos) ? todos : [];
    updateTodoBadge();
    if (render) {
      renderTodos();
    }
  } catch (error) {
    showToast(error.message || "读取待办事项失败。");
  }
}

async function loadGroups({ render = true } = {}) {
  try {
    const groups = window.acount.groups ? await window.acount.groups.list() : [];
    state.groups = Array.isArray(groups) ? groups : [];
  } catch {
    state.groups = [];
  }
  if (render) {
    renderGroupNav();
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
  state.groups = [];
  state.selectedGroup = null;
  state.todos = [];
  state.todoFilter = "active";
  state.memos = [];
  state.memoQuery = "";
  state.configs = [];
  state.configQuery = "";
  state.detailAccountId = null;
  state.query = "";
  elements.websitesGrid.replaceChildren();
  elements.websiteCount.textContent = "0";
  elements.todoCount.textContent = "0";
  elements.memoCount.textContent = "0";
  elements.memoGrid.replaceChildren();
  elements.configList.replaceChildren();
  elements.configsEmpty.classList.add("hidden");
  elements.configCount.textContent = "0";
  elements.configQuickForm.reset();
  elements.configSearchInput.value = "";
  elements.memoQuickInput.value = "";
  elements.memoSearchInput.value = "";
  elements.todoQuickForm.reset();
  elements.todoQuickPriority.value = "medium";
  elements.ungroupedCount.textContent = "0";
  elements.searchInput.value = "";
  elements.clearSearch.classList.add("hidden");
  setActiveView("accounts");
  showScreen("vault");
  renderAccounts();
  void loadGroups();
  void loadWebsites({ render: false });
  void loadTodos({ render: false });
  void loadMemos({ render: false });
  void loadConfigs({ render: false });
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

function groupFilterLabel(group) {
  if (group === "") {
    return "未分组";
  }
  return group;
}

function matchesSelectedGroup(account) {
  if (state.selectedGroup === null) {
    return true;
  }
  const group = (account.group || "").trim();
  if (state.selectedGroup === "") {
    return group === "";
  }
  return group.toLocaleLowerCase() === state.selectedGroup.toLocaleLowerCase();
}

function renderGroupNav() {
  elements.accountCount.textContent = String(state.accounts.length);
  const groupCounts = new Map();
  let ungrouped = 0;
  for (const account of state.accounts) {
    const group = (account.group || "").trim();
    if (!group) {
      ungrouped += 1;
    } else {
      const key = group.toLocaleLowerCase();
      const entry = groupCounts.get(key);
      if (entry) {
        entry.count += 1;
      } else {
        groupCounts.set(key, { name: group, count: 1 });
      }
    }
  }
  for (const group of state.groups) {
    const name = (group.name || group || "").trim();
    if (!name) {
      continue;
    }
    const key = name.toLocaleLowerCase();
    if (!groupCounts.has(key)) {
      groupCounts.set(key, { name, count: 0 });
    }
  }
  const items = Array.from(groupCounts.values()).sort((first, second) =>
    first.name.localeCompare(second.name, "zh-CN"),
  );

  elements.groupNavList.replaceChildren(
    ...items.map((item) => {
      const row = createElement("div", "group-nav-row");
      const button = createElement("button", "nav-item group-nav-item");
      button.type = "button";
      const isActive =
        state.selectedGroup !== null &&
        state.selectedGroup !== "" &&
        state.selectedGroup.toLocaleLowerCase() === item.name.toLocaleLowerCase();
      button.classList.toggle("active", isActive);
      button.setAttribute("aria-pressed", String(isActive));

      const left = createElement("span", "group-nav-label");
      left.append(icon("folder"), createElement("span", "group-nav-name", item.name));
      left.title = item.name;
      button.append(left, createElement("span", "count-pill", String(item.count)));
      button.addEventListener("click", () => {
        toggleGroupFilter(item.name);
      });
      button.addEventListener("dblclick", () => {
        openGroupDialog({ name: item.name });
      });

      const editButton = createElement("button", "group-edit-btn");
      editButton.type = "button";
      editButton.title = `编辑分组 ${item.name}`;
      editButton.setAttribute("aria-label", `编辑分组 ${item.name}`);
      editButton.append(icon("edit"));
      editButton.addEventListener("click", (event) => {
        event.stopPropagation();
        openGroupDialog({ name: item.name });
      });

      row.append(button, editButton);
      return row;
    }),
  );

  elements.navUngrouped.classList.toggle(
    "active",
    state.activeView === "accounts" && state.selectedGroup === "",
  );
  elements.navUngrouped.setAttribute(
    "aria-pressed",
    String(state.activeView === "accounts" && state.selectedGroup === ""),
  );
  elements.ungroupedCount.textContent = String(ungrouped);
  elements.navAccounts.classList.toggle(
    "active",
    state.activeView === "accounts" && state.selectedGroup === null,
  );

  elements.clearGroupFilterBtn.classList.toggle("hidden", state.selectedGroup === null);
}

function setGroupFilter(group) {
  state.selectedGroup = group === null ? null : group;
  if (state.activeView !== "accounts") {
    setActiveView("accounts");
  }
  renderGroupNav();
  renderAccounts();
}

function toggleGroupFilter(group) {
  if (state.selectedGroup !== null && state.selectedGroup.toLocaleLowerCase() === group.toLocaleLowerCase()) {
    setGroupFilter(null);
  } else {
    setGroupFilter(group);
  }
}

function filteredAccounts() {
  const query = state.query.trim().toLocaleLowerCase();
  return state.accounts.filter((account) => {
    if (!matchesSelectedGroup(account)) {
      return false;
    }
    if (!query) {
      return true;
    }
    return [
      account.name,
      account.group || "",
      account.notes,
      ...(account.environments || []).flatMap((environment) => [
        environment.label || "",
        environment.username || "",
        environment.website || "",
      ]),
    ]
      .join("\n")
      .toLocaleLowerCase()
      .includes(query);
  });
}

function isDefaultLabel(label) {
  return !label || label.trim() === "" || label.trim() === "默认环境";
}

async function copyAccountField(accountId, environmentId, field) {
  try {
    const result = await window.acount.accounts.copyField(accountId, environmentId, field);
    const labels = { password: "密码", username: "用户名", website: "网站", notes: "备注" };
    const label = labels[field] || "内容";
    showToast(`${label}已复制，${result.clearAfterSeconds} 秒后自动清除`);
  } catch (error) {
    showToast(error.message || "复制失败。");
  }
}

async function openAccountWebsite(accountId, environmentId) {
  try {
    await window.acount.accounts.openWebsite(accountId, environmentId);
  } catch (error) {
    showToast(error.message || "无法打开网站链接。");
  }
}

async function copyStandaloneWebsite(website) {
  try {
    if (window.acount.websites.copy) {
      const result = await window.acount.websites.copy(website.id);
      showToast(`网站已复制，${result.clearAfterSeconds} 秒后自动清除`);
      return;
    }
    await navigator.clipboard.writeText(website.url);
    showToast("网站已复制");
  } catch (error) {
    showToast(error.message || "复制网站失败。");
  }
}

async function deleteAccountById(id) {
  const account = state.accounts.find((item) => item.id === id);
  if (!account) {
    return;
  }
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
    clearHiddenPasswords();
    state.expandedAccounts.delete(account.id);
    closeDialog(elements.detailDialog);
    renderGroupNav();
    renderAccounts();
    showToast("账号已删除");
  } catch (error) {
    showToast(error.message || "删除失败，请重试。");
  }
}

function createCopyButton(label, onClick, className = "mini-copy") {
  const button = createElement("button", className);
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.append(icon("copy"));
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  return button;
}

function createIconActionButton(iconName, label, onClick, className = "icon-btn") {
  const button = createElement("button", className);
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.append(icon(iconName));
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  return button;
}

function buildPasswordBox(account, environment, { detail = false } = {}) {
  const hasPassword = Boolean(environment.password);
  const passwordRow = createElement("div", detail ? "detail-password-row" : "password-row");
  const passwordCode = createElement(
    "code",
    `${detail ? "detail-password-code" : "password-code"} visible`,
    environment.password || "未填写密码",
  );
  passwordCode.title = environment.password || "";
  passwordRow.append(passwordCode);

  if (hasPassword) {
    const copyButton = createElement(
      "button",
      detail ? "copy-password-btn" : "copy-icon-btn",
    );
    copyButton.type = "button";
    if (detail) {
      copyButton.append(icon("copy"), document.createTextNode("复制"));
    } else {
      copyButton.append(icon("copy"));
      copyButton.title = "复制密码";
    }
    copyButton.setAttribute("aria-label", `复制 ${account.name} 的密码`);
    copyButton.addEventListener("click", (event) => {
      event.stopPropagation();
      void copyAccountField(account.id, environment.id, "password");
    });
    passwordRow.append(copyButton);
  }
  return passwordRow;
}

function buildAccountCard(account) {
  const card = createElement("article", "account-card");
  card.dataset.id = account.id;
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", `查看 ${account.name} 的详情`);

  const top = createElement("div", "account-top");
  const avatar = createElement("div", "avatar", Array.from(account.name.trim())[0]?.toUpperCase() || "?");
  avatar.dataset.tone = String(toneFor(account.name));

  const identity = createElement("div", "account-identity");
  identity.append(createElement("h3", "account-name", account.name));
  const metaText = account.group
    ? `分组 · ${account.group}`
    : account.environments.length > 1
      ? `${account.environments.length} 组凭据`
      : "本地账号";
  const meta = createElement("span", "account-card-sub", metaText);
  meta.title = account.group ? `分组：${account.group}` : metaText;
  identity.append(meta);

  const actions = createElement("div", "card-actions");
  actions.append(
    createIconActionButton("edit", "编辑账号", () => openAccountForEdit(account.id)),
    createIconActionButton("trash", "删除账号", () => deleteAccountById(account.id), "icon-btn danger-icon"),
  );
  top.append(avatar, identity, actions);
  card.append(top);

  const nonEmptyEnvironments = (account.environments || []).filter((environment) =>
    Boolean(
      environment.username ||
        environment.password ||
        environment.website ||
        !isDefaultLabel(environment.label),
    ),
  );
  const primary = nonEmptyEnvironments[0] || account.environments?.[0];
  const environmentsBox = createElement("div", "account-environments");

  if (primary) {
    const environmentRow = createElement("div", "account-env-row");
    environmentRow.dataset.environmentId = primary.id;
    const showLabel = !isDefaultLabel(primary.label);
    const showUsername = Boolean(primary.username);
    const showWebsite = Boolean(primary.website);
    const showPassword = Boolean(primary.password);

    if (showLabel || showWebsite) {
      const environmentHead = createElement("div", "account-env-head");
      if (showLabel) {
        environmentHead.append(createElement("span", "env-pill", primary.label));
      }
      if (showWebsite) {
        const siteWrap = createElement("div", "env-site-wrap");
        siteWrap.title = primary.website;
        siteWrap.append(
          createElement("span", "env-site", primary.website),
          createCopyButton(`复制网站 ${primary.website}`, () =>
            copyAccountField(account.id, primary.id, "website"),
          ),
        );
        environmentHead.append(siteWrap);
      }
      environmentRow.append(environmentHead);
    }

    if (showUsername) {
      const usernameRow = createElement("div", "env-username-row");
      usernameRow.append(createElement("span", "env-username", primary.username));
      usernameRow.title = primary.username;
      usernameRow.append(
        createCopyButton(`复制用户名 ${primary.username}`, () =>
          copyAccountField(account.id, primary.id, "username"),
        ),
      );
      environmentRow.append(usernameRow);
    }

    if (showPassword) {
      environmentRow.append(buildPasswordBox(account, primary));
    }
    environmentsBox.append(environmentRow);
  } else {
    environmentsBox.append(createElement("div", "env-empty-hint", "暂未填写凭据，点击查看详情"));
  }
  card.append(environmentsBox);

  const extraCount = Math.max(0, (account.environments?.length || 0) - 1);
  const foot = createElement("div", "account-card-foot");
  const noteText = extraCount > 0 ? `另有 ${extraCount} 组凭据` : account.notes || "点击卡片查看全部";
  const footText = createElement("span", "account-foot-hint", noteText);
  footText.title = account.notes || noteText;
  foot.append(footText, createElement("span", "account-foot-date", formatShortDate(account.updatedAt)));
  card.append(foot);

  card.addEventListener("click", () => {
    if (Date.now() - lastAccountDragEndedAt < 200) {
      return;
    }
    void openAccountDetail(account.id);
  });
  card.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target === card) {
      event.preventDefault();
      void openAccountDetail(account.id);
    }
  });
  return card;
}

function buildDetailRow(labelText, value, onCopy, extraNodes = []) {
  const row = createElement("div", "detail-field-row");
  row.append(createElement("span", "detail-field-label", labelText));
  const valueWrap = createElement("div", "detail-field-value");
  valueWrap.append(createElement("span", "detail-field-text", value));
  valueWrap.append(...extraNodes);
  if (onCopy) {
    valueWrap.append(createCopyButton(`复制${labelText}`, onCopy));
  }
  row.append(valueWrap);
  return row;
}

async function openAccountDetail(id) {
  state.detailAccountId = id;
  state.detailHiddenPasswords.clear();
  renderAccountDetail();
  if (!elements.detailDialog.open) {
    elements.detailDialog.showModal();
  }
  try {
    const fresh = await window.acount.accounts.get(id);
    if (state.detailAccountId === id && elements.detailDialog.open) {
      const index = state.accounts.findIndex((item) => item.id === id);
      if (index !== -1) {
        state.accounts[index] = {
          ...state.accounts[index],
          ...fresh,
          environmentCount: fresh.environments.length,
        };
      }
      renderAccountDetail();
      renderAccounts();
    }
  } catch {
    // The list copy is already rendered in the dialog.
  }
}

function renderAccountDetail() {
  if (!state.detailAccountId || !elements.detailDialog.open) {
    return;
  }
  const account = state.accounts.find((item) => item.id === state.detailAccountId);
  if (!account) {
    closeDialog(elements.detailDialog);
    return;
  }
  elements.detailKicker.textContent = account.group ? `分组 · ${account.group}` : "账号详情";
  elements.detailTitle.textContent = account.name;

  const body = createElement("div", "detail-sections");
  const environments = account.environments || [];
  environments.forEach((environment, index) => {
    const block = createElement("section", "detail-env-block");
    const head = createElement("div", "detail-env-head");
    const titleText = isDefaultLabel(environment.label)
      ? environments.length > 1
        ? `凭据 ${index + 1}`
        : "登录凭据"
      : environment.label;
    head.append(
      createElement("h3", "detail-env-title", titleText),
      createElement("span", "detail-env-index", `${index + 1}/${environments.length}`),
    );
    block.append(head);

    if (environment.username) {
      block.append(
        buildDetailRow("账号", environment.username, () =>
          copyAccountField(account.id, environment.id, "username"),
        ),
      );
    }

    const showPassword = Boolean(environment.password);
    if (showPassword) {
      const passwordSection = createElement("div", "detail-password-section");
      passwordSection.append(createElement("span", "detail-field-label", "密码"));
      passwordSection.append(buildPasswordBox(account, environment, { detail: true }));
      block.append(passwordSection);
    }

    if (environment.website) {
      const openBtn = createIconActionButton(
        "external",
        "在浏览器中打开网站",
        () => openAccountWebsite(account.id, environment.id),
      );
      block.append(
        buildDetailRow("网站", environment.website, () =>
          copyAccountField(account.id, environment.id, "website"),
        [openBtn]),
      );
    }
    body.append(block);
  });

  if (account.notes) {
    const notesBlock = createElement("section", "detail-notes-block");
    const head = createElement("div", "detail-notes-head");
    head.append(
      createElement("span", "detail-field-label", "备注"),
      createCopyButton("复制备注", () => copyAccountField(account.id, "", "notes")),
    );
    notesBlock.append(head, createElement("p", "detail-notes-text", account.notes));
    body.append(notesBlock);
  }

  body.append(
    createElement("p", "detail-updated", `更新于 ${formatShortDate(account.updatedAt)} · 点击复制图标即可快速复制`),
  );
  elements.detailBody.replaceChildren(body);
}

function destroyAccountsSortable() {
  if (accountsSortable) {
    accountsSortable.destroy();
    accountsSortable = null;
  }
  document.body.classList.remove("account-sorting");
}

function persistAccountOrder(orderedIds) {
  const accountsById = new Map(state.accounts.map((account) => [account.id, account]));
  const visibleSet = new Set(orderedIds);
  const reorderedVisible = orderedIds.map((id) => accountsById.get(id));
  if (reorderedVisible.some((account) => !account)) {
    renderAccounts();
    return;
  }
  let cursor = 0;
  const previousAccounts = state.accounts;
  const nextAccounts = state.accounts.map((account) =>
    visibleSet.has(account.id) ? reorderedVisible[cursor++] : account,
  );
  state.accounts = nextAccounts;
  accountOrderSavePending = true;
  accountsSortable?.option("disabled", true);
  const revision = ++accountOrderRevision;

  window.acount.accounts
    .reorder(orderedIds)
    .then((accounts) => {
      if (revision !== accountOrderRevision || state.screen !== "vault") {
        return;
      }
      state.accounts = accounts;
      renderGroupNav();
      showToast("账号顺序已保存");
    })
    .catch((error) => {
      if (revision !== accountOrderRevision || state.screen !== "vault") {
        return;
      }
      state.accounts = previousAccounts;
      renderAccounts();
      showToast(error.message || "排序保存失败，请重试。");
    })
    .finally(() => {
      if (revision !== accountOrderRevision) {
        return;
      }
      accountOrderSavePending = false;
      accountsSortable?.option("disabled", false);
    });
}

function setupAccountsSortable(enabled) {
  destroyAccountsSortable();
  if (!enabled || typeof window.Sortable !== "function") {
    return;
  }

  accountsSortable = new window.Sortable(elements.accountsGrid, {
    animation: 200,
    easing: "cubic-bezier(0.2, 0, 0, 1)",
    ghostClass: "account-card--ghost",
    chosenClass: "account-card--chosen",
    dragClass: "account-card--drag",
    fallbackClass: "account-card--fallback",
    filter: "button, a, input, textarea, select",
    preventOnFilter: false,
    forceFallback: true,
    fallbackOnBody: true,
    fallbackTolerance: 6,
    swapThreshold: 0.65,
    invertSwap: false,
    scroll: true,
    scrollSensitivity: 72,
    scrollSpeed: 18,
    bubbleScroll: true,
    delayOnTouchOnly: true,
    delay: 80,
    touchStartThreshold: 4,
    onStart() {
      lastAccountDragEndedAt = Date.now();
      document.body.classList.add("account-sorting");
    },
    onEnd(event) {
      lastAccountDragEndedAt = Date.now();
      document.body.classList.remove("account-sorting");
      if (event.oldIndex === event.newIndex) {
        return;
      }
      const orderedIds = $$(".account-card", elements.accountsGrid).map(
        (item) => item.dataset.id,
      );
      persistAccountOrder(orderedIds);
    },
  });
  if (accountOrderSavePending) {
    accountsSortable.option("disabled", true);
  }
}

function updateAccountGridColumns() {
  if (!elements.accountsGrid) {
    return;
  }
  const panelWidth = elements.mainPanel?.clientWidth || window.innerWidth - 258;
  const width = panelWidth - 60;
  const columns = width >= 1000 ? 4 : width >= 690 ? 3 : 2;
  elements.accountsGrid.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
}

function renderAccounts() {
  const accounts = filteredAccounts();
  const hasAny = state.accounts.length > 0;
  const searching = state.query.trim().length > 0;
  const hasGroupFilter = state.selectedGroup !== null;

  destroyAccountsSortable();
  renderGroupNav();
  elements.clearSearch.classList.toggle("hidden", !searching);

  if (hasGroupFilter) {
    elements.listTitle.textContent = groupFilterLabel(state.selectedGroup);
  } else {
    elements.listTitle.textContent = searching ? "搜索结果" : "我的账号";
  }

  if (searching && hasGroupFilter) {
    elements.listSubtitle.textContent = `在“${groupFilterLabel(state.selectedGroup)}”中找到 ${accounts.length} 个匹配账号`;
  } else if (searching) {
    elements.listSubtitle.textContent = `找到 ${accounts.length} 个匹配账号`;
  } else if (hasGroupFilter) {
    elements.listSubtitle.textContent = `共 ${accounts.length} 个账号 · 再次点击侧边栏分组可取消筛选`;
  } else {
    elements.listSubtitle.textContent = hasAny
      ? `共 ${state.accounts.length} 个账号，全部经过本地加密`
      : "所有账号信息都经过本地加密";
  }

  elements.accountsGrid.replaceChildren(...accounts.map(buildAccountCard));
  elements.accountsGrid.classList.toggle("hidden", accounts.length === 0);
  updateAccountGridColumns();
  elements.emptyState.classList.toggle("hidden", accounts.length !== 0);
  setupAccountsSortable(!searching && accounts.length > 1);

  if (accounts.length === 0) {
    if (hasAny && (searching || hasGroupFilter)) {
      elements.emptyTitle.textContent = hasGroupFilter && !searching
        ? `“${groupFilterLabel(state.selectedGroup)}”中还没有账号`
        : "没有找到匹配的账号";
      elements.emptyCopy.textContent = hasGroupFilter && !searching
        ? "可以给账号设置这个分组，或者切换其他分组查看。"
        : "换一个关键词试试，或者清空搜索和分组筛选。";
      elements.emptyAddBtn.classList.toggle("hidden", !(hasGroupFilter && !searching));
      elements.emptyAddBtn.innerHTML = "";
      elements.emptyAddBtn.append(icon("plus"), document.createTextNode("添加账号到此分组"));
    } else {
      elements.emptyTitle.textContent = "还没有保存任何账号";
      elements.emptyCopy.textContent = "把常用网站的账号和密码记下来，下一次登录时不用再费力回忆。";
      elements.emptyAddBtn.classList.remove("hidden");
      elements.emptyAddBtn.innerHTML = "";
      elements.emptyAddBtn.append(icon("plus"), document.createTextNode("添加第一个账号"));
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
  const linkRow = createElement("div", "website-link-row");
  const linkButton = createElement("button", "website-link");
  linkButton.type = "button";
  linkButton.title = "在默认浏览器中打开";
  linkButton.setAttribute("aria-label", `打开 ${website.title}`);
  linkButton.append(createElement("span", "", website.url), icon("external"));
  linkButton.addEventListener("click", () => {
    void openWebsite(website);
  });
  linkRow.append(
    linkButton,
    createCopyButton(`复制 ${website.title} 的网站链接`, () => copyStandaloneWebsite(website)),
  );
  identity.append(title, linkRow);

  const actions = createElement("div", "card-actions");
  const copyButton = createIconActionButton("copy", "复制网站链接", () => copyStandaloneWebsite(website));
  const editButton = createIconActionButton("edit", "编辑网站", () => openWebsiteDialog(website));
  const deleteButton = createIconActionButton(
    "trash",
    "删除网站",
    () => deleteWebsiteFromCard(website),
    "icon-btn danger-icon",
  );
  actions.append(copyButton, editButton, deleteButton);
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
    elements.accountGroup.value = account.group || "";
    elements.accountNotes.value = account.notes;
    state.environmentDrafts = account.environments.map((environment) =>
      createEnvironmentDraft(environment),
    );
    elements.deleteAccountBtn.classList.remove("hidden");
  } else {
    elements.accountKicker.textContent = "新条目";
    elements.accountDialogTitle.textContent = "添加账号";
    elements.accountGroup.value =
      state.selectedGroup !== null && state.selectedGroup !== "" ? state.selectedGroup : "";
    state.environmentDrafts = [createEnvironmentDraft()];
    elements.deleteAccountBtn.classList.add("hidden");
  }
  renderEnvironmentEditors();
  elements.accountDialog.showModal();
  requestAnimationFrame(() => elements.accountName.focus());
}

async function openAccountForEdit(id) {
  closeDialog(elements.detailDialog);
  try {
    const account = await window.acount.accounts.get(id);
    openAccountDialog(account);
  } catch (error) {
    showToast(error.message || "无法读取这个账号。");
  }
}

function resetGroupForm() {
  if (!elements.groupForm) {
    return;
  }
  elements.groupForm.reset();
  clearError(elements.groupError);
  state.editingGroupOriginal = null;
  elements.groupDialogTitle.textContent = "新建分组";
  elements.groupDeleteBtn.classList.add("hidden");
}

function openGroupDialog(group = null) {
  resetGroupForm();
  if (group) {
    state.editingGroupOriginal = group.name;
    elements.groupDialogTitle.textContent = "编辑分组";
    elements.groupNameInput.value = group.name;
    elements.groupDeleteBtn.classList.remove("hidden");
  }
  elements.groupDialog.showModal();
  requestAnimationFrame(() => {
    elements.groupNameInput.focus();
    elements.groupNameInput.select();
  });
}

async function handleGroupFormSubmit(event) {
  event.preventDefault();
  clearError(elements.groupError);
  const name = elements.groupNameInput.value.trim();
  if (!name) {
    showError(elements.groupError, "请填写分组名称。");
    elements.groupNameInput.focus();
    return;
  }
  if (!window.acount.groups) {
    return;
  }
  setBusy(elements.saveGroupBtn, true, "正在保存…");
  const original = state.editingGroupOriginal;
  try {
    if (original) {
      const result = await window.acount.groups.rename(original, name);
      state.accounts = result.accounts;
      if (
        state.selectedGroup !== null &&
        state.selectedGroup.toLocaleLowerCase() === original.toLocaleLowerCase()
      ) {
        state.selectedGroup = name;
      }
      await loadGroups({ render: false });
      closeDialog(elements.groupDialog);
      renderGroupNav();
      renderAccounts();
      showToast("分组已重命名");
    } else {
      state.groups = await window.acount.groups.create(name);
      closeDialog(elements.groupDialog);
      renderGroupNav();
      showToast("分组已创建");
    }
  } catch (error) {
    showError(elements.groupError, error.message || "保存分组失败，请重试。");
  } finally {
    setBusy(elements.saveGroupBtn, false);
  }
}

async function handleGroupDelete() {
  const name = state.editingGroupOriginal;
  if (!name) {
    return;
  }
  const confirmed = await askConfirm({
    title: "删除分组？",
    message: `分组“${name}”将被移除，分组内的账号不会被删除，会移到“未分组”。`,
    actionLabel: "删除分组",
  });
  if (!confirmed) {
    return;
  }
  try {
    const result = await window.acount.groups.remove(name);
    state.accounts = result.accounts;
    if (
      state.selectedGroup !== null &&
      state.selectedGroup.toLocaleLowerCase() === name.toLocaleLowerCase()
    ) {
      state.selectedGroup = null;
    }
    await loadGroups({ render: false });
    closeDialog(elements.groupDialog);
    renderGroupNav();
    renderAccounts();
    showToast("分组已删除，账号已移到未分组");
  } catch (error) {
    showError(elements.groupError, error.message || "删除分组失败，请重试。");
  }
}

const TODO_PRIORITY_META = {
  high: { label: "高优先级", short: "高", tone: "high", rank: 0 },
  medium: { label: "中优先级", short: "中", tone: "medium", rank: 1 },
  low: { label: "低优先级", short: "低", tone: "low", rank: 2 },
};

function localTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDueLabel(dueDate) {
  if (!dueDate) {
    return "";
  }
  const today = localTodayString();
  const now = new Date();
  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrow = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, "0")}-${String(tomorrowDate.getDate()).padStart(2, "0")}`;
  if (dueDate === today) {
    return "今天";
  }
  if (dueDate === tomorrow) {
    return "明天";
  }
  const [, month, day] = dueDate.split("-");
  return `${Number(month)}月${Number(day)}日`;
}

function updateTodoBadge() {
  const activeCount = state.todos.filter((todo) => !todo.completed).length;
  elements.todoCount.textContent = String(activeCount);
}

function visibleTodos() {
  const today = localTodayString();
  const priorityRank = (todo) => (TODO_PRIORITY_META[todo.priority] || TODO_PRIORITY_META.medium).rank;
  return state.todos
    .filter((todo) => {
      if (state.todoFilter === "active") {
        return !todo.completed;
      }
      if (state.todoFilter === "today") {
        return !todo.completed && Boolean(todo.dueDate) && todo.dueDate <= today;
      }
      if (state.todoFilter === "completed") {
        return todo.completed;
      }
      return true;
    })
    .map((todo, index) => ({ todo, index }))
    .sort((first, second) => {
      if (first.todo.completed !== second.todo.completed) {
        return first.todo.completed ? 1 : -1;
      }
      if (state.todoFilter === "active" || state.todoFilter === "all") {
        return first.index - second.index;
      }
      const dueFirst = first.todo.dueDate || "9999-12-31";
      const dueSecond = second.todo.dueDate || "9999-12-31";
      if (dueFirst !== dueSecond) {
        return dueFirst.localeCompare(dueSecond);
      }
      const priorityDiff = priorityRank(first.todo) - priorityRank(second.todo);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      return first.index - second.index;
    })
    .map((entry) => entry.todo);
}

function isTodoOrderSortable() {
  return state.todoFilter === "active" || state.todoFilter === "all";
}

function buildTodoRow(todo) {
  const today = localTodayString();
  const isOverdue = !todo.completed && Boolean(todo.dueDate) && todo.dueDate < today;
  const isToday = !todo.completed && todo.dueDate === today;
  const priorityMeta = TODO_PRIORITY_META[todo.priority] || TODO_PRIORITY_META.medium;

  const row = createElement("article", `todo-item${todo.completed ? " is-completed" : ""}`);
  row.dataset.id = todo.id;
  row.dataset.priority = priorityMeta.tone;

  const left = createElement("div", "todo-item-main");
  const handle = createElement("span", "todo-drag-handle");
  handle.title = "按住拖动排序";
  handle.setAttribute("aria-hidden", "true");
  handle.append(icon("grip"));
  const checkbox = createElement("button", `todo-checkbox${todo.completed ? " checked" : ""}`);
  checkbox.type = "button";
  checkbox.setAttribute("role", "checkbox");
  checkbox.setAttribute("aria-checked", String(todo.completed));
  checkbox.setAttribute("aria-label", todo.completed ? `标记“${todo.title}”为未完成` : `完成“${todo.title}”`);
  checkbox.title = todo.completed ? "标记为未完成" : "标记为已完成";
  checkbox.append(icon("check"));
  checkbox.addEventListener("click", (event) => {
    event.stopPropagation();
    void toggleTodoById(todo.id);
  });

  const content = createElement("div", "todo-content");
  const titleRow = createElement("div", "todo-title-line");
  titleRow.append(createElement("h3", "todo-title", todo.title));
  titleRow.append(createElement("span", `todo-priority-badge priority-${priorityMeta.tone}`, priorityMeta.label));
  content.append(titleRow);

  if (todo.notes) {
    const note = createElement("p", "todo-notes", todo.notes);
    note.title = todo.notes;
    content.append(note);
  }

  const metaRow = createElement("div", "todo-meta-line");
  if (todo.dueDate) {
    const due = createElement(
      "span",
      `todo-due${isOverdue ? " overdue" : ""}${isToday ? " today" : ""}`,
    );
    due.append(icon("calendar"), document.createTextNode(`${isOverdue ? "已逾期 · " : ""}${formatDueLabel(todo.dueDate)}`));
    metaRow.append(due);
  }
  if (todo.completed && todo.completedAt) {
    metaRow.append(createElement("span", "todo-completed-at", `完成于 ${formatShortDate(todo.completedAt)}`));
  }
  if (metaRow.childElementCount > 0) {
    content.append(metaRow);
  }
  left.append(handle, checkbox, content);

  const actions = createElement("div", "todo-item-actions");
  const editButton = createIconActionButton("edit", "编辑待办", () => openTodoDialog(todo));
  const deleteButton = createIconActionButton(
    "trash",
    "删除待办",
    () => deleteTodoById(todo.id),
    "icon-btn danger-icon",
  );
  actions.append(editButton, deleteButton);

  row.append(left, actions);
  row.addEventListener("click", (event) => {
    if (Date.now() - lastTodoDragEndedAt < 200) {
      return;
    }
    if (event.target.closest("button")) {
      return;
    }
    openTodoDialog(todo);
  });
  return row;
}

function renderTodos() {
  const items = visibleTodos();
  const activeTotal = state.todos.filter((todo) => !todo.completed).length;
  const completedTotal = state.todos.length - activeTotal;
  const todayDueCount = state.todos.filter(
    (todo) => !todo.completed && Boolean(todo.dueDate) && todo.dueDate <= localTodayString(),
  ).length;

  updateTodoBadge();
  destroyTodosSortable();

  const labels = { active: "待办事项", today: "今天要做", all: "全部待办", completed: "已完成" };
  elements.todosTitle.textContent = labels[state.todoFilter] || "待办事项";
  elements.todosSubtitle.textContent =
    activeTotal > 0
      ? `进行中 ${activeTotal} 项${todayDueCount > 0 ? ` · 今天及逾期 ${todayDueCount} 项` : ""}${completedTotal > 0 ? ` · 已完成 ${completedTotal} 项` : ""}`
      : completedTotal > 0
        ? `已完成全部 ${completedTotal} 项工作，很棒！`
        : "记录每天要做的工作，逐项打勾完成";

  $$("[data-todo-filter]").forEach((tab) => {
    const isActive = tab.dataset.todoFilter === state.todoFilter;
    tab.classList.toggle("active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });

  elements.todoSummary.textContent =
    state.todoFilter === "active"
      ? `共 ${items.length} 项进行中`
      : state.todoFilter === "completed"
        ? `已完成 ${items.length} 项`
        : `显示 ${items.length} 项`;

  elements.clearCompletedBtn.classList.toggle("hidden", completedTotal === 0);

  elements.todoList.replaceChildren(...items.map(buildTodoRow));
  elements.todoList.classList.toggle("hidden", items.length === 0);
  elements.todosEmpty.classList.toggle("hidden", items.length !== 0);
  setupTodosSortable(isTodoOrderSortable() && items.length > 1);

  if (items.length === 0) {
    const messages = {
      active: ["当前没有进行中的待办", "在上方输入一条工作待办，回车即可快速加入清单。"],
      today: ["今天没有到期的工作", "可以添加新待办并设置截止日期，或查看“全部”和“进行中”。"],
      all: ["还没有任何待办事项", "在上方输入第一条工作待办，开始你的今日清单。"],
      completed: ["还没有已完成的待办", "勾选待办左侧的圆圈，完成的记录会出现在这里。"],
    };
    const [title, copy] = messages[state.todoFilter] || messages.active;
    elements.todoEmptyTitle.textContent = title;
    elements.todoEmptyCopy.textContent = copy;
  }
}

function destroyTodosSortable() {
  if (todosSortable) {
    todosSortable.destroy();
    todosSortable = null;
  }
}

function setupTodosSortable(enabled) {
  destroyTodosSortable();
  if (!enabled || typeof window.Sortable !== "function") {
    return;
  }
  todosSortable = new window.Sortable(elements.todoList, {
    animation: 180,
    easing: "cubic-bezier(0.2, 0, 0, 1)",
    ghostClass: "todo-item--ghost",
    dragClass: "todo-item--drag",
    fallbackClass: "todo-item--fallback",
    handle: ".todo-drag-handle",
    filter: "button, input, textarea, select, a",
    preventOnFilter: false,
    forceFallback: true,
    fallbackOnBody: true,
    fallbackTolerance: 6,
    onStart() {
      lastTodoDragEndedAt = Date.now();
      document.body.classList.add("todo-sorting");
    },
    onEnd(event) {
      lastTodoDragEndedAt = Date.now();
      document.body.classList.remove("todo-sorting");
      if (event.oldIndex === event.newIndex) {
        return;
      }
      const visibleIds = $$(".todo-item", elements.todoList).map((item) => item.dataset.id);
      const visibleSet = new Set(visibleIds);
      let cursor = 0;
      const nextIds = state.todos.map((todo) =>
        visibleSet.has(todo.id) ? visibleIds[cursor++] : todo.id,
      );
      void persistTodoOrder(nextIds);
    },
  });
}

async function persistTodoOrder(orderedIds) {
  const previous = state.todos;
  const byId = new Map(state.todos.map((todo) => [todo.id, todo]));
  const next = orderedIds.map((id) => byId.get(id));
  if (next.some((todo) => !todo)) {
    renderTodos();
    return;
  }
  state.todos = next;
  renderTodos();
  const revision = ++todoOrderRevision;
  try {
    const todos = await window.acount.todos.reorder(orderedIds);
    if (revision !== todoOrderRevision || state.screen !== "vault") {
      return;
    }
    state.todos = todos;
    renderTodos();
  } catch (error) {
    if (revision !== todoOrderRevision) {
      return;
    }
    state.todos = previous;
    renderTodos();
    showToast(error.message || "待办排序保存失败。");
  }
}

async function createTodoFromQuickForm(event) {
  event.preventDefault();
  if (!window.acount.todos) {
    return;
  }
  const title = elements.todoQuickTitle.value.trim();
  if (!title) {
    elements.todoQuickTitle.focus();
    return;
  }
  const input = {
    title,
    priority: elements.todoQuickPriority.value || "medium",
    dueDate: elements.todoQuickDue.value || "",
    notes: "",
  };
  try {
    state.todos = await window.acount.todos.create(input);
    elements.todoQuickTitle.value = "";
    elements.todoQuickDue.value = "";
    if (state.todoFilter === "completed") {
      state.todoFilter = "active";
    }
    renderTodos();
    showToast("已添加待办事项");
    elements.todoQuickTitle.focus();
  } catch (error) {
    showToast(error.message || "添加待办失败。");
  }
}

async function toggleTodoById(id) {
  if (!window.acount.todos) {
    return;
  }
  try {
    state.todos = await window.acount.todos.toggle(id);
    renderTodos();
  } catch (error) {
    showToast(error.message || "更新待办状态失败。");
  }
}

async function deleteTodoById(id) {
  const todo = state.todos.find((item) => item.id === id);
  if (!todo) {
    return;
  }
  const confirmed = await askConfirm({
    title: "删除待办事项？",
    message: `“${todo.title}”将被删除，无法恢复。`,
    actionLabel: "确认删除",
  });
  if (!confirmed) {
    return;
  }
  try {
    state.todos = await window.acount.todos.remove(todo.id);
    closeDialog(elements.todoDialog);
    renderTodos();
    showToast("待办已删除");
  } catch (error) {
    showToast(error.message || "删除待办失败。");
  }
}

function openTodoDialog(todo = null) {
  resetTodoForm();
  if (todo) {
    state.editingTodoId = todo.id;
    elements.todoKicker.textContent = todo.completed ? "已完成事项" : "编辑待办";
    elements.todoDialogTitle.textContent = "编辑待办";
    elements.todoTitleInput.value = todo.title;
    elements.todoPriorityInput.value = TODO_PRIORITY_META[todo.priority] ? todo.priority : "medium";
    elements.todoDueInput.value = todo.dueDate || "";
    elements.todoNotesInput.value = todo.notes || "";
    elements.todoDeleteBtn.classList.remove("hidden");
  } else {
    if (state.todoFilter === "today") {
      elements.todoDueInput.value = localTodayString();
    }
  }
  elements.todoDialog.showModal();
  requestAnimationFrame(() => elements.todoTitleInput.focus());
}

async function submitTodoForm(event) {
  event.preventDefault();
  clearError(elements.todoError);
  const input = {
    title: elements.todoTitleInput.value.trim(),
    priority: elements.todoPriorityInput.value || "medium",
    dueDate: elements.todoDueInput.value || "",
    notes: elements.todoNotesInput.value,
  };
  if (!input.title) {
    showError(elements.todoError, "请填写待办内容。");
    elements.todoTitleInput.focus();
    return;
  }
  setBusy(elements.saveTodoBtn, true, "正在保存…");
  const wasEditing = Boolean(state.editingTodoId);
  try {
    state.todos = wasEditing
      ? await window.acount.todos.update(state.editingTodoId, input)
      : await window.acount.todos.create(input);
    closeDialog(elements.todoDialog);
    if (!wasEditing && state.todoFilter === "completed") {
      state.todoFilter = "active";
    }
    renderTodos();
    showToast(wasEditing ? "待办已更新" : "待办已添加");
  } catch (error) {
    showError(elements.todoError, error.message || "保存失败，请重试。");
  } finally {
    setBusy(elements.saveTodoBtn, false);
  }
}

async function clearCompletedTodos() {
  const completedCount = state.todos.filter((todo) => todo.completed).length;
  if (completedCount === 0) {
    return;
  }
  const confirmed = await askConfirm({
    title: "清理已完成的待办？",
    message: `将从清单中移除全部 ${completedCount} 条已完成记录，此操作无法恢复。`,
    actionLabel: "清理记录",
  });
  if (!confirmed) {
    return;
  }
  try {
    state.todos = await window.acount.todos.clearCompleted();
    renderTodos();
    showToast(`已清理 ${completedCount} 条已完成记录`);
  } catch (error) {
    showToast(error.message || "清理失败，请重试。");
  }
}

function sortedMemos() {
  return [...state.memos].sort((first, second) => {
    if (first.pinned !== second.pinned) {
      return first.pinned ? -1 : 1;
    }
    return String(second.updatedAt).localeCompare(String(first.updatedAt));
  });
}

function memoTitleOf(memo) {
  const explicit = (memo.title || "").trim();
  if (explicit) {
    return explicit;
  }
  const firstLine = (memo.content || "").split("\n").find((line) => line.trim()) || "";
  const trimmed = firstLine.trim();
  return Array.from(trimmed).slice(0, 26).join("") || "无标题备忘";
}

function visibleMemos() {
  const needle = state.memoQuery.trim().toLocaleLowerCase();
  return sortedMemos().filter(
    (memo) =>
      !needle ||
      (memo.title || "").toLocaleLowerCase().includes(needle) ||
      (memo.content || "").toLocaleLowerCase().includes(needle),
  );
}

function buildMemoCard(memo) {
  const card = createElement("article", `memo-card${memo.pinned ? " is-pinned" : ""}`);
  card.dataset.id = memo.id;

  const head = createElement("div", "memo-card-head");
  head.append(createElement("h3", "memo-card-title", memoTitleOf(memo)));
  const pinButton = createIconActionButton(
    "pin",
    memo.pinned ? "取消置顶" : "置顶备忘录",
    () => void toggleMemoPin(memo),
    `memo-pin-btn${memo.pinned ? " is-pinned" : ""}`,
  );
  pinButton.setAttribute("aria-pressed", String(Boolean(memo.pinned)));
  head.append(pinButton);

  const bodyText = (memo.content || "").trim();
  const body = createElement("div", "memo-card-body", bodyText || "（空内容）");
  body.title = bodyText;

  const foot = createElement("div", "memo-card-foot");
  foot.append(createElement("span", "", `更新于 ${formatShortDate(memo.updatedAt)}`));
  const actions = createElement("div", "memo-card-actions");
  actions.append(
    createIconActionButton("copy", "复制内容", () => void copyMemoContent(memo)),
    createIconActionButton("edit", "编辑备忘录", () => openMemoDialog(memo)),
    createIconActionButton("trash", "删除备忘录", () => void deleteMemoById(memo.id), "icon-btn danger-icon"),
  );
  foot.append(actions);

  card.append(head, body, foot);
  card.addEventListener("click", (event) => {
    if (event.target.closest("button")) {
      return;
    }
    openMemoDialog(memo);
  });
  return card;
}

function renderMemos() {
  const items = visibleMemos();
  elements.memoCount.textContent = String(state.memos.length);
  const pinnedCount = state.memos.filter((memo) => memo.pinned).length;
  elements.memosSubtitle.textContent =
    state.memos.length > 0
      ? `共 ${state.memos.length} 条备忘${pinnedCount > 0 ? ` · 置顶 ${pinnedCount} 条` : ""}，内容加密保存在本机`
      : "随手记下灵感、链接和工作片段，内容加密保存在本机";

  elements.memoGrid.replaceChildren(...items.map(buildMemoCard));
  elements.memoGrid.classList.toggle("hidden", items.length === 0);
  elements.memosEmpty.classList.toggle("hidden", items.length !== 0);
  const searching = Boolean(state.memoQuery.trim());
  elements.memoEmptyTitle.textContent = searching
    ? "没有找到匹配的备忘录"
    : state.memos.length > 0
      ? "没有匹配的备忘录"
      : "还没有备忘录";
  elements.memoEmptyCopy.textContent = searching
    ? "换个关键词试试，或者新建一条备忘录。"
    : "在上方输入内容回车即可快速记录，或点击右上角新建完整备忘录。";
}

async function copyMemoContent(memo) {
  const text = (memo.content || "").trim() ? memo.content : memo.title;
  try {
    await navigator.clipboard.writeText(text);
    showToast("备忘录内容已复制");
  } catch (error) {
    showToast(error.message || "复制失败。");
  }
}

async function createMemoFromQuickForm(event) {
  event.preventDefault();
  if (!window.acount.memos) {
    return;
  }
  const content = elements.memoQuickInput.value.trim();
  if (!content) {
    elements.memoQuickInput.focus();
    return;
  }
  try {
    state.memos = await window.acount.memos.create({ title: "", content, pinned: false });
    elements.memoQuickInput.value = "";
    renderMemos();
    showToast("已记下备忘录");
    elements.memoQuickInput.focus();
  } catch (error) {
    showToast(error.message || "保存备忘录失败。");
  }
}

async function toggleMemoPin(memo) {
  try {
    state.memos = await window.acount.memos.update(memo.id, {
      title: memo.title || "",
      content: memo.content || "",
      pinned: !memo.pinned,
    });
    renderMemos();
  } catch (error) {
    showToast(error.message || "更新置顶状态失败。");
  }
}

function openMemoDialog(memo = null) {
  resetMemoForm();
  if (memo) {
    state.editingMemoId = memo.id;
    elements.memoDialogTitle.textContent = "编辑备忘录";
    elements.memoTitleInput.value = memo.title || "";
    elements.memoContentInput.value = memo.content || "";
    elements.memoPinnedInput.checked = Boolean(memo.pinned);
    elements.memoDeleteBtn.classList.remove("hidden");
  }
  elements.memoDialog.showModal();
  requestAnimationFrame(() => {
    (memo ? elements.memoContentInput : elements.memoTitleInput).focus();
  });
}

async function submitMemoForm(event) {
  event.preventDefault();
  clearError(elements.memoError);
  const input = {
    title: elements.memoTitleInput.value.trim(),
    content: elements.memoContentInput.value,
    pinned: elements.memoPinnedInput.checked,
  };
  if (!input.title && !input.content.trim()) {
    showError(elements.memoError, "请填写备忘录内容。");
    elements.memoContentInput.focus();
    return;
  }
  setBusy(elements.saveMemoBtn, true, "正在保存…");
  const wasEditing = Boolean(state.editingMemoId);
  try {
    state.memos = wasEditing
      ? await window.acount.memos.update(state.editingMemoId, input)
      : await window.acount.memos.create(input);
    closeDialog(elements.memoDialog);
    renderMemos();
    showToast(wasEditing ? "备忘录已更新" : "备忘录已保存");
  } catch (error) {
    showError(elements.memoError, error.message || "保存失败，请重试。");
  } finally {
    setBusy(elements.saveMemoBtn, false);
  }
}

async function deleteMemoById(id) {
  const memo = state.memos.find((item) => item.id === id);
  if (!memo) {
    return;
  }
  const confirmed = await askConfirm({
    title: "删除这条备忘录？",
    message: `「${memoTitleOf(memo)}」将被删除，无法恢复。`,
    actionLabel: "确认删除",
  });
  if (!confirmed) {
    return;
  }
  try {
    state.memos = await window.acount.memos.remove(memo.id);
    closeDialog(elements.memoDialog);
    renderMemos();
    showToast("备忘录已删除");
  } catch (error) {
    showToast(error.message || "删除备忘录失败。");
  }
}

function sortedConfigs() {
  return [...state.configs].sort((first, second) => {
    if (first.pinned !== second.pinned) {
      return first.pinned ? -1 : 1;
    }
    return String(second.updatedAt).localeCompare(String(first.updatedAt));
  });
}

function visibleConfigs() {
  const needle = state.configQuery.trim().toLocaleLowerCase();
  return sortedConfigs().filter(
    (config) =>
      !needle ||
      (config.key || "").toLocaleLowerCase().includes(needle) ||
      (config.value || "").toLocaleLowerCase().includes(needle) ||
      (config.note || "").toLocaleLowerCase().includes(needle),
  );
}

async function copyConfigText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(label);
  } catch (error) {
    showToast(error.message || "复制失败。");
  }
}

function buildConfigRow(config) {
  const row = createElement("article", `config-row${config.pinned ? " is-pinned" : ""}`);
  row.dataset.id = config.id;

  const main = createElement("div", "config-row-main");
  const keyLine = createElement("div", "config-key-line");
  keyLine.append(createElement("h3", "config-key-name", config.key));
  if (config.pinned) {
    keyLine.append(createElement("span", "config-pin-badge", "置顶"));
  }
  const valueBox = createElement("div", "config-value-box");
  valueBox.append(createElement("span", "config-value-text", config.value));
  main.append(keyLine, valueBox);
  if (config.note) {
    main.append(createElement("p", "config-note-text", config.note));
  }

  const actions = createElement("div", "config-row-actions");
  const copyValueBtn = createElement("button", "config-copy-btn");
  copyValueBtn.type = "button";
  copyValueBtn.title = "复制配置值";
  copyValueBtn.append(icon("copy"), document.createTextNode("复制值"));
  copyValueBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    void copyConfigText(config.value, `已复制「${config.key}」的配置值`);
  });

  const pinButton = createIconActionButton(
    "pin",
    config.pinned ? "取消置顶" : "置顶配置",
    () => void toggleConfigPin(config),
    `memo-pin-btn${config.pinned ? " is-pinned" : ""}`,
  );
  pinButton.setAttribute("aria-pressed", String(Boolean(config.pinned)));
  const editButton = createIconActionButton("edit", "编辑配置项", () => openConfigDialog(config));
  const deleteButton = createIconActionButton(
    "trash",
    "删除配置项",
    () => void deleteConfigById(config.id),
    "icon-btn danger-icon",
  );
  actions.append(copyValueBtn, pinButton, editButton, deleteButton);

  row.append(main, actions);
  row.addEventListener("click", (event) => {
    if (event.target.closest("button")) {
      return;
    }
    openConfigDialog(config);
  });
  row.addEventListener("dblclick", (event) => {
    if (!event.target.closest("button")) {
      void copyConfigText(config.value, `已复制「${config.key}」的配置值`);
    }
  });
  return row;
}

function renderConfigs() {
  const items = visibleConfigs();
  elements.configCount.textContent = String(state.configs.length);
  elements.configsSubtitle.textContent =
    state.configs.length > 0
      ? `共 ${state.configs.length} 条配置，单击卡片编辑、双击卡片快速复制值`
      : "记住前端源、镜像地址、环境参数等非账号键值配置";

  elements.configList.replaceChildren(...items.map(buildConfigRow));
  elements.configList.classList.toggle("hidden", items.length === 0);
  elements.configsEmpty.classList.toggle("hidden", items.length !== 0);
  const searching = Boolean(state.configQuery.trim());
  elements.configEmptyTitle.textContent = searching ? "没有找到匹配的配置项" : "还没有配置项";
  elements.configEmptyCopy.textContent = searching
    ? "换个关键词试试，或新建一条配置项。"
    : "例如把「前端源」设为 https://registry.npmmirror.com，一键复制随时取用。";
}

async function createConfigFromQuickForm(event) {
  event.preventDefault();
  if (!window.acount.configs) {
    return;
  }
  const key = elements.configQuickKey.value.trim();
  const value = elements.configQuickValue.value.trim();
  if (!key) {
    elements.configQuickKey.focus();
    return;
  }
  if (!value) {
    elements.configQuickValue.focus();
    return;
  }
  try {
    state.configs = await window.acount.configs.create({ key, value, note: "", pinned: false });
    elements.configQuickKey.value = "";
    elements.configQuickValue.value = "";
    renderConfigs();
    showToast(`已添加配置「${key}」`);
    elements.configQuickKey.focus();
  } catch (error) {
    showToast(error.message || "添加配置项失败。");
  }
}

async function toggleConfigPin(config) {
  try {
    state.configs = await window.acount.configs.update(config.id, {
      key: config.key,
      value: config.value,
      note: config.note || "",
      pinned: !config.pinned,
    });
    renderConfigs();
  } catch (error) {
    showToast(error.message || "更新置顶状态失败。");
  }
}

function openConfigDialog(config = null) {
  resetConfigForm();
  if (config) {
    state.editingConfigId = config.id;
    elements.configDialogTitle.textContent = "编辑配置项";
    elements.configKeyInput.value = config.key || "";
    elements.configValueInput.value = config.value || "";
    elements.configNoteInput.value = config.note || "";
    elements.configPinnedInput.checked = Boolean(config.pinned);
    elements.configDeleteBtn.classList.remove("hidden");
  }
  elements.configDialog.showModal();
  requestAnimationFrame(() => {
    (config ? elements.configValueInput : elements.configKeyInput).focus();
  });
}

async function submitConfigForm(event) {
  event.preventDefault();
  clearError(elements.configError);
  const input = {
    key: elements.configKeyInput.value.trim(),
    value: elements.configValueInput.value.trim(),
    note: elements.configNoteInput.value.trim(),
    pinned: elements.configPinnedInput.checked,
  };
  if (!input.key) {
    showError(elements.configError, "请填写配置名称。");
    elements.configKeyInput.focus();
    return;
  }
  if (!input.value) {
    showError(elements.configError, "请填写配置值。");
    elements.configValueInput.focus();
    return;
  }
  setBusy(elements.saveConfigBtn, true, "正在保存…");
  const wasEditing = Boolean(state.editingConfigId);
  try {
    state.configs = wasEditing
      ? await window.acount.configs.update(state.editingConfigId, input)
      : await window.acount.configs.create(input);
    closeDialog(elements.configDialog);
    renderConfigs();
    showToast(wasEditing ? "配置项已更新" : "配置项已保存");
  } catch (error) {
    showError(elements.configError, error.message || "保存失败，请重试。");
  } finally {
    setBusy(elements.saveConfigBtn, false);
  }
}

async function deleteConfigById(id) {
  const config = state.configs.find((item) => item.id === id);
  if (!config) {
    return;
  }
  const confirmed = await askConfirm({
    title: "删除这条配置项？",
    message: `「${config.key} = ${config.value}」将被删除，无法恢复。`,
    actionLabel: "确认删除",
  });
  if (!confirmed) {
    return;
  }
  try {
    state.configs = await window.acount.configs.remove(config.id);
    closeDialog(elements.configDialog);
    renderConfigs();
    showToast("配置项已删除");
  } catch (error) {
    showToast(error.message || "删除配置项失败。");
  }
}

let groupMenuOptions = [];
let groupMenuActiveIndex = -1;
let groupMenuSuppressFocus = false;

function isGroupMenuOpen() {
  return elements.groupSelectMenu && !elements.groupSelectMenu.classList.contains("hidden");
}

function closeGroupMenu() {
  if (!elements.groupSelectMenu) {
    return;
  }
  elements.groupSelectMenu.classList.add("hidden");
  elements.groupSelectMenu.replaceChildren();
  elements.groupSelectWrap?.classList.remove("is-open");
  elements.accountGroup.setAttribute("aria-expanded", "false");
  groupMenuActiveIndex = -1;
}

function selectGroupMenuValue(value) {
  elements.accountGroup.value = value;
  closeGroupMenu();
  groupMenuSuppressFocus = true;
  elements.accountGroup.focus({ preventScroll: true });
  groupMenuSuppressFocus = false;
}

function renderGroupMenu({ highlightActive = false, filter = true } = {}) {
  const query = filter ? elements.accountGroup.value.trim().toLocaleLowerCase() : "";
  const groups = [];
  const seen = new Set();
  for (const item of state.groups) {
    const name = (item.name || item || "").trim();
    if (name && !seen.has(name.toLocaleLowerCase())) {
      seen.add(name.toLocaleLowerCase());
      groups.push(name);
    }
  }
  for (const account of state.accounts) {
    const name = (account.group || "").trim();
    if (name && !seen.has(name.toLocaleLowerCase())) {
      seen.add(name.toLocaleLowerCase());
      groups.push(name);
    }
  }
  groups.sort((a, b) => a.localeCompare(b, "zh-CN"));

  groupMenuOptions = groups.filter(
    (name) => !query || name.toLocaleLowerCase().includes(query) || name.toLocaleLowerCase() === query,
  );
  groupMenuOptions.push("");

  elements.groupSelectMenu.replaceChildren();

  groupMenuOptions.forEach((name, index) => {
    const isCurrent = elements.accountGroup.value.trim() === name;
    const isSelectedHighlight = isCurrent || (highlightActive && index === groupMenuActiveIndex);
    const option = createElement(
      "button",
      `group-select-option${isSelectedHighlight ? " is-highlighted" : ""}${isCurrent ? " is-selected" : ""}`,
    );
    option.type = "button";
    option.tabIndex = -1;
    option.dataset.index = String(index);
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(isCurrent));

    if (name) {
      const left = createElement("span", "group-select-option-label");
      left.append(icon("folder"), createElement("span", "", name));
      option.append(left);
    } else {
      const left = createElement("span", "group-select-option-label group-option-none");
      left.append(icon("close"), createElement("span", "", "不分组"));
      option.append(left);
    }

    if (isCurrent) {
      const check = icon("check");
      check.classList.add("group-option-check");
      option.append(check);
    }

    option.addEventListener("pointerdown", (event) => {
      event.preventDefault();
    });
    option.addEventListener("click", (event) => {
      event.stopPropagation();
      selectGroupMenuValue(name);
    });
    elements.groupSelectMenu.append(option);
  });

  const trimmed = elements.accountGroup.value.trim();
  if (trimmed && !groups.some((name) => name.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
    const createHint = createElement("div", "group-select-hint");
    createHint.textContent = `回车将新建并使用分组「${trimmed}」`;
    elements.groupSelectMenu.append(createHint);
  } else if (groups.length === 0) {
    const createHint = createElement("div", "group-select-hint");
    createHint.textContent = "输入名称后回车即可创建分组";
    elements.groupSelectMenu.append(createHint);
  }

  elements.groupSelectMenu.classList.remove("hidden");
  elements.groupSelectWrap?.classList.add("is-open");
  elements.accountGroup.setAttribute("aria-expanded", "true");
}

function openGroupMenu({ highlightActive = false, filter = false } = {}) {
  groupMenuActiveIndex = highlightActive ? 0 : -1;
  renderGroupMenu({ highlightActive, filter });
  if (highlightActive) {
    updateGroupMenuHighlight();
  }
}

function updateGroupMenuHighlight() {
  const options = $$(".group-select-option", elements.groupSelectMenu);
  options.forEach((option, index) => {
    option.classList.toggle("is-highlighted", index === groupMenuActiveIndex);
  });
  options[groupMenuActiveIndex]?.scrollIntoView({ block: "nearest" });
}

function handleGroupInputKeydown(event) {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (!isGroupMenuOpen()) {
      openGroupMenu({ highlightActive: true });
      groupMenuActiveIndex = event.key === "ArrowDown" ? 0 : Math.max(0, groupMenuOptions.length - 1);
    } else {
      const delta = event.key === "ArrowDown" ? 1 : -1;
      groupMenuActiveIndex = (groupMenuActiveIndex + delta + groupMenuOptions.length) % groupMenuOptions.length;
    }
    renderGroupMenu({ highlightActive: true, filter: false });
    updateGroupMenuHighlight();
    return;
  }
  if (event.key === "Escape") {
    if (isGroupMenuOpen()) {
      event.preventDefault();
      event.stopPropagation();
      closeGroupMenu();
    }
    return;
  }
  if (event.key === "Enter") {
    if (isGroupMenuOpen() && groupMenuActiveIndex >= 0 && groupMenuOptions[groupMenuActiveIndex] !== undefined) {
      event.preventDefault();
      selectGroupMenuValue(groupMenuOptions[groupMenuActiveIndex]);
    } else {
      event.preventDefault();
      closeGroupMenu();
    }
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
          "关闭后，启动、系统锁屏恢复以及自动锁定后的解锁都会通过系统凭据保护自动完成，不再要求手动点解锁。",
        actionLabel: "关闭验证",
      });
      if (!confirmed) {
        return;
      }
    }
    elements.toggleRequirePasswordBtn.disabled = true;
    try {
      const nextState = await window.acount.security.setRequirePassword(nextRequirePassword);
      setSecurityState(nextState);
      showToast(nextRequirePassword ? "已恢复每次打开验证" : "已开启启动免密解锁");
    } catch (error) {
      showToast(error.message || "设置失败，请重试。");
    } finally {
      elements.toggleRequirePasswordBtn.disabled = false;
      updateSecurityUi();
    }
  });

  async function toggleLockPreference(key, button) {
    const nextValue = !state.security[key];
    button.disabled = true;
    try {
      const nextState = await window.acount.security.setLockPreferences({ [key]: nextValue });
      setSecurityState(nextState);
      if (key === "idleAutoLock") {
        showToast(nextValue ? "已开启闲置 10 分钟自动锁定" : "已关闭闲置自动锁定，将保持解锁");
      } else {
        showToast(nextValue ? "已开启系统锁屏/睡眠时锁定" : "已关闭系统锁屏/睡眠时锁定");
      }
    } catch (error) {
      showToast(error.message || "设置失败，请重试。");
    } finally {
      button.disabled = false;
      updateSecurityUi();
    }
  }

  elements.toggleIdleLockBtn?.addEventListener("click", (event) => {
    void toggleLockPreference("idleAutoLock", event.currentTarget);
  });

  elements.toggleSystemLockBtn?.addEventListener("click", (event) => {
    void toggleLockPreference("lockOnSystemLock", event.currentTarget);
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
  elements.importBackupBtn.addEventListener("click", () => {
    closeDialog(elements.settingsDialog);
    void chooseAndImportBackup();
  });
  elements.openSettingsBtn.addEventListener("click", () => {
    elements.settingsDialog.showModal();
  });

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
    if (state.activeView === "accounts" && state.selectedGroup === null) {
      return;
    }
    state.selectedGroup = null;
    setActiveView("accounts");
    renderGroupNav();
    renderAccounts();
  });

  elements.navWebsites.addEventListener("click", () => {
    if (state.activeView === "websites") {
      return;
    }
    setActiveView("websites");
  });

  elements.navTodos.addEventListener("click", () => {
    setActiveView("todos");
  });

  elements.navMemos.addEventListener("click", () => {
    setActiveView("memos");
  });
  elements.navConfigs.addEventListener("click", () => {
    setActiveView("configs");
  });
  elements.addConfigBtn.addEventListener("click", () => openConfigDialog());
  elements.configQuickForm.addEventListener("submit", (event) => {
    void createConfigFromQuickForm(event);
  });
  elements.configSearchInput.addEventListener("input", () => {
    state.configQuery = elements.configSearchInput.value;
    renderConfigs();
  });
  elements.configForm.addEventListener("submit", (event) => {
    void submitConfigForm(event);
  });
  elements.configDeleteBtn.addEventListener("click", () => {
    if (state.editingConfigId) {
      void deleteConfigById(state.editingConfigId);
    }
  });
  elements.addMemoBtn.addEventListener("click", () => openMemoDialog());
  elements.memoQuickForm.addEventListener("submit", (event) => {
    void createMemoFromQuickForm(event);
  });
  elements.memoSearchInput.addEventListener("input", () => {
    state.memoQuery = elements.memoSearchInput.value;
    renderMemos();
  });
  elements.memoForm.addEventListener("submit", (event) => {
    void submitMemoForm(event);
  });
  elements.memoDeleteBtn.addEventListener("click", () => {
    if (state.editingMemoId) {
      void deleteMemoById(state.editingMemoId);
    }
  });

  elements.addTodoBtn.addEventListener("click", () => openTodoDialog());
  elements.todoQuickForm.addEventListener("submit", (event) => {
    void createTodoFromQuickForm(event);
  });
  elements.todoForm.addEventListener("submit", (event) => {
    void submitTodoForm(event);
  });
  elements.todoDeleteBtn.addEventListener("click", () => {
    if (state.editingTodoId) {
      void deleteTodoById(state.editingTodoId);
    }
  });
  elements.clearCompletedBtn.addEventListener("click", () => {
    void clearCompletedTodos();
  });
  $$("[data-todo-filter]").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.todoFilter = tab.dataset.todoFilter || "active";
      renderTodos();
    });
  });

  elements.navUngrouped.addEventListener("click", () => toggleGroupFilter(""));
  elements.clearGroupFilterBtn.addEventListener("click", () => setGroupFilter(null));
  elements.addGroupBtn.addEventListener("click", () => openGroupDialog());
  elements.groupForm.addEventListener("submit", handleGroupFormSubmit);
  elements.accountGroup.addEventListener("focus", () => {
    if (!groupMenuSuppressFocus) {
      openGroupMenu();
    }
  });
  elements.accountGroup.addEventListener("input", () => {
    groupMenuActiveIndex = -1;
    renderGroupMenu();
  });
  elements.accountGroup.addEventListener("keydown", handleGroupInputKeydown);
  elements.groupSelectToggle.addEventListener("click", (event) => {
    event.preventDefault();
    if (isGroupMenuOpen()) {
      closeGroupMenu();
    } else {
      elements.accountGroup.focus();
      openGroupMenu();
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!isGroupMenuOpen()) {
      return;
    }
    if (!event.target.closest(".group-select-field")) {
      closeGroupMenu();
    }
  });
  elements.groupDeleteBtn.addEventListener("click", () => {
    void handleGroupDelete();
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
      group: elements.accountGroup.value,
      environments,
      notes: elements.accountNotes.value,
    };
    if (!input.name.trim()) {
      showError(elements.accountError, "请填写账号名称。");
      elements.accountName.focus();
      return;
    }
    if (environments.length === 0) {
      showError(elements.accountError, "请至少添加一组凭据。");
      return;
    }
    const labels = environments
      .map((environment) => environment.label.trim().toLocaleLowerCase())
      .filter(Boolean);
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
      await loadGroups({ render: false });
      renderGroupNav();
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
      await loadGroups({ render: false });
      renderGroupNav();
      renderAccounts();
      showToast("账号已删除");
    } catch (error) {
      showError(elements.accountError, error.message || "删除失败，请重试。");
    } finally {
      setBusy(elements.deleteAccountBtn, false);
    }
  });

  elements.changePasswordBtn.addEventListener("click", () => {
    closeDialog(elements.settingsDialog);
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
  elements.accountDialog.addEventListener("close", closeGroupMenu);
  elements.detailEditBtn.addEventListener("click", () => {
    if (state.detailAccountId) {
      void openAccountForEdit(state.detailAccountId);
    }
  });
  elements.detailDeleteBtn.addEventListener("click", () => {
    if (state.detailAccountId) {
      void deleteAccountById(state.detailAccountId);
    }
  });
  elements.detailDialog.addEventListener("close", () => {
    state.detailAccountId = null;
    state.detailHiddenPasswords.clear();
    elements.detailBody.replaceChildren();
  });
  elements.groupDialog.addEventListener("close", resetGroupForm);
  elements.todoDialog.addEventListener("close", resetTodoForm);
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
      setGroupFilter(null);
      elements.searchInput.focus();
    } else if (key === "s" && elements.memoDialog.open) {
      event.preventDefault();
      void submitMemoForm(new Event("submit"));
    } else if (key === "s" && elements.configDialog.open) {
      event.preventDefault();
      void submitConfigForm(new Event("submit"));
    }
  });

  window.addEventListener("pointerdown", markActivity, { passive: true });
  window.addEventListener("keydown", markActivity, { passive: true });
  window.addEventListener("resize", updateAccountGridColumns);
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
  const searchShortcut = $(".search-shortcut");
  if (searchShortcut) {
    searchShortcut.textContent = window.acount.platform === "darwin" ? "⌘K" : "Ctrl+K";
  }
  bindEvents();

  window.acount.vault.onLocked(async ({ reason }) => {
    if (reason === "reset") {
      return;
    }
    if (reason !== "manual" && state.security.requirePassword === false && state.security.autoUnlockReady) {
      const resumed = await tryAutoUnlock(true);
      if (resumed) {
        return;
      }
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
