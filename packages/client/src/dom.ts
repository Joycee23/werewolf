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
  node.onclick = onClick;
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
  select.onchange = (event) => change((event.currentTarget as HTMLSelectElement).value);
  return el('label', { class: 'field' }, label, select);
}

export function toggle(label: string, checked: boolean, change: (value: boolean) => void, disabled = false) {
  const input = el('input', { type: 'checkbox', checked, disabled, 'data-focus': label });
  input.onchange = (event) => change((event.currentTarget as HTMLInputElement).checked);
  return el('label', { class: 'check' }, input, label);
}

// Render functions use these event properties so a retained element gets the
// latest view's callback without losing focus or an in-progress click.
const eventProperties = ['onclick', 'onchange', 'oninput', 'onsubmit', 'onkeydown',
  'ondragstart', 'ondragover', 'ondrop'] as const;

function key(node: Node): string | null {
  return node instanceof Element ? node.getAttribute('data-key') ?? node.getAttribute('data-focus') : null;
}

function sameElement(current: Node, next: Node): boolean {
  return current.nodeName === next.nodeName && key(current) === key(next);
}

function patchChildren(parent: Element, desired: Node[]): void {
  const remaining = [...parent.childNodes];
  const pairs = desired.map((next) => {
    const index = remaining.findIndex((node) => sameElement(node, next));
    return { next, current: index < 0 ? undefined : remaining.splice(index, 1)[0] };
  });
  for (const old of remaining) old.remove();
  let cursor = parent.firstChild;
  for (const { next, current } of pairs) {
    if (!current) {
      parent.insertBefore(next, cursor);
      continue;
    }
    if (current !== cursor) parent.insertBefore(current, cursor);
    patchNode(current, next);
    cursor = current.nextSibling;
  }
}

function patchNode(current: Node, next: Node): void {
  if (!(current instanceof Element) || !(next instanceof Element)) {
    if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
    return;
  }
  for (const attr of current.getAttributeNames()) {
    if (!next.hasAttribute(attr)) current.removeAttribute(attr);
  }
  for (const { name, value } of next.attributes) {
    if (current.getAttribute(name) !== value) current.setAttribute(name, value);
  }
  if (current instanceof HTMLElement && next instanceof HTMLElement) {
    for (const property of eventProperties) Reflect.set(current, property, next[property]);
    if (current instanceof HTMLInputElement && next instanceof HTMLInputElement) {
      if ((next.type === 'checkbox' || next.type === 'radio') && current.checked !== next.checked) current.checked = next.checked;
      if (current.value !== next.value) current.value = next.value;
    }
  }
  const selected = next instanceof HTMLSelectElement ? next.value : undefined;
  if (!next.hasAttribute('data-deadline')) patchChildren(current, [...next.childNodes]);
  if (current instanceof HTMLSelectElement && selected !== undefined && current.value !== selected) current.value = selected;
}

export function patchContent(root: HTMLElement, content: HTMLElement): void {
  patchChildren(root, [content]);
}
