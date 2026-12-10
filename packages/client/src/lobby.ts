import { villagerFigure } from './figures.js';
import { balanceScore, defaultSettings, MAX_ROOM_PLAYERS, PLAY_MODE_LABELS, ROLE_CATALOGUE, ROLE_IDS,
  roleCounts, V30_VOTING_DURATIONS } from '@masoi/shared';
import type { ClientMessage, GameSettings, LobbyView, PlayMode, RoleId } from '@masoi/shared';
import { emblem, glyph } from './art.js';
import { button, clock, el, heading, panel, placeholder, selectField, toggle } from './dom.js';
import { balanceLabel, roleName } from './model.js';

export type Send = (message: ClientMessage) => void;
export type Confirm = (title: string, message: string, action: string, accept: () => void, danger?: boolean) => void;
export type Group = 'basic' | 'voting' | 'advanced';

export interface SettingsForm {
  settings: GameSettings;
  openGroups: Set<Group>;
  dirty: boolean;
}

type SettingOption = readonly [string, string];
const ties: SettingOption[] = [['ALL_LIVE', 'Tất cả sống'], ['ALL_DIE', 'Tất cả chết']];

export function settingsGroups(
  current: GameSettings, open: Set<Group>, change?: <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => void,
): HTMLElement {
  const lock = !change;
  function select<K extends keyof GameSettings>(key: K, label: string, choices: readonly SettingOption[]) {
    return selectField(label, String(current[key]), choices, (v) => change?.(key, v as GameSettings[K]), lock);
  }
  function check(key: 'witchKnowsVictim' | 'showHistory' | 'readyToVote' | 'chatEnabled' | 'voiceEnabled' | 'judgment', label: string) {
    return toggle(label, current[key], (v) => change?.(key, v), lock);
  }
  function seconds(key: 'discussionSeconds' | 'votingSeconds' | 'nightTimeoutSeconds' | 'callMinSeconds' | 'callMaxSeconds', label: string) {
    if (current[key] === null) return el('p', { class: 'field' }, label, el('span', { class: 'muted' }, 'Không giới hạn'));
    const input = el('input', { type: 'number', min: .001, step: .001, value: current[key], disabled: lock,
      'data-focus': label });
    input.oninput = (event) => change?.(key, (event.currentTarget as HTMLInputElement).valueAsNumber);
    return el('label', { class: 'field' }, label, input);
  }
  function group(id: Group, label: string, ...children: (HTMLElement | false)[]) {
    const details = el('details', { class: 'settings-group', open: open.has(id) },
      el('summary', {}, label), el('div', { class: 'settings-fields' }, ...children));
    details.querySelector('summary')!.onclick = (event) => {
      if ((event.currentTarget as HTMLElement).closest('details')!.open) open.delete(id);
      else open.add(id);
    };
    return details;
  }
  const v30 = current.ruleMode === 'V30';
  const online = current.playMode === 'ONLINE';
  const playMode = el('fieldset', { class: 'play-mode' }, el('legend', {}, 'Cách chơi'),
    ...(['ONLINE', 'IN_PERSON'] as const).map((mode) => {
      const input = el('input', { type: 'radio', name: 'playMode', value: mode,
        checked: current.playMode === mode, disabled: lock, 'data-focus': 'playMode:' + mode });
      input.onchange = (event) => {
        const target = event.currentTarget as HTMLInputElement;
        if (target.checked) change?.('playMode', target.value as PlayMode);
      };
      return el('label', { class: 'check' }, input, PLAY_MODE_LABELS[mode]);
    }));
  const durations = V30_VOTING_DURATIONS.map((n) =>
    [String(n), n === null ? 'Không giới hạn' : (n / 60) + ' phút'] as const);
  const pool = el('fieldset', { class: 'pool' }, el('legend', {}, 'Danh sách vai của Say Rượu'),
    ...ROLE_IDS.filter((role) => role !== 'DRUNK' && role !== 'TWINS').map((role) =>
      toggle(roleName(role), current.drunkPool.includes(role), (checked) => {
        change?.('drunkPool', checked ? [...current.drunkPool, role] : current.drunkPool.filter((item) => item !== role));
      }, lock)));
  return el('div', { class: 'settings-groups' },
    group('basic', 'Luật cơ bản',
      playMode,
      select('ruleMode', 'Phiên bản luật', [['V31', 'V3.1'], ['V30', 'V3.0']]),
      online && seconds('callMinSeconds', 'Thời gian gọi vai tối thiểu (giây)'),
      online && seconds('callMaxSeconds', 'Thời gian gọi vai tối đa (giây)'),
      select('deathReveal', 'Vai trò khi chết', [['REVEAL', 'Công khai'], ['NO_REVEAL', 'Giữ kín']]),
      select('winnerMode', 'Cách tính chiến thắng', [['MULTIPLE', 'Nhiều phe có thể thắng'], ['EXCLUSIVE', 'Một phe thắng']]),
      check('chatEnabled', 'Cho phép nhắn tin trong trận'), check('voiceEnabled', 'Cho phép trò chuyện bằng mic'),
      check('showHistory', 'Hiện lịch sử cuối trận')),
    group('voting', 'Bỏ phiếu',
      seconds('discussionSeconds', 'Thảo luận (giây)'), check('readyToVote', 'Cho phép bấm Sẵn sàng'),
      v30 ? selectField('Thời gian bỏ phiếu', String(current.votingSeconds), durations,
        (value) => change?.('votingSeconds', value === 'null' ? null : Number(value)), lock)
        : seconds('votingSeconds', 'Bỏ phiếu (giây)'),
      v30 && check('judgment', 'Bật vòng phán xét'),
      v30 && select('tieRule', 'Khi hòa phiếu', ties),
      v30 && current.judgment && select('judgmentTieRule', 'Khi hòa phiếu phán xét', ties)),
    group('advanced', 'Nâng cao',
      !online && seconds('nightTimeoutSeconds', 'Thời hạn ban đêm (giây)'),
      select('bodyguardScope', 'Phạm vi bảo vệ', [['WEREWOLF_ONLY', 'Chỉ đòn của Sói'], ['ALL_ROLES', 'Đòn của mọi vai']]),
      check('witchKnowsVictim', 'Phù Thủy biết mục tiêu của Sói'),
      select('wolfCubMode', 'Khi Sói Con chết', [['NEXT_NIGHT', 'Thêm mục tiêu đêm kế tiếp'],
        ['SAME_NIGHT_SACRIFICE', 'Cho phép hy sinh trong đêm']]),
      selectField('Độ khó của máy', current.bots.difficulty, [['BASIC', 'Cơ bản']], () => {}, true), pool));
}

