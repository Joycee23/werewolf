import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/cormorant-garamond/600.css';
import './style.css';
import { MAX_CHAT_LENGTH, ROOM_CODE_ALPHABET } from '@masoi/shared';
import type { ChatChannel, ClientMessage, ClientCommand, GameSettings, LivingView, LobbyView, PlayerView, ServerMessage } from '@masoi/shared';
import { glyph } from './art.js';
import { Connection, preferences } from './connection.js';
import type { Status } from './connection.js';
import { button, el, heading, panel, patchContent, placeholder } from './dom.js';
import { hostPanel, lobbyScreen } from './lobby.js';
import type { Confirm, Group, SettingsForm } from './lobby.js';
import { countdown, phases, screenFor, websocketAddress } from './model.js';
import { narrationLines, vietnameseVoice, VILLAGE_STORY } from './narration.js';
import { VillageScene } from './scene.js';
import { dawnContent, deadScreen, endScreen, table, voteKey } from './table.js';
import type { TableState } from './table.js';
import { VoiceManager } from './voice.js';
import { VoiceControls } from './voice-controls.js';

type OwnView = Exclude<PlayerView, { kind: 'HOST' }>;
type HostView = Extract<PlayerView, { kind: 'HOST' }>;
type Chat = Extract<ServerMessage, { type: 'CHAT' }>;
type Drawer = 'HOST' | ChatChannel;

const app = document.querySelector<HTMLDivElement>('#app')!;
const statusNode = el('span', { class: 'connection', role: 'status' });
const toolsNode = el('div', { class: 'toolbar-actions' });
const siteHeader = el('header', { class: 'site-header' },
  el('span', { class: 'brand' }, glyph('flame'), 'Ma Sói'), toolsNode, statusNode);
const notice = el('p', { class: 'toast', role: 'status', hidden: true });
const content = el('div', { class: 'content' });
const drawerBody = el('div', { class: 'dialog-body' });
const drawerTitle = el('h2', { id: 'drawer-title' });
const drawer = el('dialog', { class: 'drawer', 'aria-labelledby': 'drawer-title' },
  el('header', { class: 'dialog-header' }, drawerTitle,
    button('Đóng', () => drawer.close(), { class: 'quiet', autofocus: true })), drawerBody);
const modal = el('dialog', { class: 'modal', 'aria-labelledby': 'modal-title' });
app.append(siteHeader, content, notice, drawer, modal);
const scene = new VillageScene(document.querySelector<HTMLCanvasElement>('#village')!);
const speech = 'SpeechSynthesisUtterance' in window ? window.speechSynthesis : undefined;
let narrationEnabled = preferences.narration;

// The public server the installers connect to unless a player picks another one.
const HOSTED_SERVER = 'https://ma-soi-0lvt.onrender.com';
const defaultAddress = location.protocol === 'file:'
  ? (import.meta.env.MASOI_SERVER_URL?.trim() || HOSTED_SERVER || 'http://localhost:8787')
  : (import.meta.env.VITE_SERVER_URL || location.origin + (import.meta.env.DEV ? '/socket' : ''));
let name = preferences.name;
// An address saved by an older build that pointed at this machine gives way to the hosted server.
let address = preferences.address && !(HOSTED_SERVER && /^https?:\/\/localhost:8787\/?$/.test(preferences.address))
  ? preferences.address : defaultAddress;
