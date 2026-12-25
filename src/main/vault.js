"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { promisify } = require("node:util");

const scryptAsync = promisify(crypto.scrypt);

const FORMAT_VERSION = 1;
const KDF = Object.freeze({
  name: "scrypt",
  N: 32768,
  r: 8,
  p: 1,
});
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const KEY_BYTES = 32;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_ACCOUNTS = 10000;
const MAX_ENVIRONMENTS = 20;
const MAX_WEBSITES = 500;
const MAX_GROUPS = 200;
const MAX_TODOS = 5000;
const MAX_MEMOS = 2000;
const MAX_MEMO_CONTENT = 20000;
const MAX_CONFIGS = 2000;
const MAX_CONFIG_VALUE = 10000;
const TODO_PRIORITIES = new Set(["high", "medium", "low"]);
const AAD = Buffer.from("acount:vault-format:v1", "utf8");

class VaultError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "VaultError";
    this.code = code;
  }
}

function normalizeMasterPassword(password, label = "主密码") {
  if (typeof password !== "string") {
    throw new VaultError("INVALID_PASSWORD", `${label}格式不正确。`);
  }
  const normalized = password.normalize("NFC");
  const length = Array.from(normalized).length;
  if (length < 8) {
    throw new VaultError("WEAK_PASSWORD", `${label}至少需要 8 个字符。`);
  }
  if (length > 1024) {
    throw new VaultError("INVALID_PASSWORD", `${label}不能超过 1024 个字符。`);
  }
  return normalized;
}

function validateText(value, label, maxLength, { required = false, trim = true } = {}) {
  if (value === undefined || value === null) {
    value = "";
  }
  if (typeof value !== "string") {
    throw new VaultError("INVALID_INPUT", `${label}格式不正确。`);
  }
  const result = trim ? value.trim() : value;
  if (required && result.length === 0) {
    throw new VaultError("INVALID_INPUT", `请填写${label}。`);
  }
  if (Array.from(result).length > maxLength) {
    throw new VaultError("INVALID_INPUT", `${label}不能超过 ${maxLength} 个字符。`);
  }
  return result;
}

function normalizeEnvironmentInput(environment) {
  if (!environment || typeof environment !== "object" || Array.isArray(environment)) {
    throw new VaultError("INVALID_INPUT", "环境信息格式不正确。");
  }
  let id = typeof environment.id === "string" ? environment.id.trim() : "";
  if (!id) {
    id = crypto.randomUUID();
  } else if (id.length < 4 || id.length > 80) {
    throw new VaultError("INVALID_INPUT", "环境 ID 格式不正确。");
  }
  return {
    id,
    label: validateText(environment.label, "环境名称", 80),
    username: validateText(environment.username, "用户名", 300),
    password: validateText(environment.password, "密码", 4096, { trim: false }),
    website: validateText(environment.website, "网站", 600),
  };
}

function normalizeAccountInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new VaultError("INVALID_INPUT", "账号信息格式不正确。");
  }
  const rawGroup = typeof input.group === "string" ? input.group : "";
  const rawEnvironments = Array.isArray(input.environments)
    ? input.environments
    : [
        {
          label: typeof input.label === "string" ? input.label : "默认环境",
          username: input.username,
          password: input.password,
          website: input.website,
        },
      ];
  if (rawEnvironments.length === 0 || rawEnvironments.length > MAX_ENVIRONMENTS) {
    throw new VaultError("INVALID_INPUT", `每个账号需要 1–${MAX_ENVIRONMENTS} 个环境。`);
  }
  const environments = rawEnvironments.map(normalizeEnvironmentInput);
  const labels = new Set();
  const ids = new Set();
  for (const environment of environments) {
    const labelKey = environment.label.toLocaleLowerCase();
    if (labelKey) {
      if (labels.has(labelKey)) {
        throw new VaultError("INVALID_INPUT", "同一账号下的环境名称不能重复。");
      }
      labels.add(labelKey);
    }
    if (ids.has(environment.id)) {
      throw new VaultError("INVALID_INPUT", "环境 ID 不能重复。");
    }
    labels.add(labelKey);
    ids.add(environment.id);
  }
  return {
    name: validateText(input.name, "账号名称", 120, { required: true }),
    group: validateText(rawGroup, "分组名称", 60),
    environments,
    notes: validateText(input.notes, "备注", 6000),
  };
}

function normalizeGroupName(value) {
  return validateText(value, "分组名称", 60, { required: true });
}

function normalizeStoredAccount(account) {
  if (!account || typeof account !== "object") {
    throw new VaultError("INVALID_VAULT", "保险库内容已损坏。");
  }
  if (typeof account.id !== "string" || account.id.length < 8 || account.id.length > 80) {
    throw new VaultError("INVALID_VAULT", "保险库中的账号 ID 无效。");
  }
  const source = { ...account };
  if (!Array.isArray(source.environments)) {
    source.environments = [
      {
        id: `${account.id}:default`,
        label: typeof source.label === "string" ? source.label : "默认环境",
        username: source.username,
        password: source.password,
        website: source.website,
      },
    ];
  }
  const normalized = normalizeAccountInput(source);
  return {
    id: account.id,
    ...normalized,
    createdAt: typeof account.createdAt === "string" ? account.createdAt : new Date(0).toISOString(),
    updatedAt: typeof account.updatedAt === "string" ? account.updatedAt : new Date(0).toISOString(),
  };
}

function normalizeWebsiteUrl(value) {
  let raw = validateText(value, "网站链接", 2048, { required: true });
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
    raw = `https://${raw}`;
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new VaultError("INVALID_INPUT", "请输入有效的网站链接。");
  }
  if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !parsed.hostname) {
    throw new VaultError("INVALID_INPUT", "网站链接只支持 http 或 https。");
  }
  return parsed.toString();
}

function normalizeWebsiteInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new VaultError("INVALID_INPUT", "网站信息格式不正确。");
  }
  return {
    title: validateText(input.title, "网站标题", 120, { required: true }),
    url: normalizeWebsiteUrl(input.url),
    purpose: validateText(input.purpose, "网站用途", 2000),
  };
}

function normalizeTodoDueDate(value) {
  const raw = validateText(value, "截止日期", 10);
  if (!raw) {
    return "";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new VaultError("INVALID_INPUT", "截止日期格式不正确。");
  }
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) {
    throw new VaultError("INVALID_INPUT", "截止日期不是有效日期。");
  }
  return raw;
}

function normalizeTodoInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new VaultError("INVALID_INPUT", "待办事项格式不正确。");
  }
  const priority =
    input.priority === undefined || input.priority === null || input.priority === ""
      ? "medium"
      : String(input.priority);
  if (!TODO_PRIORITIES.has(priority)) {
    throw new VaultError("INVALID_INPUT", "优先级只支持 high、medium 或 low。");
  }
  return {
    title: validateText(input.title, "待办标题", 200, { required: true }),
    notes: validateText(input.notes, "待办备注", 4000),
    priority,
    dueDate: normalizeTodoDueDate(input.dueDate),
  };
}

function normalizeStoredTodo(todo) {
  if (!todo || typeof todo !== "object") {
    throw new VaultError("INVALID_VAULT", "保险库中的待办事项已损坏。");
  }
  if (typeof todo.id !== "string" || todo.id.length < 8 || todo.id.length > 80) {
    throw new VaultError("INVALID_VAULT", "保险库中的待办 ID 无效。");
  }
  const normalized = normalizeTodoInput(todo);
  return {
    id: todo.id,
    ...normalized,
    completed: todo.completed === true,
    completedAt:
      todo.completed && typeof todo.completedAt === "string" ? todo.completedAt : "",
    createdAt: typeof todo.createdAt === "string" ? todo.createdAt : new Date(0).toISOString(),
    updatedAt: typeof todo.updatedAt === "string" ? todo.updatedAt : new Date(0).toISOString(),
  };
}

function normalizeMemoInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new VaultError("INVALID_INPUT", "备忘录格式不正确。");
  }
  return {
    title: validateText(input.title, "备忘录标题", 120),
    content: validateText(input.content, "备忘录内容", MAX_MEMO_CONTENT, { trim: false }),
    pinned: input.pinned === true,
  };
}

function normalizeStoredMemo(memo) {
  if (!memo || typeof memo !== "object") {
    throw new VaultError("INVALID_VAULT", "保险库中的备忘录已损坏。");
  }
  if (typeof memo.id !== "string" || memo.id.length < 8 || memo.id.length > 80) {
    throw new VaultError("INVALID_VAULT", "保险库中的备忘录 ID 无效。");
  }
  const normalized = normalizeMemoInput(memo);
  if (!normalized.title && !normalized.content.trim()) {
    throw new VaultError("INVALID_VAULT", "备忘录内容不能为空。");
  }
  return {
    id: memo.id,
    ...normalized,
    createdAt: typeof memo.createdAt === "string" ? memo.createdAt : new Date(0).toISOString(),
    updatedAt: typeof memo.updatedAt === "string" ? memo.updatedAt : new Date(0).toISOString(),
  };
}

function normalizeConfigInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new VaultError("INVALID_INPUT", "配置项格式不正确。");
  }
  return {
    key: validateText(input.key, "配置名称", 120, { required: true }),
    value: validateText(input.value, "配置值", MAX_CONFIG_VALUE, { required: true, trim: false }).trim(),
    note: validateText(input.note, "配置说明", 500),
    pinned: input.pinned === true,
  };
}

function normalizeStoredConfig(config) {
  if (!config || typeof config !== "object") {
    throw new VaultError("INVALID_VAULT", "保险库中的配置项已损坏。");
  }
  if (typeof config.id !== "string" || config.id.length < 8 || config.id.length > 80) {
    throw new VaultError("INVALID_VAULT", "保险库中的配置项 ID 无效。");
  }
  return {
    id: config.id,
    ...normalizeConfigInput(config),
    createdAt: typeof config.createdAt === "string" ? config.createdAt : new Date(0).toISOString(),
    updatedAt: typeof config.updatedAt === "string" ? config.updatedAt : new Date(0).toISOString(),
  };
}

function normalizeStoredWebsite(website) {
  if (!website || typeof website !== "object") {
    throw new VaultError("INVALID_VAULT", "保险库中的网站信息已损坏。");
  }
  if (typeof website.id !== "string" || website.id.length < 8 || website.id.length > 80) {
    throw new VaultError("INVALID_VAULT", "保险库中的网站 ID 无效。");
  }
  const normalized = normalizeWebsiteInput(website);
  return {
    id: website.id,
    ...normalized,
    createdAt: typeof website.createdAt === "string" ? website.createdAt : new Date(0).toISOString(),
    updatedAt: typeof website.updatedAt === "string" ? website.updatedAt : new Date(0).toISOString(),
  };
}

