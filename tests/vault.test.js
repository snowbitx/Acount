"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { VaultStore } = require("../src/main/vault");

const MASTER = "correct-horse-battery";

async function tempVault(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "acount-test-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return new VaultStore(path.join(directory, "vault.json"));
}

const SAMPLE = {
  name: "GitHub",
  username: "snowbitx",
  password: "super-secret-value-42",
  website: "https://github.com",
  notes: "personal account",
};

test("creates an encrypted vault without plaintext on disk", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  await store.createAccount(SAMPLE);

  const raw = await fs.readFile(store.filePath, "utf8");
  assert.equal(raw.includes(SAMPLE.name), false);
  assert.equal(raw.includes(SAMPLE.username), false);
  assert.equal(raw.includes(SAMPLE.password), false);
  assert.equal(raw.includes(SAMPLE.notes), false);
  assert.equal(raw.includes(MASTER), false);
  assert.equal(store.isUnlocked(), true);
});

test("unlocks, searches and persists accounts across instances", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  await store.createAccount(SAMPLE);
  await store.createAccount({ name: "邮箱", username: "me@example.com", password: "mail-pass" });
  store.lock();

  const reopened = new VaultStore(store.filePath);
  await reopened.unlock(MASTER);
  const all = reopened.listAccounts();
  assert.equal(all.length, 2);
  assert.equal(all.some((item) => item.password), false);
  assert.equal(all.every((item) => Array.isArray(item.environments)), true);
  assert.equal(all.some((item) => item.environments.some((environment) => environment.password)), true);
  assert.equal(reopened.listAccounts("github").length, 1);
  const github = reopened.getAccount(all.find((item) => item.name === "GitHub").id);
  assert.equal(github.environments[0].label, "默认环境");
  assert.equal(github.environments[0].password, SAMPLE.password);
});

test("rejects a wrong master password", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  store.lock();
  await assert.rejects(
    () => store.unlock("wrong-password"),
    (error) => error.code === "INVALID_PASSWORD",
  );
});

test("detects ciphertext tampering", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  await store.createAccount(SAMPLE);
  store.lock();

  const envelope = JSON.parse(await fs.readFile(store.filePath, "utf8"));
  const bytes = Buffer.from(envelope.cipher.data, "base64");
  bytes[0] ^= 0xff;
  envelope.cipher.data = bytes.toString("base64");
  await fs.writeFile(store.filePath, JSON.stringify(envelope));

  await assert.rejects(
    () => store.unlock(MASTER),
    (error) => error.code === "INVALID_PASSWORD",
  );
});

test("updates and deletes accounts", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  const list = await store.createAccount(SAMPLE);
  const id = list[0].id;
  const updated = await store.updateAccount(id, { ...SAMPLE, username: "new-name" });
  assert.equal(updated[0].username, "new-name");
  const afterDelete = await store.deleteAccount(id);
  assert.equal(afterDelete.length, 0);
});

test("changes the master password without losing data", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  await store.createAccount(SAMPLE);
  await store.changePassword(MASTER, "new-master-password");
  store.lock();

  await assert.rejects(
    () => store.unlock(MASTER),
    (error) => error.code === "INVALID_PASSWORD",
  );
  await store.unlock("new-master-password");
  assert.equal(store.listAccounts().length, 1);
});

test("exports and imports an encrypted backup", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  await store.createAccount(SAMPLE);
  const backupPath = path.join(path.dirname(store.filePath), "backup.acvault");
  await store.exportBackup(backupPath);
  store.lock();

  const restored = new VaultStore(path.join(path.dirname(store.filePath), "restored.json"));
  await assert.rejects(
    () => restored.importBackup(backupPath, "incorrect-password"),
    (error) => error.code === "INVALID_PASSWORD",
  );
  const accounts = await restored.importBackup(backupPath, MASTER);
  assert.equal(accounts.length, 1);
  assert.equal(restored.getAccount(accounts[0].id).environments[0].password, SAMPLE.password);
});