let codeInput = '';
let connectionStatus: Status = 'OFFLINE';
let roomCode = '';
let playerId: string | undefined;
let lobby: LobbyView | undefined;
let own: OwnView | undefined;
let host: HostView | undefined;
let canRestart = false;
let gameId: string | undefined;
let settingsForm: SettingsForm | undefined;
let settingsBusy: 'roles' | 'settings' | undefined;
let presetSize: number | undefined;
let drawerKind: Drawer | undefined;
let modalKind: 'confirm' | 'dawn' | 'intro' | undefined;
let introPending = false;
let introTimer: number | undefined;
let renderId: number | undefined;
let noticeTimer: number | undefined;
let pendingDawn: string | undefined;
let lastRole = '';
let lastNight = '';
let lastRetries = 0;
const seenDawns = new Set<string>();
const seenVotes = new Set<string>();
const chatHistory = new Map<ChatChannel, Chat[]>();
const chatDraft = new Map<ChatChannel, string>();
const hostGroups = new Set<Group>(['basic']);
const voice = new VoiceManager((message) => connection.send(message), scheduleRender, () => voiceControls.updateIndicators());
const voiceControls = new VoiceControls(voice, content);
siteHeader.append(voiceControls.element);
const tableState: TableState = {
  roleOpen: true, roleRevealedAt: null, noiseShakes: false, newVotes: new Set(), drafts: new Map(),
  rerender: render, command, confirm,
};

const statusLabels: Record<Status, string> = {
  OFFLINE: 'Chưa kết nối', CONNECTING: 'Đang kết nối', ONLINE: 'Đã kết nối',
  RECONNECTING: 'Đang kết nối lại', COLD: 'Máy chủ đang khởi động, chờ khoảng 1 phút…',
};

function showStatus(value: Status): void {
  connectionStatus = value;
  statusNode.textContent = statusLabels[value];
  statusNode.dataset.status = value.toLowerCase();
  if (value !== 'ONLINE') {
    settingsBusy = undefined;
    voice.suspend();
  }
  scheduleRender();
}

const connection = new Connection(showStatus, receive);

function scheduleRender(): void {
  if (renderId === undefined) renderId = window.requestAnimationFrame(render);
}

function notify(message: string): void {
  notice.textContent = message;
  notice.hidden = own?.kind === 'DEAD_SCREEN';
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 6000);
}

function send(message: ClientMessage): void {
  if (!connection.send(message)) {
    notify(connectionStatus === 'COLD' ? statusLabels.COLD : 'Chưa kết nối với máy chủ. Vui lòng thử lại.');
    return;
  }
  if (message.type === 'UPDATE_SETTINGS' || message.type === 'SET_ROLES' || message.type === 'APPLY_PRESET') {
    settingsBusy = message.type === 'UPDATE_SETTINGS' ? 'settings' : 'roles';
    scheduleRender();
  }
}

function command(value: ClientCommand): void { send({ type: 'COMMAND', command: value }); }

function resetRoom(keepVoice = false): void {
  if (!keepVoice) voice.reset();
  introPending = false;
  if (narrationEnabled) speech?.cancel();
  closeDialog(drawer);
  closeDialog(modal);
  seenDawns.clear();
  seenVotes.clear();
  chatHistory.clear();
  chatDraft.clear();
  tableState.newVotes.clear();
  tableState.drafts.clear();
  tableState.roleRevealedAt = null;
  tableState.noiseShakes = false;
  settingsForm = undefined;
  settingsBusy = undefined;
  lastRole = '';
  lastNight = '';
  lastRetries = 0;
  pendingDawn = undefined;
  gameId = undefined;
  host = undefined;
  canRestart = false;
  own = undefined;
  lobby = undefined;
  presetSize = undefined;
}

