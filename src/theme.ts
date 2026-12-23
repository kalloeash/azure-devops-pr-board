/** Azure DevOps passes its colours, not whether they are light or dark. Light text means a dark theme. */
export function followTheme(): void {
  const root = document.documentElement;
  addEventListener("themeApplied", () => {
    const red = Number(getComputedStyle(root).color.match(/[\d.]+/)?.[0]);
    root.classList.toggle("dark", red > 127);
  });
}
