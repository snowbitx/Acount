"use strict";

function shouldRunIdleTimer({ unlocked, preferences }) {
  return Boolean(unlocked) && preferences?.idleAutoLock === true;
}

function shouldLockForPowerEvent(eventName, preferences) {
  if (eventName !== "lock-screen" && eventName !== "suspend") {
    return false;
  }
  return preferences?.lockOnSystemLock === true;
}

function shouldAutoResumeUnlock(reason, security) {
  if (reason !== "idle" && reason !== "system-lock" && reason !== "suspend") {
    return false;
  }
  return Boolean(
    security &&
      security.requirePassword === false &&
      security.autoUnlockReady,
  );
}

module.exports = {
  shouldRunIdleTimer,
  shouldLockForPowerEvent,
  shouldAutoResumeUnlock,
};