function receive(message: ServerMessage): void {
  switch (message.type) {
    case 'SESSION':
      if (roomCode !== message.code || playerId !== message.playerId) resetRoom();
      playerId = message.playerId;
      roomCode = message.code;
      break;
    case 'LOBBY': {
      if (own) resetRoom(true);
      own = undefined;
      if (lobby?.seats.length !== message.view.seats.length) presetSize = undefined;
      lobby = message.view;
      if (lobby.hostId === playerId) {
        if (!settingsForm) settingsForm = { settings: lobby.settings, openGroups: new Set(['basic']), dirty: false };
        if (!settingsForm.dirty || settingsBusy === 'settings') {
          settingsForm.settings = structuredClone(lobby.settings);
          settingsForm.dirty = false;
        }
      } else settingsForm = undefined;
      settingsBusy = undefined;
      break;
    }
    case 'ROOM_LEFT':
      resetRoom();
      playerId = undefined;
      roomCode = '';
      notify(message.reason === 'KICKED' ? 'Bạn đã được mời ra khỏi phòng.'
        : message.reason === 'EXPIRED' ? 'Phòng đã hết hạn.' : 'Bạn đã rời phòng.');
      break;
    case 'REJECTED':
      settingsBusy = undefined;
      if (message.error === 'SESSION_INVALID') {
        resetRoom();
        playerId = undefined;
        roomCode = '';
      }
      notify(message.message);
      break;
    case 'CHAT': {
      if (own?.kind === 'DEAD_SCREEN') break;
      const log = chatHistory.get(message.channel) ?? [];
      chatHistory.set(message.channel, [...log.slice(-119), message]);
      if (message.channel === 'LOBBY' || drawerKind === message.channel) scheduleRender();
      return;
    }
    case 'VOICE_CHANNEL':
    case 'VOICE_SIGNAL':
    case 'VOICE_PEER_STATE':
      if (playerId && own?.kind !== 'DEAD_SCREEN') voice.handle(message, playerId);
      return;
    case 'VIEW':
      if (message.audience === 'HOST') {
        if (message.view.kind === 'HOST') host = message.view;
        break;
      }
      if (message.view.kind === 'HOST') break;
      if (!message.roomHost || message.view.kind !== 'PLAYER') host = undefined;
      lobby = undefined;
      settingsForm = undefined;
      canRestart = message.roomHost === true;
      if (message.view.kind !== 'DEAD_SCREEN' && message.view.gameId !== gameId) {
        const next = message.view;
        resetMatch(message.view.gameId);
        if (next.kind === 'PLAYER' && next.phase === 'NIGHT' && next.round === 1 && !storySeen(next.gameId)) {
          introPending = true;
        }
      }
      if (narrationEnabled) {
        if (message.view.kind === 'DEAD_SCREEN') speech?.cancel();
        else if (!introPending && modalKind !== 'intro') narrate(narrationLines(own, message.view));
      }
      if (message.view.kind === 'PLAYER') updateTable(message.view);
      else {
        closeDialog(drawer);
        closeDialog(modal);
        drawerBody.replaceChildren();
        modal.replaceChildren();
        pendingDawn = undefined;
        if (message.view.kind === 'DEAD_SCREEN') {
          voice.suspend();
          introPending = false;
          chatHistory.clear();
          chatDraft.clear();
          tableState.drafts.clear();
          notice.hidden = true;
        }
      }
      own = message.view;
      break;
  }
  scheduleRender();
}

function resetMatch(id: string): void {
  introPending = false;
  gameId = id;
  host = undefined;
  tableState.drafts.clear();
  tableState.newVotes.clear();
  seenDawns.clear();
  seenVotes.clear();
  chatHistory.clear();
  chatDraft.clear();
  closeDialog(drawer);
  closeDialog(modal);
  lastNight = '';
  lastRole = '';
  pendingDawn = undefined;
}

function storySeen(id: string, mark = false): boolean {
  try {
    const seen = sessionStorage.getItem('masoi:last-story') === id;
    if (mark) sessionStorage.setItem('masoi:last-story', id);
    return seen;
  } catch { return false; }
}

function updateTable(view: LivingView): void {
  const role = view.self.role + ':' + view.self.faction;
  if (role !== lastRole) {
    lastRole = role;
    tableState.roleOpen = true;
    tableState.roleRevealedAt = performance.now();
  }
  if (view.phase === 'NIGHT') {
    const night = view.gameId + ':' + view.round + (view.currentCall ? ':' + view.currentCall.callId : '');
    const retries = view.currentTask.kind === 'NIGHT' ? view.currentTask.noise?.retries ?? 0 : 0;
    if (lastNight !== night) {
      lastNight = night;
      lastRetries = retries;
      tableState.drafts.clear();
    }
    if (retries > lastRetries) tableState.noiseShakes = true;
    lastRetries = retries;
  } else {
    const report = view.reports.findLast((entry) => entry.period === 'NIGHT' && entry.round === view.round);
    if (report && !seenDawns.has(String(report.round))) {
      pendingDawn = String(report.round);
      seenDawns.add(pendingDawn);
    }
  }
  for (const vote of view.votes) {
    const key = voteKey(vote);
    if (!seenVotes.has(key)) tableState.newVotes.add(key);
    seenVotes.add(key);
  }
}

