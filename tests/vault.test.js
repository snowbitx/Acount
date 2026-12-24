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
  assert.equal(reopened.listAccounts("github").length, 1);
  assert.equal(reopened.getAccount(all.find((item) => item.name === "GitHub").id).password, SAMPLE.password);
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
  assert.equal(restored.getAccount(accounts[0].id).password, SAMPLE.password);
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
