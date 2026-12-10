// Dev-only gallery: /figures-preview.html
import { ROLE_IDS } from '@masoi/shared';
import { rolePortrait, villagerFigure } from './figures.js';
import { roleName } from './model.js';
const g = document.getElementById('g')!;
for (const role of ROLE_IDS) {
  const f = document.createElement('figure');
  f.append(rolePortrait(role), Object.assign(document.createElement('figcaption'), { textContent: roleName(role) }));
  g.append(f);
}
const s = document.getElementById('s')!;
for (let i = 0; i < 12; i++) s.append(villagerFigure(i));