function narrate(lines: string[], onEnd?: () => void): void {
  if (!speech || lines.length === 0) return;
  speech.cancel();
  const voice = vietnameseVoice(speech.getVoices());
  for (const [index, line] of lines.entries()) {
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.lang = 'vi-VN';
    if (voice) utterance.voice = voice;
    if (onEnd && index === lines.length - 1) utterance.onend = onEnd;
    speech.speak(utterance);
  }
}

function toggleNarration(): void {
  narrationEnabled = !narrationEnabled;
  preferences.narration = narrationEnabled;
  if (!narrationEnabled) speech?.cancel();
  else if (own?.kind === 'PLAYER' && own.currentCall) narrate([own.currentCall.caption]);
  render();
}

function closeDialog(dialog: HTMLDialogElement): void {
  if (dialog.open) dialog.close();
}

drawer.addEventListener('close', () => { if (!drawer.open) drawerKind = undefined; });
modal.addEventListener('close', () => {
  if (modal.open) return;
  if (modalKind === 'intro') {
    clearTimeout(introTimer);
    if (narrationEnabled) {
      speech?.cancel();
      if (own?.kind === 'PLAYER' && own.phase === 'NIGHT' && own.currentCall) narrate([own.currentCall.caption]);
    }
  }
  modalKind = undefined;
  if (pendingDawn) scheduleRender();
});
for (const dialog of [drawer, modal]) {
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
}

function openModal(title: string, body: HTMLElement, actions: HTMLElement[], kind: NonNullable<typeof modalKind>): void {
  modal.replaceChildren(el('div', { class: 'modal-content' }, el('h2', { id: 'modal-title' }, title), body,
    el('div', { class: 'actions' }, ...actions)));
  modalKind = kind;
  modal.dataset.kind = kind;
  if (!modal.open) modal.showModal();
}

function showStory(id: string): void {
  introPending = false;
  storySeen(id, true);
  const finish = () => { if (gameId === id && modalKind === 'intro') modal.close(); };
  openModal('Làng Sương Mù', el('p', {}, VILLAGE_STORY.join(' ')),
    [button('Bỏ qua', finish, { class: 'quiet', autofocus: true })], 'intro');
  if (narrationEnabled) narrate(VILLAGE_STORY, finish);
  introTimer = window.setTimeout(finish, narrationEnabled && speech ? 18000 : 8500);
}

function confirm(title: string, message: string, action: string, accept: () => void, danger = false): void {
  openModal(title, el('p', {}, message), [button('Huỷ', () => modal.close(), { autofocus: true }),
    button(action, () => { modal.close(); accept(); }, { class: danger ? 'danger' : 'primary' })], 'confirm');
}

function availableChat(view: LivingView): ChatChannel | undefined {
  if (view.chatEnabled === false) return undefined;
  return view.phase !== 'NIGHT' ? 'DAY' : view.wolfTeammates !== undefined ? 'WOLF_PACK' : undefined;
}