test("supports multiple environments with separate credentials", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  const environments = [
    { label: "开发环境", username: "dev-user", password: "dev-password", website: "https://dev.bank.test" },
    { label: "测试环境", username: "test-user", password: "test-password", website: "https://test.bank.test" },
    { label: "生产环境", username: "prod-user", password: "prod-password", website: "https://bank.example" },
  ];
  const list = await store.createAccount({
    name: "企业网银",
    environments,
    notes: "不同环境使用不同账号",
  });
  assert.equal(list[0].environmentCount, 3);
  assert.equal(
    list[0].environments.find((item) => item.label === "生产环境").password,
    "prod-password",
  );

  const account = store.getAccount(list[0].id);
  assert.deepEqual(
    account.environments.map(({ label, username, password }) => [label, username, password]),
    environments.map(({ label, username, password }) => [label, username, password]),
  );
  assert.equal(store.listAccounts("测试环境").length, 1);
  assert.equal(store.listAccounts("prod-user").length, 1);

  const updatedEnvironments = account.environments.map((environment) =>
    environment.label === "生产环境" ? { ...environment, password: "new-prod-password" } : environment,
  );
  await store.updateAccount(account.id, {
    name: account.name,
    environments: updatedEnvironments,
    notes: account.notes,
  });
  store.lock();

  const reopened = new VaultStore(store.filePath);
  await reopened.unlock(MASTER);
  const saved = reopened.getAccount(account.id);
  assert.equal(saved.environments.length, 3);
  assert.equal(saved.environments.find((item) => item.label === "生产环境").password, "new-prod-password");
  assert.equal(saved.environments.find((item) => item.label === "开发环境").password, "dev-password");

  await assert.rejects(
    () =>
      reopened.createAccount({
        name: "重复环境",
        environments: [
          { label: "生产环境", username: "a", password: "a" },
          { label: "生产环境", username: "b", password: "b" },
        ],
      }),
    (error) => error.code === "INVALID_INPUT",
  );
});

test("reorders accounts and persists the custom order", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  await store.createAccount({ name: "账号 A", username: "a", password: "a-pass" });
  await store.createAccount({ name: "账号 B", username: "b", password: "b-pass" });
  await store.createAccount({ name: "账号 C", username: "c", password: "c-pass" });

  const created = store.listAccounts();
  assert.deepEqual(
    created.map((account) => account.name),
    ["账号 C", "账号 B", "账号 A"],
  );
  const byName = Object.fromEntries(created.map((account) => [account.name, account.id]));
  const orderedIds = [byName["账号 A"], byName["账号 C"], byName["账号 B"]];
  const reordered = await store.reorderAccounts(orderedIds);
  assert.deepEqual(
    reordered.map((account) => account.name),
    ["账号 A", "账号 C", "账号 B"],
  );
  await assert.rejects(
    () => store.reorderAccounts([byName["账号 A"], byName["账号 A"], byName["账号 B"]]),
    (error) => error.code === "INVALID_INPUT",
  );

  store.lock();
  const reopened = new VaultStore(store.filePath);
  await reopened.unlock(MASTER);
  assert.deepEqual(
    reopened.listAccounts().map((account) => account.name),
    ["账号 A", "账号 C", "账号 B"],
  );
});

test("manages encrypted website links", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  let websites = await store.createWebsite({
    title: "企业网银",
    url: "bank.example",
    purpose: "日常转账与查询",
  });
  assert.equal(websites.length, 1);
  assert.equal(websites[0].url, "https://bank.example/");
  assert.equal(websites[0].purpose, "日常转账与查询");

  const raw = await fs.readFile(store.filePath, "utf8");
  assert.equal(raw.includes("企业网银"), false);
  assert.equal(raw.includes("bank.example"), false);
  assert.equal(raw.includes("日常转账与查询"), false);

  websites = await store.updateWebsite(websites[0].id, {
    title: "企业网银系统",
    url: "https://bank.example/login",
    purpose: "生产环境登录入口",
  });
  assert.equal(websites[0].title, "企业网银系统");
  assert.equal(websites[0].url, "https://bank.example/login");
  assert.equal(websites[0].purpose, "生产环境登录入口");

  await assert.rejects(
    () => store.createWebsite({ title: "非法协议", url: "javascript:alert(1)", purpose: "" }),
    (error) => error.code === "INVALID_INPUT",
  );
  await assert.rejects(
    () => store.createWebsite({ title: "无效链接", url: "http://", purpose: "" }),
    (error) => error.code === "INVALID_INPUT",
  );

  websites = await store.deleteWebsite(websites[0].id);
  assert.equal(websites.length, 0);
});

