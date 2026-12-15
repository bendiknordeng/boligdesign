/** Holder styr på hvilke taster som er nede (ignorerer når man skriver i felt). */
export const pressed = new Set<string>();
if (typeof window !== "undefined") {
  window.addEventListener("keydown", (e) => {
    if ((e.target as HTMLElement)?.closest?.("input, textarea, select, dialog") || e.metaKey || e.ctrlKey) return;
    pressed.add(e.key.toLowerCase());
    if (e.key.startsWith("Arrow")) e.preventDefault();
  });
  window.addEventListener("keyup", (e) => pressed.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => pressed.clear());
}