const chatNames: Record<ChatChannel, string> = { DAY: 'Trò chuyện ban ngày', WOLF_PACK: 'Trò chuyện của bầy Sói', LOBBY: 'Trò chuyện phòng chờ' };
function chatPanel(channel: ChatChannel): HTMLElement {
  const log = chatHistory.get(channel) ?? [];
  const scroll = el('ol', { class: 'chat-log', 'data-chat': channel, 'aria-label': chatNames[channel] },
    ...log.map((item) => el('li', {}, el('strong', {}, item.name), el('p', {}, item.text))));
  const input = el('input', { name: 'chat', autocomplete: 'off', maxlength: MAX_CHAT_LENGTH, placeholder: 'Nhập tin nhắn',
    'aria-label': 'Tin nhắn', 'data-focus': 'chat:' + channel, value: chatDraft.get(channel) ?? '', required: true });
  input.oninput = (event) => chatDraft.set(channel, (event.currentTarget as HTMLInputElement).value);
  const form = el('form', { class: 'chat-form' }, input, el('button', { type: 'submit', class: 'primary' }, 'Gửi'));
  form.onsubmit = (event) => {
    event.preventDefault();
    const input = (event.currentTarget as HTMLFormElement).querySelector('input')!;
    const text = input.value.trim();
    if (!text) return;
    if (connection.send({ type: 'CHAT', text })) {
      input.value = '';
      chatDraft.delete(channel);
    } else notify('Chưa kết nối với máy chủ. Vui lòng thử lại.');
  };
  return el('div', { class: 'chat-content' }, scroll,
    !log.length && placeholder('Chưa có tin nhắn.'), form);
}

function readChatScroll(root: ParentNode): { channel: string; top: number; stick: boolean } | undefined {
  const log = root.querySelector<HTMLElement>('[data-chat]');
  if (!log) return undefined;
  return { channel: log.dataset.chat!, top: log.scrollTop, stick: log.scrollHeight - log.scrollTop - log.clientHeight < 28 };
}

function restoreChatScroll(root: ParentNode, saved: ReturnType<typeof readChatScroll>): void {
  const log = root.querySelector<HTMLElement>('[data-chat]');
  if (log) log.scrollTop = saved?.channel === log.dataset.chat && !saved?.stick ? saved!.top : log.scrollHeight;
}

function showDrawer(kind: Drawer): void {
  drawerKind = kind;
  renderDrawer();
  if (!drawer.open) drawer.showModal();
  restoreChatScroll(drawerBody, undefined);
  updateClocks();
}

function renderDrawer(): void {
  const kind = drawerKind;
  if (!kind) return;
  if (own?.kind !== 'PLAYER' || (kind === 'HOST' ? !host : availableChat(own) !== kind)) {
    closeDialog(drawer);
    drawerKind = undefined;
    return;
  }
  const saved = readChatScroll(drawerBody);
  drawerTitle.textContent = kind === 'HOST' ? 'Quản lý trận' : chatNames[kind];
  patchContent(drawerBody, kind === 'HOST' ? hostPanel({
    view: host!, selfId: playerId, phase: phases[host!.phase], send, confirm, openGroups: hostGroups,
  }) : chatPanel(kind));
  restoreChatScroll(drawerBody, saved);
}

async function copyCode(code: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(code);
    notify('Đã sao chép mã phòng.');
  } catch {
    const value = el('input', { value: code, readonly: true, 'aria-label': 'Mã phòng' });
    openModal('Sao chép mã phòng', value, [button('Đóng', () => modal.close())], 'confirm');
    value.focus();
    value.select();
    if (document.execCommand('copy')) {
      modal.close();
      notify('Đã sao chép mã phòng.');
    }
  }
}