export function lobbyScreen(options: {
  view: LobbyView; playerId?: string; send: Send; confirm: Confirm; notify: (text: string) => void;
  settingsForm?: SettingsForm; rerender: () => void; chat: HTMLElement; busy: boolean;
  copy: (code: string) => Promise<void>; presetSize: number | undefined; setPresetSize: (size: number) => void;
  onSettingsSave: (settings: GameSettings) => void;
}): HTMLElement {
  const { view, playerId, send, confirm, settingsForm, rerender, chat, busy } = options;
  const host = view.hostId === playerId;
  const seats = [...view.seats].sort((a, b) => a.seat - b.seat);
  const list = el('ol', { class: 'seat-list', 'aria-label': 'Thứ tự ghế' });
  const move = (id: string, position: number) => {
    if (position < 0 || position >= seats.length || seats[position]?.id === id) return;
    const ids = seats.map((seat) => seat.id).filter((seatId) => seatId !== id);
    if (ids.length === seats.length) return;
    ids.splice(position, 0, id);
    send({ type: 'REORDER_SEATS', playerIds: ids });
  };
  for (const [index, seat] of seats.entries()) {
    const tags = [seat.id === view.hostId && 'Chủ phòng', seat.id === playerId && 'Bạn', seat.isBot && 'Máy',
      !seat.connected && 'Mất kết nối'].filter(Boolean).join(' · ');
    const label = el('div', { class: 'seat-label' }, el('strong', {}, seat.name), tags ? el('small', {}, tags) : null);
    const controls = el('div', { class: 'seat-controls' });
    const row = el('li', { 'data-key': seat.id, 'data-voice-seat': seat.id, draggable: host ? 'true' : undefined }, avatar(seat.name, seat.seat), label, controls);
    if (host) {
      row.ondragstart = (event) => {
        event.dataTransfer?.setData('application/x-masoi-seat', seat.id);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
      };
      row.ondragover = (event) => {
        if (event.dataTransfer?.types.includes('application/x-masoi-seat')) event.preventDefault();
      };
      row.ondrop = (event) => {
        event.preventDefault();
        const id = event.dataTransfer?.getData('application/x-masoi-seat');
        if (id) move(id, index);
      };
      controls.append(
        button('↑', () => move(seat.id, index - 1), { disabled: index === 0, class: 'icon-button',
          'aria-label': 'Đưa ' + seat.name + ' lên một ghế', 'data-focus': 'up:' + seat.id }),
        button('↓', () => move(seat.id, index + 1), { disabled: index === seats.length - 1, class: 'icon-button',
          'aria-label': 'Đưa ' + seat.name + ' xuống một ghế', 'data-focus': 'down:' + seat.id }));
      if (seat.id !== playerId) {
        const label = seat.isBot ? 'Bỏ máy' : 'Mời ra';
        const remove = () => send({ type: seat.isBot ? 'REMOVE_BOT' : 'KICK_PLAYER', playerId: seat.id });
        controls.append(button(label, () => seat.isBot ? remove()
          : confirm('Mời người chơi ra khỏi phòng', 'Mời ' + seat.name + ' ra khỏi phòng?', 'Mời ra', remove, true),
        { class: 'quiet', 'data-focus': 'remove:' + seat.id }));
      }
    }
    list.append(row);
  }
  const code = el('div', { class: 'room-key' }, el('div', {}, el('span', {}, 'Mã phòng'), el('strong', {}, view.code)),
    button(glyph('copy'), () => void options.copy(view.code), { title: 'Sao chép mã phòng', 'aria-label': 'Sao chép mã phòng',
      'data-focus': 'copy' }));
  const seating = panel('Người chơi · ' + seats.length, list, host && button('Thêm máy', () => send({ type: 'ADD_BOT' }),
    { disabled: seats.length === MAX_ROOM_PLAYERS, 'data-focus': 'add-bot' }));
  const score = balanceScore(view.settings.roles);
  const total = Object.values(view.settings.roles).reduce((sum, count) => sum + count, 0);
  const selection = el('div', { class: 'summary-line' }, el('strong', {}, total + ' vai / ' + seats.length + ' ghế'),
    el('span', { class: 'balance ' + (score === 0 ? 'faction-VILLAGE' : score > 0 ? 'faction-VILLAGE' : 'faction-WEREWOLF') },
      balanceLabel(score) + ' · ' + (score > 0 ? '+' : '') + score));
  const issues = view.setupIssues ?? [];
  const roles = el('ul', { class: 'role-list' }, ...ROLE_IDS.filter((role) => host || view.settings.roles[role] > 0)
    .map((role) => roleRow(role, view, host, busy, send)));
  const size = options.presetSize ?? seats.length;
  const presetOptions: SettingOption[] = Array.from({ length: MAX_ROOM_PLAYERS - 3 }, (_, i) =>
    [String(i + 4), (i + 4) + ' người chơi']);
  if (seats.length < 4) presetOptions.unshift([String(seats.length), seats.length + ' người chơi · Chưa có bộ vai']);
  const presets = host && el('div', { class: 'preset-actions' },
    selectField('Bộ vai gợi ý', String(size), presetOptions, (value) => options.setPresetSize(Number(value))),
    button('Áp dụng', () => send({ type: 'APPLY_PRESET', playerCount: size }), { disabled: busy || size < 4, 'data-focus': 'preset' }));
  const randomRoles = view.settings.roleMode !== 'CUSTOM';
  const setRoleMode = (roleMode: 'RANDOM' | 'CUSTOM') => send({ type: 'UPDATE_SETTINGS', settings: { ...view.settings, roleMode } });
  const modeSwitch = host && el('div', { class: 'role-mode', role: 'group', 'aria-label': 'Cách chọn bộ vai' },
    button('Ngẫu nhiên', () => setRoleMode('RANDOM'), { 'aria-pressed': String(randomRoles), disabled: busy, 'data-focus': 'roles-random' }),
    button('Tự chọn bộ vai', () => setRoleMode('CUSTOM'), { 'aria-pressed': String(!randomRoles), disabled: busy, 'data-focus': 'roles-custom' }));
  const warnings = issues.length ? el('ul', { class: 'warnings' }, ...issues.map((issue) => el('li', {}, issue))) : null;
  const rolePanel = randomRoles
    ? panel('Bộ vai', modeSwitch, el('p', { class: 'muted' }, 'Khi bắt đầu, máy chủ tự rút ngẫu nhiên một bộ vai cân bằng cho '
      + seats.length + ' người rồi chia ngẫu nhiên cho từng người. Không ai biết trước mình nhận vai gì.'), warnings)
    : panel('Bộ vai', modeSwitch, selection, warnings, presets, roles);
  const settingsPanel = settingsForm && panel('Cài đặt phòng', settingsGroups(settingsForm.settings, settingsForm.openGroups,
    (key, value) => {
      settingsForm.settings[key] = value;
      settingsForm.dirty = true;
      if (key === 'ruleMode') {
        const defaults = defaultSettings(settingsForm.settings.ruleMode);
        settingsForm.settings.votingSeconds = defaults.votingSeconds;
        settingsForm.settings.nightTimeoutSeconds = defaults.nightTimeoutSeconds;
        settingsForm.settings.callMaxSeconds = defaults.callMaxSeconds === null
          ? null : Math.max(defaults.callMaxSeconds, settingsForm.settings.callMinSeconds);
        settingsForm.settings.judgment = defaults.judgment;
      }
      if (key === 'playMode' || key === 'ruleMode' || key === 'judgment' || key === 'drunkPool') rerender();
      else {
        const save = document.querySelector<HTMLButtonElement>('[data-focus="save-settings"]');
        if (save) save.disabled = busy;
      }
    }), button('Lưu cài đặt', () => options.onSettingsSave({ ...settingsForm.settings, roleMode: view.settings.roleMode, roles: view.settings.roles }),
    { disabled: !settingsForm.dirty || busy, 'data-focus': 'save-settings' }));

  return el('main', { class: 'lobby page' },
    el('div', { class: 'page-heading' }, el('h1', {}, 'Phòng chờ'),
      button('Rời phòng', () => confirm('Rời phòng?', 'Bạn sẽ rời ghế hiện tại.', 'Rời phòng', () =>
        send({ type: 'LEAVE_ROOM' }), true), { class: 'quiet', 'data-focus': 'leave' })),
    el('div', { class: 'lobby-layout' },
      el('div', { class: 'stack' }, code, seating, chat),
      el('div', { class: 'stack' }, rolePanel, settingsPanel,
        host ? el('div', { class: 'lobby-start' }, button('Bắt đầu trận', () => {
          if (settingsForm?.dirty) {
            options.notify('Hãy lưu cài đặt phòng trước khi bắt đầu.');
          } else send({ type: 'START_GAME' });
        }, { class: 'primary', disabled: issues.length > 0 || busy, 'data-focus': 'start' }))
          : placeholder('Đang chờ chủ phòng bắt đầu trận.'))));
}

