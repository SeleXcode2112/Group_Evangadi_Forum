let currentTarget = null;
const listeners = new Set();

export function setAppMainTarget(element) {
  if (currentTarget === element) return;
  currentTarget = element;
  listeners.forEach((listener) => listener());
}

export function subscribeAppMainTarget(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAppMainTarget() {
  return currentTarget;
}
