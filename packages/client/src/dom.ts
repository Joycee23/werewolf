type Child = Node | string | false | null | undefined;
type Attributes = Record<string, string | number | boolean | undefined>;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, attrs: Attributes = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [field, value] of Object.entries(attrs)) {
    if (value === true) node.setAttribute(field, '');
    else if (value !== false && value !== undefined) node.setAttribute(field, String(value));
  }
  for (const child of children) {
    if (child || child === '') node.append(child);
  }
  return node;
}

export function button(label: Child, onClick: () => void, attrs: Attributes = {}): HTMLButtonElement {
  const node = el('button', { type: 'button', ...attrs }, label);
  node.addEventListener('click', onClick);
  return node;
}

export function heading(text: string): HTMLHeadingElement { return el('h2', {}, text); }

export function panel(title: string, ...children: Child[]): HTMLElement {
  return el('section', { class: 'panel' }, heading(title), ...children);
}

export function placeholder(text: string): HTMLElement { return el('p', { class: 'muted' }, text); }

export function clock(deadline: number | null): HTMLElement | undefined {
  if (deadline === null) return;
  return el('time', { 'data-deadline': deadline, 'aria-label': 'Thời gian còn lại' });
}

export function selectField(
  label: string, current: string, options: readonly (readonly [string, string])[],
  change: (value: string) => void, disabled = false,
): HTMLLabelElement {
  const select = el('select', { 'data-focus': label, disabled },
    ...options.map(([value, name]) => el('option', { value, selected: value === current }, name)));
  select.addEventListener('change', () => change(select.value));
  return el('label', { class: 'field' }, label, select);
}

export function toggle(label: string, checked: boolean, change: (value: boolean) => void, disabled = false) {
  const input = el('input', { type: 'checkbox', checked, disabled, 'data-focus': label });
  input.addEventListener('change', () => change(input.checked));
  return el('label', { class: 'check' }, input, label);
}

export function replaceKeepingFocus(root: HTMLElement, content: Node): void {
  const active = document.activeElement;
  const key = active instanceof HTMLElement && root.contains(active) ? active.dataset.focus : undefined;
  const selection = active instanceof HTMLInputElement && active.selectionStart !== null
    ? [active.selectionStart, active.selectionEnd ?? active.selectionStart] as const : undefined;
  root.replaceChildren(content);
  if (key) {
    const next = root.querySelector<HTMLElement>('[data-focus="' + CSS.escape(key) + '"]');
    next?.focus({ preventScroll: true });
    if (selection && next instanceof HTMLInputElement && next.selectionStart !== null) next.setSelectionRange(...selection);
  }
}
