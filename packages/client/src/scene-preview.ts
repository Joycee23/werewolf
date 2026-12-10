// Dev-only harness to look at the village scene: /scene-preview.html?mode=DAY|DUSK|NIGHT|DEAD&howl=1
import { VillageScene } from './scene.js';
const params = new URLSearchParams(location.search);
const scene = new VillageScene(document.getElementById('c') as HTMLCanvasElement);
const mode = (params.get('mode') ?? 'NIGHT') as 'DAY' | 'DUSK' | 'NIGHT' | 'DEAD';
scene.set(mode, document.getElementById('fire'), params.get('howl') === '1');
(window as unknown as { scene: VillageScene }).scene = scene;