function validateVault(vault) {
  if (!vault || typeof vault !== "object" || vault.version !== FORMAT_VERSION) {
    throw new VaultError("INVALID_VAULT", "保险库版本不受支持或内容已损坏。");
  }
  if (!Array.isArray(vault.accounts) || vault.accounts.length > MAX_ACCOUNTS) {
    throw new VaultError("INVALID_VAULT", "保险库内容已损坏。");
  }
  const seen = new Set();
  const accounts = vault.accounts.map((account) => {
    const normalized = normalizeStoredAccount(account);
    if (seen.has(normalized.id)) {
      throw new VaultError("INVALID_VAULT", "保险库中存在重复账号。");
    }
    seen.add(normalized.id);
    return normalized;
  });
  const accountIds = new Set(accounts.map((account) => account.id));
  const seenOrder = new Set();
  const accountOrder = [];
  if (Array.isArray(vault.accountOrder)) {
    for (const id of vault.accountOrder) {
      if (typeof id === "string" && accountIds.has(id) && !seenOrder.has(id)) {
        seenOrder.add(id);
        accountOrder.push(id);
      }
    }
  }
  const missingAccounts = accounts
    .filter((account) => !seenOrder.has(account.id))
    .sort((first, second) => second.updatedAt.localeCompare(first.updatedAt));
  accountOrder.push(...missingAccounts.map((account) => account.id));

  if (vault.websites !== undefined && !Array.isArray(vault.websites)) {
    throw new VaultError("INVALID_VAULT", "保险库中的网站列表已损坏。");
  }
  if (Array.isArray(vault.websites) && vault.websites.length > MAX_WEBSITES) {
    throw new VaultError("INVALID_VAULT", "保险库中的网站数量超过上限。");
  }
  const seenWebsites = new Set();
  const websites = (vault.websites || []).map((website) => {
    const normalized = normalizeStoredWebsite(website);
    if (seenWebsites.has(normalized.id)) {
      throw new VaultError("INVALID_VAULT", "保险库中存在重复网站。");
    }
    seenWebsites.add(normalized.id);
    return normalized;
  });
  if (vault.groups !== undefined && !Array.isArray(vault.groups)) {
    throw new VaultError("INVALID_VAULT", "保险库中的分组信息已损坏。");
  }
  if (Array.isArray(vault.groups) && vault.groups.length > MAX_GROUPS) {
    throw new VaultError("INVALID_VAULT", "分组数量超过上限。");
  }
  const seenGroups = new Set();
  const groups = [];
  for (const rawGroup of vault.groups || []) {
    const group = normalizeGroupName(rawGroup);
    const key = group.toLocaleLowerCase();
    if (!seenGroups.has(key)) {
      seenGroups.add(key);
      groups.push(group);
    }
  }
  for (const account of accounts) {
    if (account.group && !seenGroups.has(account.group.toLocaleLowerCase())) {
      seenGroups.add(account.group.toLocaleLowerCase());
      groups.push(account.group);
    }
  }
  groups.sort((first, second) => first.localeCompare(second, "zh-CN"));
  if (vault.todos !== undefined && !Array.isArray(vault.todos)) {
    throw new VaultError("INVALID_VAULT", "保险库中的待办事项已损坏。");
  }
  if (Array.isArray(vault.todos) && vault.todos.length > MAX_TODOS) {
    throw new VaultError("INVALID_VAULT", "待办事项数量超过上限。");
  }
  const seenTodos = new Set();
  const todos = (vault.todos || []).map((todo) => {
    const normalized = normalizeStoredTodo(todo);
    if (seenTodos.has(normalized.id)) {
      throw new VaultError("INVALID_VAULT", "保险库中存在重复待办事项。");
    }
    seenTodos.add(normalized.id);
    return normalized;
  });
  if (vault.memos !== undefined && !Array.isArray(vault.memos)) {
    throw new VaultError("INVALID_VAULT", "保险库中的备忘录已损坏。");
  }
  if (Array.isArray(vault.memos) && vault.memos.length > MAX_MEMOS) {
    throw new VaultError("INVALID_VAULT", "备忘录数量超过上限。");
  }
  const seenMemos = new Set();
  const memos = (vault.memos || []).map((memo) => {
    const normalized = normalizeStoredMemo(memo);
    if (seenMemos.has(normalized.id)) {
      throw new VaultError("INVALID_VAULT", "保险库中存在重复备忘录。");
    }
    seenMemos.add(normalized.id);
    return normalized;
  });
  if (vault.configs !== undefined && !Array.isArray(vault.configs)) {
    throw new VaultError("INVALID_VAULT", "保险库中的配置项已损坏。");
  }
  if (Array.isArray(vault.configs) && vault.configs.length > MAX_CONFIGS) {
    throw new VaultError("INVALID_VAULT", "配置项数量超过上限。");
  }
  const seenConfigs = new Set();
  const configs = (vault.configs || []).map((config) => {
    const normalized = normalizeStoredConfig(config);
    if (seenConfigs.has(normalized.id)) {
      throw new VaultError("INVALID_VAULT", "保险库中存在重复配置项。");
    }
    seenConfigs.add(normalized.id);
    return normalized;
  });
  return {
    version: FORMAT_VERSION,
    accounts,
    accountOrder,
    websites,
    groups,
    todos,
    memos,
    configs,
  };
}

async function deriveKey(password, salt) {
  const normalized = Buffer.from(password.normalize("NFC"), "utf8");
  try {
    return Buffer.from(
      await scryptAsync(normalized, salt, KEY_BYTES, {
        N: KDF.N,
        r: KDF.r,
        p: KDF.p,
        maxmem: SCRYPT_MAXMEM,
      }),
    );
  } finally {
    normalized.fill(0);
  }
}

function encryptVault(vault, key, salt) {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(AAD);
  const plaintext = Buffer.from(JSON.stringify(vault), "utf8");
  try {
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      version: FORMAT_VERSION,
      kdf: {
        name: KDF.name,
        N: KDF.N,
        r: KDF.r,
        p: KDF.p,
        salt: salt.toString("base64"),
      },
      cipher: {
        name: "aes-256-gcm",
        iv: iv.toString("base64"),
        tag: tag.toString("base64"),
        data: ciphertext.toString("base64"),
      },
    };
  } finally {
    plaintext.fill(0);
  }
}