test("unlocks with a device session key and rejects an invalid key", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  await store.createAccount(SAMPLE);
  const sessionKey = store.getSessionKey();
  store.lock();

  const badKey = Buffer.alloc(32, 7);
  await assert.rejects(
    () => store.unlockWithSessionKey(badKey),
    (error) => error.code === "INVALID_PASSWORD",
  );
  assert.equal(badKey.every((byte) => byte === 0), true);

  await store.unlockWithSessionKey(sessionKey);
  assert.equal(store.listAccounts().length, 1);
  sessionKey.fill(0);
});

test("validates account fields", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  await assert.rejects(
    () => store.createAccount({ name: "  " }),
    (error) => error.code === "INVALID_INPUT",
  );
  await assert.rejects(
    () => store.changePassword("bad", "another-password"),
    (error) => error.code === "WEAK_PASSWORD",
  );
});

test("supports password-only credentials, groups, and subset reordering", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);

  await store.createAccount({
    name: "仅密码账号",
    group: "个人",
    environments: [{ label: "", username: "", password: "only-pass-1", website: "" }],
  });
  await store.createAccount({
    name: "工作账号",
    group: "工作",
    environments: [{ label: "", username: "work-user", password: "work-pass", website: "" }],
  });
  await store.createAccount({
    name: "无分组账号",
    environments: [{ label: "测试环境", username: "", password: "ungrouped-pass", website: "https://test.example" }],
  });

  const groups = store.listGroups();
  assert.deepEqual(
    [...groups].sort((a, b) => a.name.localeCompare(b.name, "zh-CN")),
    [{ name: "个人", count: 1 }, { name: "工作", count: 1 }],
  );
  assert.equal(store.listAccounts("个人").length, 1);
  assert.equal(store.listAccounts("only-pass-1").length, 0);

  const before = store.listAccounts();
  const groupA = before.find((item) => item.name === "仅密码账号");
  const groupC = before.find((item) => item.name === "无分组账号");
  assert.equal(groupA.group, "个人");
  assert.equal(groupA.environments[0].label, "");
  assert.equal(groupC.group, "");

  const reordered = await store.reorderAccounts([groupC.id, groupA.id]);
  assert.deepEqual(
    reordered.map((item) => item.name),
    ["无分组账号", "工作账号", "仅密码账号"],
  );
  await assert.rejects(
    () => store.reorderAccounts([]),
    (error) => error.code === "INVALID_INPUT",
  );

  await store.createGroup("银行");
  const renamed = await store.renameGroup("个人", "私人");
  assert.deepEqual(
    renamed.groups.map((item) => item.name).sort((a, b) => a.localeCompare(b, "zh-CN")),
    ["工作", "私人", "银行"],
  );
  const afterDeleteGroup = await store.deleteGroup("银行");
  assert.equal(afterDeleteGroup.groups.some((item) => item.name === "银行"), false);
  assert.equal(afterDeleteGroup.accounts.find((item) => item.name === "仅密码账号").group, "私人");

  store.lock();
  const reopened = new VaultStore(store.filePath);
  await reopened.unlock(MASTER);
  assert.equal(reopened.getAccount(groupA.id).group, "私人");
  assert.equal(reopened.getAccount(groupA.id).environments[0].password, "only-pass-1");
  assert.deepEqual(
    reopened.listAccounts().map((item) => item.name),
    ["无分组账号", "工作账号", "仅密码账号"],
  );
});

