// DOM helpers ported from the original inline script.
// `$` deliberately returns `any`: the original code assumes the element exists,
// and this module is a parity port, not a redesign.

export const $ = (selector: string): any => document.querySelector(selector);

export const E = (s: unknown): string =>
  String(s == null ? "" : s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

export const hx = (s: unknown): number =>
  parseInt(String(s).replace("#", ""), 16) || 0xf2b705;

export const U = (u: unknown): string =>
  /^(https:\/\/|mailto:)/.test(String(u)) ? String(u) : "#";

export function lightbox(src: string): void {
  const d = document.createElement("div");
  d.className = "lb";
  const i = document.createElement("img");
  i.src = src;
  d.append(i);
  d.onclick = () => d.remove();
  document.body.append(d);
}
