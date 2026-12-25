type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/** Crea elementos: el('button.clase', { onclick, title }, hijos...). */
export function el<K extends keyof HTMLElementTagNameMap>(spec: K | `${K}.${string}`, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const [tag, ...cls] = spec.split('.');
  const e = document.createElement(tag) as HTMLElementTagNameMap[K];
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('aria-')) { if (v !== undefined) e.setAttribute(k, String(v)); continue; }
    if (v === undefined || v === false) continue;
    if (k === 'html') e.innerHTML = v as string;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') e.setAttribute('style', v as string);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) e.append(c);
  return e;
}
export const setText = (e: Element, t: string): void => { if (e.textContent !== t) e.textContent = t; };
export const fmtTime = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