function parseEnvelope(raw) {
  let envelope;
  try {
    envelope = JSON.parse(raw);
  } catch {
    throw new VaultError("INVALID_VAULT", "保险库文件已损坏，无法读取。");
  }
  const kdf = envelope && envelope.kdf;
  const cipher = envelope && envelope.cipher;
  if (
    !envelope ||
    envelope.version !== FORMAT_VERSION ||
    !kdf ||
    kdf.name !== KDF.name ||
    kdf.N !== KDF.N ||
    kdf.r !== KDF.r ||
    kdf.p !== KDF.p ||
    !cipher ||
    cipher.name !== "aes-256-gcm" ||
    typeof kdf.salt !== "string" ||
    typeof cipher.iv !== "string" ||
    typeof cipher.tag !== "string" ||
    typeof cipher.data !== "string"
  ) {
    throw new VaultError("UNSUPPORTED_VAULT", "保险库格式不受支持或文件已损坏。");
  }
  let salt;
  let iv;
  let tag;
  let data;
  try {
    salt = Buffer.from(kdf.salt, "base64");
    iv = Buffer.from(cipher.iv, "base64");
    tag = Buffer.from(cipher.tag, "base64");
    data = Buffer.from(cipher.data, "base64");
  } catch {
    throw new VaultError("INVALID_VAULT", "保险库文件已损坏，无法读取。");
  }
  if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || tag.length !== 16) {
    throw new VaultError("INVALID_VAULT", "保险库文件已损坏，无法读取。");
  }
  return { salt, iv, tag, data };
}

async function readFileBounded(filePath) {
  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch (error) {
    if (error && error.code === "ENOENT") {
      throw new VaultError("VAULT_NOT_FOUND", "没有找到本地保险库。");
    }
    throw new VaultError("IO_ERROR", "读取保险库失败，请检查文件权限。");
  }
  if (!stat.isFile()) {
    throw new VaultError("INVALID_VAULT", "保险库路径不是有效文件。");
  }
  if (stat.size > MAX_FILE_BYTES) {
    throw new VaultError("INVALID_VAULT", "保险库文件过大，无法安全读取。");
  }
  return fs.readFile(filePath, "utf8");
}

function decryptParsedEnvelope(parsed, key) {
  const { iv, tag, data } = parsed;
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(AAD);
  decipher.setAuthTag(tag);
  let plaintext;
  try {
    plaintext = Buffer.concat([decipher.update(data), decipher.final()]);
  } catch (error) {
    throw new VaultError("INVALID_PASSWORD", "主密码错误，或保险库文件已损坏。");
  }
  try {
    return validateVault(JSON.parse(plaintext.toString("utf8")));
  } catch (error) {
    if (error instanceof VaultError) {
      throw error;
    }
    throw new VaultError("INVALID_VAULT", "保险库内容已损坏。");
  } finally {
    if (plaintext) {
      plaintext.fill(0);
    }
  }
}

async function decryptEnvelope(raw, password) {
  const parsed = parseEnvelope(raw);
  const key = await deriveKey(password, parsed.salt);
  try {
    const vault = decryptParsedEnvelope(parsed, key);
    return { key, salt: parsed.salt, vault };
  } catch (error) {
    key.fill(0);
    throw error;
  }
}

function decryptEnvelopeWithKey(raw, key) {
  if (!Buffer.isBuffer(key) || key.length !== KEY_BYTES) {
    throw new VaultError("INVALID_INPUT", "设备解锁凭据无效。");
  }
  const parsed = parseEnvelope(raw);
  return {
    salt: parsed.salt,
    vault: decryptParsedEnvelope(parsed, key),
  };
}

async function atomicWrite(filePath, data) {
  const directory = path.dirname(filePath);
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const tempPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  let handle;
  try {
    handle = await fs.open(tempPath, "wx", 0o600);
    await handle.writeFile(data);
    await handle.sync();
    await handle.close();
    handle = null;
    await fs.rename(tempPath, filePath);
    try {
      const dirHandle = await fs.open(directory, "r");
      await dirHandle.sync();
      await dirHandle.close();
    } catch {
      // Directory fsync is not available on every platform.
    }
  } catch (error) {
    if (handle) {
      await handle.close().catch(() => {});
    }
    await fs.unlink(tempPath).catch(() => {});
    if (error instanceof VaultError) {
      throw error;
    }
    throw new VaultError("IO_ERROR", "保存失败，请检查磁盘空间和文件权限。");
  }
}

class VaultStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.key = null;
    this.salt = null;
    this.vault = null;
  }

  async exists() {
    try {
      const stat = await fs.stat(this.filePath);
      return stat.isFile();
    } catch {
      return false;
    }
  }

  isUnlocked() {
    return Boolean(this.key && this.salt && this.vault);
  }

  lock() {
    if (this.key) {
      this.key.fill(0);
    }
    if (this.salt) {
      this.salt.fill(0);
    }
    this.key = null;
    this.salt = null;
    this.vault = null;
  }

  requireUnlocked() {
    if (!this.isUnlocked()) {
      throw new VaultError("LOCKED", "保险库已锁定，请先输入主密码。");
    }
  }

  async create(password) {
    if (await this.exists()) {
      throw new VaultError("ALREADY_EXISTS", "本地已经存在保险库。");
    }
    const normalized = normalizeMasterPassword(password);
    const salt = crypto.randomBytes(SALT_BYTES);
    const key = await deriveKey(normalized, salt);
    const vault = {
      version: FORMAT_VERSION,
      accounts: [],
      accountOrder: [],
      websites: [],
      groups: [],
      todos: [],
      memos: [],
      configs: [],
    };
    const envelope = encryptVault(vault, key, salt);
    try {
      await atomicWrite(this.filePath, JSON.stringify(envelope, null, 2));
    } catch (error) {
      key.fill(0);
      salt.fill(0);
      throw error;
    }
    this.lock();
    this.key = key;
    this.salt = salt;
    this.vault = vault;
  }

  async unlock(password) {
    normalizeMasterPassword(password);
    const raw = await readFileBounded(this.filePath);
    const decrypted = await decryptEnvelope(raw, password);
    this.lock();
    this.key = decrypted.key;
    this.salt = decrypted.salt;
    this.vault = decrypted.vault;
  }

  getSessionKey() {
    this.requireUnlocked();
    return Buffer.from(this.key);
  }

  async unlockWithSessionKey(key) {
    if (!Buffer.isBuffer(key) || key.length !== KEY_BYTES) {
      if (Buffer.isBuffer(key)) {
        key.fill(0);
      }
      throw new VaultError("INVALID_INPUT", "设备解锁凭据无效。");
    }
    try {
      const raw = await readFileBounded(this.filePath);
      const decrypted = decryptEnvelopeWithKey(raw, key);
      this.lock();
      this.key = key;
      this.salt = decrypted.salt;
      this.vault = decrypted.vault;
    } catch (error) {
      key.fill(0);
      throw error;
    }
  }

  listAccounts(query = "") {
    this.requireUnlocked();
    const needle = typeof query === "string" ? query.trim().toLocaleLowerCase() : "";
    const orderIndex = new Map(this.vault.accountOrder.map((id, index) => [id, index]));
    const accounts = this.vault.accounts.filter((account) => {
      if (!needle) {
        return true;
      }
      return [
        account.name,
        account.notes,
        account.group,
        ...account.environments.flatMap((environment) => [
          environment.label,
          environment.username,
          environment.website,
        ]),
      ]
        .join("\n")
        .toLocaleLowerCase()
        .includes(needle);
    });
    accounts.sort(
      (first, second) =>
        (orderIndex.get(first.id) ?? Number.MAX_SAFE_INTEGER) -
        (orderIndex.get(second.id) ?? Number.MAX_SAFE_INTEGER),
    );
    return accounts.map((account) => ({
      id: account.id,
      name: account.name,
      group: account.group || "",
      username: account.environments[0]?.username || "",
      website: account.environments[0]?.website || "",
      notes: account.notes,
      environments: account.environments.map(({ id, label, username, password, website }) => ({
        id,
        label,
        username,
        password,
        website,
      })),
      environmentCount: account.environments.length,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
    }));
  }

  getAccount(id) {
    this.requireUnlocked();
    const account = this.vault.accounts.find((item) => item.id === id);
    if (!account) {
      throw new VaultError("ACCOUNT_NOT_FOUND", "没有找到这个账号。");
    }
    return {
      ...account,
      environments: account.environments.map((environment) => ({ ...environment })),
    };
  }

  async persist(nextVault) {
    this.requireUnlocked();
    const merged = {
      ...this.vault,
      ...nextVault,
      version: FORMAT_VERSION,
    };
    const envelope = encryptVault(merged, this.key, this.salt);
    await atomicWrite(this.filePath, JSON.stringify(envelope, null, 2));
    this.vault = merged;
  }

  async createAccount(input) {
    this.requireUnlocked();
    if (this.vault.accounts.length >= MAX_ACCOUNTS) {
      throw new VaultError("TOO_MANY_ACCOUNTS", "账号数量已达到上限。");
    }
    const now = new Date().toISOString();
    const account = {
      id: crypto.randomUUID(),
      ...normalizeAccountInput(input),
      createdAt: now,
      updatedAt: now,
    };
    const nextVault = {
      version: FORMAT_VERSION,
      accounts: [...this.vault.accounts, account],
      accountOrder: [account.id, ...this.vault.accountOrder],
      websites: this.vault.websites,
      groups: this.collectGroups([...this.vault.groups, account.group]),
    };
    await this.persist(nextVault);
    return this.listAccounts();
  }

  async updateAccount(id, input) {
    this.requireUnlocked();
    const index = this.vault.accounts.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new VaultError("ACCOUNT_NOT_FOUND", "没有找到这个账号。");
    }
    const existing = this.vault.accounts[index];
    const updated = {
      id: existing.id,
      ...normalizeAccountInput(input),
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    const accounts = [...this.vault.accounts];
    accounts[index] = updated;
    await this.persist({
      version: FORMAT_VERSION,
      accounts,
      accountOrder: this.vault.accountOrder,
      websites: this.vault.websites,
      groups: this.collectGroups([], accounts),
    });
    return this.listAccounts();
  }

  async deleteAccount(id) {
    this.requireUnlocked();
    const accounts = this.vault.accounts.filter((item) => item.id !== id);
    if (accounts.length === this.vault.accounts.length) {
      throw new VaultError("ACCOUNT_NOT_FOUND", "没有找到这个账号。");
    }
    await this.persist({
      version: FORMAT_VERSION,
      accounts,
      accountOrder: this.vault.accountOrder.filter((accountId) => accountId !== id),
      websites: this.vault.websites,
      groups: this.vault.groups,
    });
    return this.listAccounts();
  }

  async reorderAccounts(orderedIds) {
    this.requireUnlocked();
    if (
      !Array.isArray(orderedIds) ||
      orderedIds.length === 0 ||
      orderedIds.length > this.vault.accounts.length
    ) {
      throw new VaultError("INVALID_INPUT", "账号排序数据不完整。");
    }
    const knownIds = new Set(this.vault.accounts.map((account) => account.id));
    const seenIds = new Set();
    for (const id of orderedIds) {
      if (typeof id !== "string" || !knownIds.has(id) || seenIds.has(id)) {
        throw new VaultError("INVALID_INPUT", "账号排序数据无效。");
      }
      seenIds.add(id);
    }
    const positions = [];
    this.vault.accountOrder.forEach((id, index) => {
      if (seenIds.has(id)) {
        positions.push(index);
      }
    });
    const nextOrder = [...this.vault.accountOrder];
    positions.forEach((position, index) => {
      nextOrder[position] = orderedIds[index];
    });
    await this.persist({
      version: FORMAT_VERSION,
      accounts: this.vault.accounts,
      accountOrder: nextOrder,
      websites: this.vault.websites,
      groups: this.vault.groups,
    });
    return this.listAccounts();
  }

  collectGroups(extraGroups = [], accounts = this.vault.accounts, baseGroups = this.vault.groups) {
    const seen = new Set();
    const result = [];
    const accountGroups = accounts.map((account) => account.group).filter(Boolean);
    for (const raw of [...(baseGroups || []), ...accountGroups, ...extraGroups]) {
      if (typeof raw !== "string" || !raw.trim()) {
        continue;
      }
      const name = normalizeGroupName(raw);
      const key = name.toLocaleLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(name);
      }
    }
    return result.sort((first, second) => first.localeCompare(second, "zh-CN"));
  }

  listGroups() {
    this.requireUnlocked();
    const names = this.collectGroups();
    return names.map((name) => ({
      name,
      count: this.vault.accounts.filter(
        (account) => (account.group || "").toLocaleLowerCase() === name.toLocaleLowerCase(),
      ).length,
    }));
  }

  async createGroup(input) {
    this.requireUnlocked();
    const name = normalizeGroupName(input);
    if (
      this.collectGroups().some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())
    ) {
      throw new VaultError("INVALID_INPUT", "这个分组已经存在。");
    }
    const groups = this.collectGroups([...this.vault.groups, name]);
    await this.persist({
      version: FORMAT_VERSION,
      accounts: this.vault.accounts,
      accountOrder: this.vault.accountOrder,
      websites: this.vault.websites,
      groups,
    });
    return this.listGroups();
  }

  async renameGroup(input, nextInput) {
    this.requireUnlocked();
    const name = normalizeGroupName(input);
    const nextName = normalizeGroupName(nextInput);
    if (
      name.toLocaleLowerCase() !== nextName.toLocaleLowerCase() &&
      this.collectGroups().some((item) => item.toLocaleLowerCase() === nextName.toLocaleLowerCase())
    ) {
      throw new VaultError("INVALID_INPUT", "这个分组已经存在。");
    }
    const accounts = this.vault.accounts.map((account) =>
      (account.group || "").toLocaleLowerCase() === name.toLocaleLowerCase()
        ? { ...account, group: nextName }
        : account,
    );
    const groups = this.collectGroups([
      ...this.vault.groups.filter((item) => item.toLocaleLowerCase() !== name.toLocaleLowerCase()),
      nextName,
    ], accounts, []);
    await this.persist({
      version: FORMAT_VERSION,
      accounts,
      accountOrder: this.vault.accountOrder,
      websites: this.vault.websites,
      groups,
    });
    return { accounts: this.listAccounts(), groups: this.listGroups() };
  }

  async deleteGroup(input) {
    this.requireUnlocked();
    const name = normalizeGroupName(input);
    const accounts = this.vault.accounts.map((account) =>
      (account.group || "").toLocaleLowerCase() === name.toLocaleLowerCase()
        ? { ...account, group: "" }
        : account,
    );
    const groups = this.collectGroups(
      this.vault.groups.filter((item) => item.toLocaleLowerCase() !== name.toLocaleLowerCase()),
      accounts,
      [],
    ).filter((item) => item.toLocaleLowerCase() !== name.toLocaleLowerCase());
    await this.persist({
      version: FORMAT_VERSION,
      accounts,
      accountOrder: this.vault.accountOrder,
      websites: this.vault.websites,
      groups,
    });
    return { accounts: this.listAccounts(), groups: this.listGroups() };
  }

  listWebsites() {
    this.requireUnlocked();
    return this.vault.websites.map((website) => ({ ...website }));
  }

  getWebsite(id) {
    this.requireUnlocked();
    const website = this.vault.websites.find((item) => item.id === id);
    if (!website) {
      throw new VaultError("WEBSITE_NOT_FOUND", "没有找到这个网站。");
    }
    return { ...website };
  }

  async createWebsite(input) {
    this.requireUnlocked();
    if (this.vault.websites.length >= MAX_WEBSITES) {
      throw new VaultError("TOO_MANY_WEBSITES", "网站数量已达到上限。");
    }
    const now = new Date().toISOString();
    const website = {
      id: crypto.randomUUID(),
      ...normalizeWebsiteInput(input),
      createdAt: now,
      updatedAt: now,
    };
    await this.persist({
      version: FORMAT_VERSION,
      accounts: this.vault.accounts,
      accountOrder: this.vault.accountOrder,
      websites: [website, ...this.vault.websites],
      groups: this.vault.groups,
    });
    return this.listWebsites();
  }

  async updateWebsite(id, input) {
    this.requireUnlocked();
    const index = this.vault.websites.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new VaultError("WEBSITE_NOT_FOUND", "没有找到这个网站。");
    }
    const existing = this.vault.websites[index];
    const websites = [...this.vault.websites];
    websites[index] = {
      id: existing.id,
      ...normalizeWebsiteInput(input),
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    await this.persist({
      version: FORMAT_VERSION,
      accounts: this.vault.accounts,
      accountOrder: this.vault.accountOrder,
      websites,
      groups: this.vault.groups,
    });
    return this.listWebsites();
  }

  async deleteWebsite(id) {
    this.requireUnlocked();
    const websites = this.vault.websites.filter((item) => item.id !== id);
    if (websites.length === this.vault.websites.length) {
      throw new VaultError("WEBSITE_NOT_FOUND", "没有找到这个网站。");
    }
    await this.persist({
      version: FORMAT_VERSION,
      accounts: this.vault.accounts,
      accountOrder: this.vault.accountOrder,
      websites,
      groups: this.vault.groups,
    });
    return this.listWebsites();
  }

  listTodos() {
    this.requireUnlocked();
    return (this.vault.todos || []).map((todo) => ({ ...todo }));
  }

  getTodo(id) {
    this.requireUnlocked();
    const todo = (this.vault.todos || []).find((item) => item.id === id);
    if (!todo) {
      throw new VaultError("TODO_NOT_FOUND", "没有找到这个待办事项。");
    }
    return { ...todo };
  }

  async createTodo(input) {
    this.requireUnlocked();
    const todos = this.vault.todos || [];
    if (todos.length >= MAX_TODOS) {
      throw new VaultError("TOO_MANY_TODOS", "待办事项数量已达到上限。");
    }
    const now = new Date().toISOString();
    const todo = {
      id: crypto.randomUUID(),
      ...normalizeTodoInput(input),
      completed: false,
      completedAt: "",
      createdAt: now,
      updatedAt: now,
    };
    await this.persist({ todos: [todo, ...todos] });
    return this.listTodos();
  }

  async updateTodo(id, input) {
    this.requireUnlocked();
    const todos = [...(this.vault.todos || [])];
    const index = todos.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new VaultError("TODO_NOT_FOUND", "没有找到这个待办事项。");
    }
    const existing = todos[index];
    todos[index] = {
      ...existing,
      ...normalizeTodoInput(input),
      updatedAt: new Date().toISOString(),
    };
    await this.persist({ todos });
    return this.listTodos();
  }

  async toggleTodo(id) {
    this.requireUnlocked();
    const todos = [...(this.vault.todos || [])];
    const index = todos.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new VaultError("TODO_NOT_FOUND", "没有找到这个待办事项。");
    }
    const existing = todos[index];
    const completed = !existing.completed;
    const now = new Date().toISOString();
    todos[index] = {
      ...existing,
      completed,
      completedAt: completed ? now : "",
      updatedAt: now,
    };
    await this.persist({ todos });
    return this.listTodos();
  }

  async deleteTodo(id) {
    this.requireUnlocked();
    const todos = (this.vault.todos || []).filter((item) => item.id !== id);
    if (todos.length === (this.vault.todos || []).length) {
      throw new VaultError("TODO_NOT_FOUND", "没有找到这个待办事项。");
    }
    await this.persist({ todos });
    return this.listTodos();
  }

  async clearCompletedTodos() {
    this.requireUnlocked();
    const todos = (this.vault.todos || []).filter((item) => !item.completed);
    await this.persist({ todos });
    return this.listTodos();
  }

  async reorderTodos(orderedIds) {
    this.requireUnlocked();
    const todos = this.vault.todos || [];
    if (
      !Array.isArray(orderedIds) ||
      orderedIds.length === 0 ||
      orderedIds.length > todos.length
    ) {
      throw new VaultError("INVALID_INPUT", "待办排序数据不完整。");
    }
    const byId = new Map(todos.map((todo) => [todo.id, todo]));
    const seen = new Set();
    for (const id of orderedIds) {
      if (typeof id !== "string" || !byId.has(id) || seen.has(id)) {
        throw new VaultError("INVALID_INPUT", "待办排序数据无效。");
      }
      seen.add(id);
    }
    const positions = [];
    todos.forEach((todo, index) => {
      if (seen.has(todo.id)) {
        positions.push(index);
      }
    });
    const nextTodos = [...todos];
    positions.forEach((position, index) => {
      nextTodos[position] = byId.get(orderedIds[index]);
    });
    await this.persist({ todos: nextTodos });
    return this.listTodos();
  }

  listMemos(query = "") {
    this.requireUnlocked();
    const needle = typeof query === "string" ? query.trim().toLocaleLowerCase() : "";
    const sorted = [...(this.vault.memos || [])].sort((first, second) => {
      if (first.pinned !== second.pinned) {
        return first.pinned ? -1 : 1;
      }
      return second.updatedAt.localeCompare(first.updatedAt);
    });
    const filtered = needle
      ? sorted.filter(
          (memo) =>
            memo.title.toLocaleLowerCase().includes(needle) ||
            memo.content.toLocaleLowerCase().includes(needle),
        )
      : sorted;
    return filtered.map((memo) => ({ ...memo }));
  }

  async createMemo(input) {
    this.requireUnlocked();
    const memos = this.vault.memos || [];
    if (memos.length >= MAX_MEMOS) {
      throw new VaultError("TOO_MANY_MEMOS", "备忘录数量已达到上限。");
    }
    const normalized = normalizeMemoInput(input);
    if (!normalized.title && !normalized.content.trim()) {
      throw new VaultError("INVALID_INPUT", "请填写备忘录内容。");
    }
    const now = new Date().toISOString();
    const memo = {
      id: crypto.randomUUID(),
      ...normalized,
      createdAt: now,
      updatedAt: now,
    };
    await this.persist({ memos: [memo, ...memos] });
    return this.listMemos();
  }

  async updateMemo(id, input) {
    this.requireUnlocked();
    const memos = [...(this.vault.memos || [])];
    const index = memos.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new VaultError("MEMO_NOT_FOUND", "没有找到这条备忘录。");
    }
    const existing = memos[index];
    const normalized = normalizeMemoInput({ ...existing, ...input });
    if (!normalized.title && !normalized.content.trim()) {
      throw new VaultError("INVALID_INPUT", "备忘录内容不能为空。");
    }
    memos[index] = {
      ...existing,
      ...normalized,
      updatedAt: new Date().toISOString(),
    };
    await this.persist({ memos });
    return this.listMemos();
  }

  async deleteMemo(id) {
    this.requireUnlocked();
    const memos = (this.vault.memos || []).filter((item) => item.id !== id);
    if (memos.length === (this.vault.memos || []).length) {
      throw new VaultError("MEMO_NOT_FOUND", "没有找到这条备忘录。");
    }
    await this.persist({ memos });
    return this.listMemos();
  }

  listConfigs(query = "") {
    this.requireUnlocked();
    const needle = typeof query === "string" ? query.trim().toLocaleLowerCase() : "";
    const sorted = [...(this.vault.configs || [])].sort((first, second) => {
      if (first.pinned !== second.pinned) {
        return first.pinned ? -1 : 1;
      }
      return second.updatedAt.localeCompare(first.updatedAt);
    });
    const filtered = needle
      ? sorted.filter(
          (config) =>
            config.key.toLocaleLowerCase().includes(needle) ||
            config.value.toLocaleLowerCase().includes(needle) ||
            (config.note || "").toLocaleLowerCase().includes(needle),
        )
      : sorted;
    return filtered.map((config) => ({ ...config }));
  }

  async createConfig(input) {
    this.requireUnlocked();
    const configs = this.vault.configs || [];
    if (configs.length >= MAX_CONFIGS) {
      throw new VaultError("TOO_MANY_CONFIGS", "配置项数量已达到上限。");
    }
    const now = new Date().toISOString();
    const config = {
      id: crypto.randomUUID(),
      ...normalizeConfigInput(input),
      createdAt: now,
      updatedAt: now,
    };
    await this.persist({ configs: [config, ...configs] });
    return this.listConfigs();
  }

  async updateConfig(id, input) {
    this.requireUnlocked();
    const configs = [...(this.vault.configs || [])];
    const index = configs.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new VaultError("CONFIG_NOT_FOUND", "没有找到这条配置项。");
    }
    const existing = configs[index];
    configs[index] = {
      ...existing,
      ...normalizeConfigInput({ ...existing, ...input }),
      updatedAt: new Date().toISOString(),
    };
    await this.persist({ configs });
    return this.listConfigs();
  }

  async deleteConfig(id) {
    this.requireUnlocked();
    const configs = (this.vault.configs || []).filter((item) => item.id !== id);
    if (configs.length === (this.vault.configs || []).length) {
      throw new VaultError("CONFIG_NOT_FOUND", "没有找到这条配置项。");
    }
    await this.persist({ configs });
    return this.listConfigs();
  }

  async changePassword(currentPassword, newPassword) {
    this.requireUnlocked();
    normalizeMasterPassword(currentPassword, "当前主密码");
    normalizeMasterPassword(newPassword, "新主密码");
    const candidate = await deriveKey(currentPassword, this.salt);
    let matches = false;
    try {
      matches = candidate.length === this.key.length && crypto.timingSafeEqual(candidate, this.key);
    } finally {
      candidate.fill(0);
    }
    if (!matches) {
      throw new VaultError("INVALID_PASSWORD", "当前主密码不正确。");
    }
    const nextSalt = crypto.randomBytes(SALT_BYTES);
    const nextKey = await deriveKey(newPassword, nextSalt);
    const envelope = encryptVault(this.vault, nextKey, nextSalt);
    try {
      await atomicWrite(this.filePath, JSON.stringify(envelope, null, 2));
    } catch (error) {
      nextKey.fill(0);
      nextSalt.fill(0);
      throw error;
    }
    this.key.fill(0);
    this.salt.fill(0);
    this.key = nextKey;
    this.salt = nextSalt;
  }

  async exportBackup(destination) {
    this.requireUnlocked();
    if (typeof destination !== "string" || destination.length === 0) {
      throw new VaultError("INVALID_INPUT", "备份路径无效。");
    }
    if (path.resolve(destination) === path.resolve(this.filePath)) {
      throw new VaultError("INVALID_INPUT", "请选择其他位置保存备份。");
    }
    const raw = await readFileBounded(this.filePath);
    await atomicWrite(destination, raw);
  }

  async importBackup(source, password) {
    if (typeof source !== "string" || source.length === 0) {
      throw new VaultError("INVALID_INPUT", "备份文件无效。");
    }
    normalizeMasterPassword(password);
    const raw = await readFileBounded(source);
    const decrypted = await decryptEnvelope(raw, password);
    try {
      await atomicWrite(this.filePath, raw);
    } catch (error) {
      decrypted.key.fill(0);
      decrypted.salt.fill(0);
      throw error;
    }
    this.lock();
    this.key = decrypted.key;
    this.salt = decrypted.salt;
    this.vault = decrypted.vault;
    return this.listAccounts();
  }

  async reset() {
    this.lock();
    await fs.unlink(this.filePath).catch((error) => {
      if (!error || error.code !== "ENOENT") {
        throw new VaultError("IO_ERROR", "删除本地保险库失败。");
      }
    });
  }
}

module.exports = {
  VaultError,
  VaultStore,
  KDF,
};