test("stores encrypted todos with priorities, due dates, completion and ordering", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  await store.createAccount(SAMPLE);

  let todos = await store.createTodo({ title: "整理周报", priority: "high", dueDate: "2026-12-25", notes: "周五前发出去" });
  assert.equal(todos.length, 1);
  assert.equal(todos[0].completed, false);
  assert.equal(todos[0].priority, "high");
  todos = await store.createTodo({ title: "回复客户邮件" });
  assert.equal(todos[0].title, "回复客户邮件");
  assert.equal(todos[0].priority, "medium");
  todos = await store.createTodo({ title: "预约会议室", priority: "low", dueDate: "" });
  assert.equal(todos.length, 3);

  const raw = await fs.readFile(store.filePath, "utf8");
  assert.equal(raw.includes("整理周报"), false);
  assert.equal(raw.includes("周五前发出去"), false);
  assert.equal(raw.includes("回复客户邮件"), false);

  const firstId = todos[2].id;
  todos = await store.toggleTodo(firstId);
  const toggled = todos.find((todo) => todo.id === firstId);
  assert.equal(toggled.completed, true);
  assert.ok(toggled.completedAt);
  // Account data is preserved when mutating todos.
  assert.equal(store.listAccounts().length, 1);

  todos = await store.updateTodo(todos[0].id, {
    title: "回复客户重要邮件",
    priority: "high",
    dueDate: "2026-12-24",
    notes: "附带报价单",
  });
  assert.equal(todos[0].title, "回复客户重要邮件");

  const activeIds = store
    .listTodos()
    .filter((todo) => !todo.completed)
    .map((todo) => todo.id)
    .reverse();
  todos = await store.reorderTodos(activeIds);
  assert.deepEqual(
    todos.filter((todo) => !todo.completed).map((todo) => todo.id),
    activeIds,
  );

  store.lock();
  const reopened = new VaultStore(store.filePath);
  await reopened.unlock(MASTER);
  assert.equal(reopened.listTodos().length, 3);
  assert.equal(reopened.listTodos().filter((todo) => todo.completed).length, 1);

  todos = await reopened.clearCompletedTodos();
  assert.equal(todos.length, 2);
  assert.equal(todos.every((todo) => !todo.completed), true);
  todos = await reopened.deleteTodo(todos[0].id);
  assert.equal(todos.length, 1);

  await assert.rejects(
    () => reopened.createTodo({ title: "", priority: "medium" }),
    (error) => error.code === "INVALID_INPUT",
  );
  await assert.rejects(
    () => reopened.createTodo({ title: "错误日期", dueDate: "2026-02-30" }),
    (error) => error.code === "INVALID_INPUT",
  );
  await assert.rejects(
    () => reopened.createTodo({ title: "错误优先级", priority: "urgent" }),
    (error) => error.code === "INVALID_INPUT",
  );
});

test("stores encrypted memos with pinning, search and persistence", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  const secretContent = "会议纪要：下周三前完成发布，暗号 memo-secret-7788";
  await store.createMemo({ title: "发布计划", content: secretContent, pinned: true });
  await store.createMemo({ title: "", content: "无标题备忘草稿" });

  const raw = await fs.readFile(store.filePath, "utf8");
  assert.equal(raw.includes(secretContent), false);
  assert.equal(raw.includes("发布计划"), false);

  store.lock();
  const reopened = new VaultStore(store.filePath);
  await reopened.unlock(MASTER);
  assert.equal(reopened.listMemos().length, 2);
  assert.equal(reopened.listMemos()[0].pinned, true);
  assert.equal(reopened.listMemos("memo-secret-7788").length, 1);
  assert.equal(reopened.listMemos("不存在的词").length, 0);

  const createdId = reopened.listMemos()[1].id;
  const updated = await reopened.updateMemo(createdId, { content: "更新后的正文", pinned: true });
  assert.equal(updated[0].content, "更新后的正文");
  assert.equal(updated[0].pinned, true);

  const afterDelete = await reopened.deleteMemo(createdId);
  assert.equal(afterDelete.length, 1);
  await assert.rejects(
    () => reopened.createMemo({ title: "", content: "   " }),
    (error) => error.code === "INVALID_INPUT",
  );
  reopened.lock();
  assert.throws(() => reopened.listMemos(), (error) => error.code === "LOCKED");
});

test("stores encrypted config entries and supports lookup and update", async (t) => {
  const store = await tempVault(t);
  await store.create(MASTER);
  await store.createConfig({
    key: "前端源",
    value: "https://registry.npmmirror.com",
    note: "npm 国内镜像源",
  });
  await store.createConfig({ key: "CDN 域名", value: "https://cdn.example.com" });

  const raw = await fs.readFile(store.filePath, "utf8");
  assert.equal(raw.includes("registry.npmmirror.com"), false);
  assert.equal(raw.includes("前端源"), false);

  store.lock();
  const reopened = new VaultStore(store.filePath);
  await reopened.unlock(MASTER);
  assert.equal(reopened.listConfigs().length, 2);
  assert.equal(reopened.listConfigs("前端源")[0].value, "https://registry.npmmirror.com");
  assert.equal(reopened.listConfigs("npmmirror").length, 1);

  const target = reopened.listConfigs("前端源")[0];
  const updated = await reopened.updateConfig(target.id, { pinned: true });
  assert.equal(updated[0].id, target.id);
  assert.equal(updated[0].pinned, true);

  await assert.rejects(
    () => reopened.createConfig({ key: "", value: "x" }),
    (error) => error.code === "INVALID_INPUT",
  );
  const remaining = await reopened.deleteConfig(target.id);
  assert.equal(remaining.length, 1);
});