function home(): HTMLElement {
  const nameInput = el('input', { name: 'name', value: name, maxlength: 60, autocomplete: 'nickname', required: true,
    placeholder: 'Tên hiển thị', 'data-focus': 'name' });
  const addressInput = el('input', { name: 'address', value: address, inputmode: 'url', autocomplete: 'url',
    spellcheck: 'false', placeholder: 'https://may-chu.example', 'data-focus': 'address' });
  const code = el('input', { name: 'room', value: codeInput, maxlength: 6, autocapitalize: 'characters', autocomplete: 'off',
    spellcheck: 'false', placeholder: 'Nhập 6 ký tự', 'data-focus': 'room-code', class: 'code-input' });
  nameInput.oninput = (event) => { name = (event.currentTarget as HTMLInputElement).value; };
  addressInput.oninput = (event) => { address = (event.currentTarget as HTMLInputElement).value; };
  code.oninput = (event) => {
    const input = event.currentTarget as HTMLInputElement;
    input.value = codeInput = input.value.toUpperCase();
  };
  const form = el('form', { class: 'home-form' },
    el('label', { class: 'field' }, 'Tên của bạn', nameInput),
    el('details', { class: 'server-choice', open: address !== defaultAddress },
      el('summary', {}, 'Máy chủ khác'),
      el('label', { class: 'field' }, 'Địa chỉ máy chủ', addressInput)),
    el('button', { type: 'submit', value: 'create', class: 'primary home-create', 'data-focus': 'create' }, 'Tạo phòng', glyph('arrow')),
    el('div', { class: 'join-form' }, el('label', { class: 'field' }, 'Mã phòng', code),
      el('button', { type: 'submit', value: 'join', 'data-focus': 'join' }, 'Vào phòng')));
  form.onsubmit = (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const cleanName = name.trim();
    const codeValue = codeInput.trim().toUpperCase();
    const join = (event.submitter as HTMLButtonElement | null)?.value === 'join';
    if (!cleanName) {
      notify('Hãy nhập tên của bạn.');
      form.querySelector<HTMLInputElement>('[name="name"]')?.focus();
      return;
    }
    const url = websocketAddress(address || defaultAddress);
    if (!url) {
      notify('Hãy nhập địa chỉ máy chủ hợp lệ.');
      form.querySelector<HTMLInputElement>('[name="address"]')?.focus();
      return;
    }
    if (join && !new RegExp('^[' + ROOM_CODE_ALPHABET + ']{6}$').test(codeValue)) {
      notify('Hãy nhập đúng mã phòng gồm 6 ký tự.');
      form.querySelector<HTMLInputElement>('[name="room"]')?.focus();
      return;
    }
    preferences.address = address.trim() || null;
    preferences.name = cleanName;
    connection.configure(url);
    connection.enter(join ? { type: 'JOIN_ROOM', name: cleanName, code: codeValue } : { type: 'CREATE_ROOM', name: cleanName });
  };
  code.onkeydown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const form = (event.currentTarget as HTMLInputElement).form!;
      form.requestSubmit(form.querySelector<HTMLButtonElement>('[value="join"]')!);
    }
  };
  return el('main', { class: 'home page' }, el('div', { class: 'home-intro' },
    el('h1', {}, 'Ma Sói'), el('p', {}, 'Tập hợp bạn bè quanh lửa trại. Khi đêm xuống, Ma Sói thức giấc.')),
    el('section', { class: 'home-entry panel' }, heading('Vào làng'), form));
}

function updateClocks(): void {
  const now = Date.now();
  for (const timer of app.querySelectorAll<HTMLElement>('[data-deadline]')) {
    const remaining = countdown(Number(timer.dataset.deadline), now);
    if (timer.textContent !== remaining) timer.textContent = remaining;
  }
}
window.setInterval(updateClocks, 200);

