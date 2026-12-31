"use strict";

const { contextBridge, ipcRenderer } = require("electron");

async function invoke(channel, ...args) {
  const response = await ipcRenderer.invoke(channel, ...args);
  if (!response || response.ok !== true) {
    const error = new Error(response?.error?.message || "操作没有完成，请稍后重试。");
    error.code = response?.error?.code || "UNKNOWN_ERROR";
    throw error;
  }
  return response.data;
}

contextBridge.exposeInMainWorld("acount", {
  platform: process.platform,
  preferences: {
    getTheme: () => invoke("preferences:get-theme"),
    setTheme: (theme) => invoke("preferences:set-theme", theme),
  },
  touchId: {
    enable: () => invoke("touch-id:enable"),
    disable: () => invoke("touch-id:disable"),
    unlock: () => invoke("touch-id:unlock"),
  },
  security: {
    setRequirePassword: (required) => invoke("security:set-require-password", required),
    setLockPreferences: (patch) => invoke("security:set-lock-preferences", patch),
  },
  vault: {
    status: () => invoke("vault:status"),
    create: (password) => invoke("vault:create", password),
    unlock: (password) => invoke("vault:unlock", password),
    autoUnlock: () => invoke("vault:auto-unlock"),
    lock: () => invoke("vault:lock"),
    reset: (confirmation) => invoke("vault:reset", confirmation),
    changePassword: (currentPassword, newPassword) =>
      invoke("vault:change-password", currentPassword, newPassword),
    activity: () => invoke("vault:activity"),
    exportBackup: () => invoke("backup:export"),
    chooseBackup: () => invoke("backup:choose"),
    importBackup: (password) => invoke("backup:import", password),
    onLocked: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on("vault:locked", listener);
      return () => ipcRenderer.removeListener("vault:locked", listener);
    },
  },
  accounts: {
    list: (query) => invoke("accounts:list", query),
    get: (id) => invoke("accounts:get", id),
    create: (input) => invoke("accounts:create", input),
    update: (id, input) => invoke("accounts:update", id, input),
    remove: (id) => invoke("accounts:delete", id),
    reorder: (orderedIds) => invoke("accounts:reorder", orderedIds),
    copyField: (id, environmentId, field) => invoke("accounts:copy", id, environmentId, field),
    openWebsite: (id, environmentId) => invoke("environments:open", id, environmentId),
  },
  groups: {
    list: () => invoke("groups:list"),
    create: (name) => invoke("groups:create", name),
    rename: (name, nextName) => invoke("groups:rename", name, nextName),
    remove: (name) => invoke("groups:delete", name),
  },
  todos: {
    list: () => invoke("todos:list"),
    create: (input) => invoke("todos:create", input),
    update: (id, input) => invoke("todos:update", id, input),
    toggle: (id) => invoke("todos:toggle", id),
    remove: (id) => invoke("todos:delete", id),
    clearCompleted: () => invoke("todos:clear-completed"),
    reorder: (orderedIds) => invoke("todos:reorder", orderedIds),
  },
  memos: {
    list: (query) => invoke("memos:list", query),
    create: (input) => invoke("memos:create", input),
    update: (id, input) => invoke("memos:update", id, input),
    remove: (id) => invoke("memos:delete", id),
  },
  configs: {
    list: (query) => invoke("configs:list", query),
    create: (input) => invoke("configs:create", input),
    update: (id, input) => invoke("configs:update", id, input),
    remove: (id) => invoke("configs:delete", id),
  },
  websites: {
    list: () => invoke("websites:list"),
    create: (input) => invoke("websites:create", input),
    update: (id, input) => invoke("websites:update", id, input),
    remove: (id) => invoke("websites:delete", id),
    open: (id) => invoke("websites:open", id),
    copy: (id) => invoke("websites:copy", id),
  },
});