function roleRow(role: RoleId, { settings }: LobbyView, host: boolean, busy: boolean, send: Send) {
  const count = settings.roles[role];
  const increase = role === 'TWINS' ? 2 : 1;
  const limit = role === 'TWINS' ? 2 : ROLE_CATALOGUE[role].singleton ? 1 : MAX_ROOM_PLAYERS;
  const apply = (delta: number) => send({ type: 'SET_ROLES', roles: roleCounts({ ...settings.roles, [role]: count + delta }) });
  const controls = el('span', { class: 'stepper' },
    host && button('−', () => apply(-increase), { 'aria-label': 'Bớt ' + roleName(role), disabled: busy || count === 0,
      'data-focus': 'minus:' + role }),
    el('output', { 'aria-label': 'Số vai ' + roleName(role) }, String(count)),
    host && button('+', () => apply(increase), { 'aria-label': 'Thêm ' + roleName(role), disabled: busy || count >= limit,
      'data-focus': 'plus:' + role }));
  return el('li', { 'data-key': role }, emblem(role), el('span', { class: 'role-list-name' }, roleName(role)), controls);
}

export function avatar(name: string, seat: number): HTMLElement {
  const badge = el('span', { class: 'avatar', 'aria-hidden': 'true', title: name }, villagerFigure(seat));
  badge.dataset.color = String(seat % 6);
  return badge;
}

