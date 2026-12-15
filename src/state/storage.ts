/** Hent tidligere innstillinger én gang når brukeren åpner Boligdesign etter navnebyttet. */
export function readSetting(storage: Storage, key: string) {
  const value = storage.getItem(key);
  if (value !== null) return value;
  const previous = storage.getItem(key.replace(/^boligdesign:/, "drommebolig:"));
  if (previous !== null) storage.setItem(key, previous);
  return previous;
}