function render(): void {
  if (renderId !== undefined) window.cancelAnimationFrame(renderId);
  renderId = undefined;
  const screen = screenFor(lobby, own);
  const kind = screen.kind;
  const dead = kind === 'DEAD';
  siteHeader.hidden = dead;
  document.body.classList.toggle('is-dead', dead);
  document.body.classList.toggle('is-online-night', kind === 'TABLE' && screen.night && screen.view.playMode === 'ONLINE');
  document.body.dataset.screen = kind.toLowerCase();
  const chat = kind === 'TABLE' ? availableChat(screen.view) : undefined;
  const online = (kind === 'TABLE' && screen.view.playMode === 'ONLINE')
    || (kind === 'LOBBY' && screen.view.settings.playMode === 'ONLINE');
  patchContent(toolsNode, el('div', { class: 'toolbar-links' },
    (online || kind === 'LOBBY') && speech
      ? button(glyph(narrationEnabled ? 'speaker' : 'speaker-off'), toggleNarration, {
        class: 'voice-toggle', 'data-focus': 'narration', 'aria-label': 'Giọng quản trò',
        'aria-pressed': String(narrationEnabled), title: narrationEnabled ? 'Tắt giọng quản trò' : 'Bật giọng quản trò',
      }) : null,
    chat ? button('Trò chuyện', () => showDrawer(chat), { class: 'quiet', 'data-focus': 'chat-drawer' }) : null,
    kind === 'TABLE' && host ? button('Quản lý trận', () => showDrawer('HOST'), { class: 'quiet', 'data-focus': 'host-drawer' }) : null));
  const oldScroll = readChatScroll(content);
  const ringScroll = content.querySelector('.ring-scroll')?.scrollLeft ?? 0;
  let page: HTMLElement;
  switch (kind) {
    case 'HOME': page = home(); break;
    case 'LOBBY': page = lobbyScreen({
      view: screen.view, playerId, send, confirm, notify, settingsForm, rerender: render, chat: panel(chatNames.LOBBY, chatPanel('LOBBY')),
      copy: copyCode, busy: settingsBusy !== undefined, presetSize, setPresetSize: (count) => { presetSize = count; render(); },
      onSettingsSave: (settings: GameSettings) => send({ type: 'UPDATE_SETTINGS', settings }),
    }); break;
    case 'TABLE': page = table(screen.view, screen.seats, tableState); break;
    case 'DEAD': page = deadScreen(screen.shot, command); break;
    case 'END': page = endScreen(screen.view, canRestart, (toLobby) => send({ type: 'RESTART_GAME', toLobby })); break;
  }
  const previous = content.firstElementChild?.className;
  page.dataset.key = kind;
  page.querySelector('h1,h2')?.setAttribute('tabindex', '-1');
  patchContent(content, page);
  if (previous !== page.className) {
    window.scrollTo(0, 0);
    if (previous !== undefined) {
      const main = content.querySelector<HTMLElement>('h1,h2');
      if (!drawer.open && !modal.open) main?.focus({ preventScroll: true });
    }
  }
  const ring = content.querySelector('.ring-scroll');
  if (ring) ring.scrollLeft = ringScroll;
  restoreChatScroll(content, oldScroll);
  renderDrawer();
  updateClocks();
  const night = kind === 'TABLE' && screen.night;
  voiceControls.render({ visible: !!playerId && kind !== 'HOME' && !dead, night,
    enabled: kind !== 'LOBBY' || screen.view.settings.voiceEnabled, self: playerId,
    seats: kind === 'TABLE' || kind === 'LOBBY' ? screen.view.seats : kind === 'END' ? screen.view.roles : [] });
  scene.set(dead ? 'DEAD' : kind === 'HOME' || kind === 'LOBBY' ? 'DUSK' : night ? 'NIGHT' : 'DAY',
    content.querySelector<HTMLElement>('.fire-anchor'),
    kind === 'TABLE' && screen.view.playMode === 'ONLINE' && screen.view.currentCall?.role === 'WEREWOLF');
  if (kind === 'TABLE' && introPending) showStory(screen.view.gameId);
  if (kind === 'TABLE' && pendingDawn && !modalKind) {
    const report = screen.view.reports.find((entry) => entry.period === 'NIGHT' && String(entry.round) === pendingDawn);
    pendingDawn = undefined;
    if (report) openModal('Bình minh · Vòng ' + report.round, dawnContent(report, screen.seats),
      [button('Tiếp tục', () => modal.close(), { class: 'primary', autofocus: true })], 'dawn');
  }
  tableState.noiseShakes = false;
  tableState.newVotes.clear();
}

showStatus('OFFLINE');
const initialUrl = websocketAddress(address);
if (initialUrl) connection.configure(initialUrl);
render();