export function hostPanel(options: {
  view: Extract<import('@masoi/shared').PlayerView, { kind: 'HOST' }>; selfId?: string;
  phase: string; send: Send; confirm: Confirm; openGroups: Set<Group>;
}): HTMLElement {
  const { view, selfId, send, confirm } = options;
  return el('div', { class: 'stack' }, el('div', { class: 'summary-line' },
    el('p', { class: 'host-phase' }, options.phase + ' · Vòng ' + view.round), clock(view.deadline)),
    view.nightStatus && el('p', { class: 'muted', role: 'status' }, view.nightStatus),
    view.phase === 'DAY_DISCUSSION' && button('Bắt đầu bỏ phiếu', () =>
      send({ type: 'COMMAND', command: { type: 'START_VOTING' } }), { class: 'primary', 'data-focus': 'start-voting' }),
    heading('Trạng thái người chơi'),
    el('ol', { class: 'seat-list' }, ...view.seats.map((seat) => {
      const pending = view.pendingPlayerIds.includes(seat.id);
      const disconnected = view.disconnectedPlayerIds.includes(seat.id);
      const status = seat.status === 'DEAD' ? 'Đã chết' : seat.status === 'REMOVED' ? 'Đã bị loại' : 'Còn sống';
      return el('li', { 'data-key': seat.id }, avatar(seat.name, seat.seat), el('div', { class: 'seat-label' }, el('strong', {}, seat.name),
        el('small', {}, [status, pending && 'Đang chờ thao tác', disconnected && 'Mất kết nối'].filter(Boolean).join(' · '))),
        (seat.status === 'ALIVE' || (seat.status === 'DEAD' && pending)) && seat.id !== selfId && button('Loại', () =>
          confirm('Loại người chơi', 'Loại ' + seat.name + ' khỏi trận này?', 'Loại người chơi',
            () => send({ type: 'COMMAND', command: { type: 'REMOVE_PLAYER', playerId: seat.id } }), true),
        { class: 'quiet', 'aria-label': 'Loại ' + seat.name, 'data-focus': 'host-remove:' + seat.id }));
    })),
    heading('Cài đặt trận'),
    settingsGroups(view.settings, options.openGroups),
    el('div', {}, heading('Bộ vai'), el('p', { class: 'muted' }, ROLE_IDS.filter((id) => view.settings.roles[id])
      .map((id) => roleName(id) + ' × ' + view.settings.roles[id]).join(' · '))));
}
