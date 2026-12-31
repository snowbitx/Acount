"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  shouldRunIdleTimer,
  shouldLockForPowerEvent,
  shouldAutoResumeUnlock,
} = require("../src/main/security-policy");

test("idle timer only runs when idleAutoLock is explicitly enabled", () => {
  assert.equal(shouldRunIdleTimer({ unlocked: true, preferences: {} }), false);
  assert.equal(
    shouldRunIdleTimer({ unlocked: true, preferences: { idleAutoLock: false } }),
    false,
  );
  assert.equal(
    shouldRunIdleTimer({ unlocked: true, preferences: { idleAutoLock: true } }),
    true,
  );
  assert.equal(
    shouldRunIdleTimer({ unlocked: false, preferences: { idleAutoLock: true } }),
    false,
  );
});

test("system lock and suspend only lock when lockOnSystemLock is enabled", () => {
  assert.equal(shouldLockForPowerEvent("lock-screen", {}), false);
  assert.equal(shouldLockForPowerEvent("suspend", {}), false);
  assert.equal(
    shouldLockForPowerEvent("lock-screen", { lockOnSystemLock: true }),
    true,
  );
  assert.equal(
    shouldLockForPowerEvent("suspend", { lockOnSystemLock: true }),
    true,
  );
  assert.equal(shouldLockForPowerEvent("resume", { lockOnSystemLock: true }), false);
});

test("auto resume unlock only runs for non-manual reasons with auto unlock ready", () => {
  const security = { requirePassword: false, autoUnlockReady: true };
  assert.equal(shouldAutoResumeUnlock("idle", security), true);
  assert.equal(shouldAutoResumeUnlock("system-lock", security), true);
  assert.equal(shouldAutoResumeUnlock("suspend", security), true);
  assert.equal(shouldAutoResumeUnlock("manual", security), false);
  assert.equal(
    shouldAutoResumeUnlock("idle", { requirePassword: true, autoUnlockReady: true }),
    false,
  );
});
