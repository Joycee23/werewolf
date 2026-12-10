import { rolePortrait } from './figures.js';
import type { AbilityInput, BallotView, ClientCommand, DeathReport, LivingView, NightStepView,
  PlayerId, PlayerView, PublicSeat, PublishedVote, TimelineEvent } from '@masoi/shared';
import { emblem, glyph } from './art.js';
import { button, clock, el, heading, panel, placeholder, selectField, toggle } from './dom.js';
import { avatar } from './lobby.js';
import type { Confirm } from './lobby.js';
import { factions, phases, roleName, seatName, winnerNames } from './model.js';

type Command = (command: ClientCommand) => void;
type Draft = { targets?: PlayerId[]; primary?: PlayerId; extra?: PlayerId[]; sacrifice?: boolean; heal?: string; poison?: string };

export interface TableState {
  roleOpen: boolean;
  roleRevealedAt: number | null;
  noiseShakes: boolean;
  newVotes: Set<string>;
  drafts: Map<string, Draft>;
  rerender: () => void;
  command: Command;
  confirm: Confirm;
}

export function table(view: LivingView, seats: readonly PublicSeat[], ui: TableState): HTMLElement {
  if (view.currentTask.kind === 'SLEEPING') {
    return el('main', { class: 'page moderator-night' },
      el('section', { class: 'night-caption', 'aria-labelledby': 'sleep-title' },
        el('span', { class: 'night-moon' }, glyph('moon')),
        el('h1', { id: 'sleep-title' }, 'Cả làng đang ngủ'),
        el('p', { role: 'status' }, view.currentTask.caption)));
  }
  const ring = tableSeats(view, seats, ui.command);
  const phase = el('header', { class: 'table-phase' },
    el('div', {}, el('p', { class: 'muted round-label' }, 'Vòng ' + view.round), el('h1', {}, phases[view.phase])),
    clock(view.deadline));
  const rules = view.roleWarning ? el('p', { class: 'warning twin-warning' }, view.roleWarning.message) : null;
  const names = (id: string) => seatName(seats, id);
  const votes = view.votes.slice(-3).reverse();
  return el('main', { class: 'page table' }, phase,
    el('div', { class: 'table-layout' },
      el('div', { class: 'stack table-tasks', 'data-key': view.gameId + ':' + view.round + ':' + view.phase },
        view.currentCall && el('div', { class: 'call-turn', role: 'status' },
          el('strong', {}, 'Đến lượt bạn'), el('span', {}, view.currentCall.caption)),
        ...tasks(view, ui)),
      el('div', { class: 'table-place', 'data-key': 'place' }, ring, roleCard(view, ui), rules,
        view.twinId || view.loverId || view.wolfTeammates?.length
          ? el('div', { class: 'relationships' },
            view.twinId ? el('p', {}, 'Sinh Đôi cùng bạn · ' + names(view.twinId)) : null,
            view.loverId ? el('p', {}, 'Người yêu · ' + names(view.loverId)) : null,
            view.wolfTeammates?.length ? el('p', {}, 'Bầy Sói · ' + view.wolfTeammates.map(names).join(', ')) : null)
          : null),
      el('div', { class: 'stack table-extras', 'data-key': 'extras' },
        view.canRevealRole && button('Công khai vai Thị Trưởng', () => ui.confirm('Công khai vai?',
          'Cả làng sẽ biết bạn là Thị Trưởng.', 'Công khai', () => ui.command({ type: 'REVEAL_ROLE' })),
        { 'data-focus': 'mayor' }),
        votes.length ? published(votes, names, ui.newVotes) : null,
        view.privateResults.length ? privateResults(view) : null)));
}

function tableSeats(view: LivingView, seats: readonly PublicSeat[], command: Command): HTMLElement {
  const count = seats.length;
  const vote = view.currentTask.kind === 'VOTE' ? view.currentTask : undefined;
  const size = count > 14 ? 'large' : count <= 8 ? 'small' : 'medium';
  const stage = el('div', { class: 'seat-ring seat-ring-' + size });
  stage.style.setProperty('--board-min', count > 14 ? Math.round(380 + (count - 14) * 16) + 'px' : '0px');
  stage.append(el('div', { class: 'ring-ground', 'aria-hidden': 'true' }),
    el('div', { class: 'fire-anchor', 'aria-hidden': 'true' }));
  const list = el('ol', { class: 'table-seats', 'aria-label': 'Vị trí quanh lửa trại' });
  for (const [index, seat] of seats.entries()) {
    const angle = index * 2 * Math.PI / count - Math.PI / 2;
    const status = seat.status === 'DEAD' ? 'Đã chết' : seat.status === 'REMOVED' ? 'Đã bị loại'
      : seat.connected === false ? 'Mất kết nối' : 'Còn sống';
    const revealed = seat.revealedRole && roleName(seat.revealedRole);
    const name = el('span', { class: 'table-seat-name' }, seat.name);
    const display = el('span', { class: 'table-seat-face' }, seat.revealedRole
      ? el('span', { class: 'avatar avatar-revealed', 'aria-hidden': 'true' }, rolePortrait(seat.revealedRole)) : avatar(seat.name, seat.seat), name,
      seat.status !== 'ALIVE' || seat.connected === false ? el('small', { class: 'seat-state' }, status) : null,
      seat.revealedRole ? el('small', { class: 'seat-reveal' }, emblem(seat.revealedRole), revealed) : null);
    const eligible = !!vote && !vote.ballot.locked && vote.candidates.includes(seat.id);
    const row = el('li', {
      'data-key': seat.id,
      'data-voice-seat': seat.id,
      class: 'table-seat seat-' + seat.status.toLowerCase() + (seat.connected === false ? ' seat-offline' : '')
        + (seat.id === view.self.id ? ' seat-self' : '') + (vote?.ballot.selection === seat.id ? ' seat-selected' : ''),
      title: seat.name + ' · ' + status + (revealed ? ' · ' + revealed : ''),
    }, eligible ? button(display, () => command({ type: 'SELECT_VOTE', targetId: seat.id }), {
      class: 'table-seat-button', 'aria-label': 'Chọn ' + seat.name, 'aria-pressed': vote.ballot.selection === seat.id ? 'true' : 'false',
      'data-focus': 'table-target:' + seat.id,
    }) : display);
    row.style.left = (50 + Math.cos(angle) * 39) + '%';
    row.style.top = (49 + Math.sin(angle) * (size === 'small' ? 33 : 38)) + '%';
    list.append(row);
  }
  stage.append(list);
  return el('div', { class: 'ring-scroll', tabindex: count > 14 ? 0 : undefined, 'data-focus': 'ring',
    'aria-label': count > 14 ? 'Cuộn ngang để xem các ghế' : undefined }, stage);
}

function roleCard(view: LivingView, ui: TableState): HTMLElement {
  const elapsed = ui.roleRevealedAt === null ? Infinity : performance.now() - ui.roleRevealedAt;
  const revealing = elapsed < 820;
  const back = el('span', { class: 'role-face role-cover', 'aria-hidden': ui.roleOpen ? 'true' : 'false' },
    glyph('flame'), el('strong', {}, 'Vai của bạn'), el('small', {}, 'Chạm để xem'));
  const front = el('span', { class: 'role-face role-front faction-' + view.self.faction,
    'aria-hidden': ui.roleOpen ? 'false' : 'true' },
    rolePortrait(view.self.role, view.self.faction), el('span', {}, el('strong', {}, roleName(view.self.role)),
      el('small', {}, factions[view.self.faction])));
  const toggleRole = button(el('span', { class: 'role-flipper' }, back, front), () => {
    ui.roleOpen = !ui.roleOpen;
    ui.roleRevealedAt = null;
    ui.rerender();
  }, { class: 'role-card' + (ui.roleOpen ? ' is-open' : '') + (revealing ? ' first-flip' : ''),
    style: revealing ? '--flip-delay:' + -elapsed + 'ms' : undefined,
    'data-focus': 'role-card', 'aria-expanded': ui.roleOpen ? 'true' : 'false',
    'aria-label': ui.roleOpen ? 'Ẩn vai ' + roleName(view.self.role) : 'Xem vai của bạn' });
  return el('div', { class: 'role-slot' }, toggleRole);
}

function tasks(view: LivingView, ui: TableState): HTMLElement[] {
  const { currentTask: task } = view;
  const name = (id: string) => seatName(view.seats, id);
  switch (task.kind) {
    case 'SLEEPING': return [];
    case 'WAITING': return [panel('Đang chờ', placeholder(task.message))];
    case 'DISCUSSION': {
      const ready = !task.canReady || task.readyCount === undefined ? null
        : el('p', { class: 'ready-count' }, task.readyCount + '/' + view.seats.filter((seat) => seat.status === 'ALIVE').length + ' người đã sẵn sàng');
      return [panel('Thảo luận cùng làng', ready, task.canReady && button(task.ready ? 'Đã sẵn sàng' : 'Sẵn sàng',
        () => ui.command({ type: 'READY_TO_VOTE' }), { class: 'primary', disabled: task.ready, 'data-focus': 'ready' }))];
    }
    case 'NIGHT': {
      if (task.noise && !task.noise.completed) {
        const { noise } = task;
        const card = panel('Bài tính ban đêm', el('div', { class: 'equation' },
          noise.left + ' ' + (noise.operator === '-' ? '−' : '+') + ' ' + noise.right + ' = ?'),
          el('div', { class: 'noise-options' }, ...noise.choices.map((answer) => button(String(answer),
            () => ui.command({ type: 'ANSWER_NOISE', answer }), { 'data-focus': 'noise:' + answer }))),
          (noise.retries ?? 0) > 0 && el('p', { class: 'warning', role: 'status' }, 'Chưa đúng. Hãy thử lại.'),
          requiredWarning());
        card.classList.add('parchment');
        card.dataset.key = 'noise';
        if (ui.noiseShakes) card.classList.add('shake');
        return [card];
      }
      if (view.currentCall?.role === 'TWINS' && view.twinId) {
        return [panel('Sinh Đôi', el('p', {}, 'Người sinh đôi cùng bạn là ' + name(view.twinId) + '.'))];
      }
      const active = task.steps.filter((step) => step.kind !== 'DONE');
      return active.length ? active.map((step) => {
        const ability = nightPanel(step, name, ui, view.currentCall?.endsAt !== undefined);
        ability.dataset.key = step.id;
        return ability;
      })
        : [panel('Đang chờ bình minh', placeholder('Bạn đã hoàn tất thao tác của mình.'))];
    }
    case 'VOTE': {
      const { ballot, candidates } = task;
      const options = pickList(candidates, name, ballot.selection === undefined ? [] : [ballot.selection], (id) =>
        ui.command({ type: 'SELECT_VOTE', targetId: id }), 'vote', ballot.locked);
      if (task.canAbstain) options.append(button('Bỏ qua', () => ui.command({ type: 'SELECT_VOTE', targetId: null }), {
        'aria-pressed': ballot.selection === null ? 'true' : 'false', disabled: ballot.locked, 'data-focus': 'skip-vote',
      }));
      return [panel(view.phase === 'REVOTE' ? 'Chọn trong số người hòa phiếu' : 'Chọn người để bỏ phiếu',
        voteWarning(view), options, ballotAction(ballot, view, ui,
          ballot.selection === null ? 'Bỏ qua' : ballot.selection ? name(ballot.selection) : ''))];
    }
    case 'JUDGMENT': return [panel('Phán xét', voteWarning(view), ...task.candidates.map(({ candidateId, ballot }) =>
      el('section', { class: 'judgment', 'data-key': candidateId }, el('h3', {}, name(candidateId)),
        el('div', { class: 'actions' }, ...(['DEATH', 'LIFE'] as const).map((choice) => button(
          choice === 'DEATH' ? 'CHẾT' : 'SỐNG', () => ui.command({ type: 'SELECT_JUDGMENT', candidateId, choice }), {
            disabled: ballot.locked, 'aria-pressed': choice === ballot.selection ? 'true' : 'false',
            class: choice === 'DEATH' ? 'death-choice' : 'life-choice', 'data-focus': candidateId + choice,
          }))),
        ballotAction(ballot, view, ui, ballot.selection === 'DEATH' ? 'CHẾT · ' + name(candidateId)
          : 'SỐNG · ' + name(candidateId), candidateId))))];
  }
}

const requiredWarning = () => el('p', { class: 'warning' }, 'Bạn phải hoàn tất thao tác này để trận đấu tiếp tục.');
function voteWarning({ deadline, voteStyle }: LivingView): HTMLElement {
  const message = deadline === null
    ? 'Chọn chưa phải là bỏ phiếu — phải bấm Bỏ phiếu, phiếu đã gửi không đổi được'
    : voteStyle === 'LOCK_UNLOCK'
      ? 'Chọn chưa phải là bỏ phiếu — hết giờ mà chưa khoá sẽ tính là bỏ qua'
      : 'Chọn chưa phải là bỏ phiếu — phải bấm Bỏ phiếu, hết giờ mà chưa gửi sẽ tính là bỏ qua';
  return el('p', { class: 'warning vote-warning' }, message);
}

function pickList(
  ids: string[], name: (id: string) => string, selected: readonly (string | null)[],
  onPick: (id: string) => void, key: string, disabled = false,
): HTMLElement {
  return el('div', { class: 'picks' }, ...ids.map((id) => button(name(id), () => onPick(id), {
    'aria-pressed': selected.includes(id) ? 'true' : 'false', 'data-focus': key + ':' + id, disabled,
  })));
}

function ballotAction(
  ballot: BallotView<unknown>, view: LivingView, ui: TableState, selection: string, candidateId?: string,
): HTMLElement {
  const ref = candidateId ? { candidateId } : {};
  const key = 'ballot:' + (candidateId ?? 'vote');
  if (ballot.canUnlock) return button('Mở khoá', () => ui.command({ type: 'UNLOCK_VOTE', ...ref }), { 'data-focus': key });
  if (ballot.locked) return placeholder('Phiếu đã chốt.');
  const timed = view.voteStyle === 'LOCK_UNLOCK' && view.deadline !== null;
  const act = () => ui.command({ type: 'LOCK_VOTE', ...ref });
  return button(timed ? 'Khoá' : 'Bỏ phiếu', () => {
    if (timed) act();
    else ui.confirm('Xác nhận bỏ phiếu', 'Lựa chọn của bạn: ' + selection + '. Phiếu đã gửi không thể đổi.', 'Bỏ phiếu', act);
  }, { class: 'primary', disabled: ballot.selection === undefined, 'data-focus': key });
}

const abilityTitles = {
  SEER: 'Soi một người', BODYGUARD: 'Bảo vệ một người', WOLF_SEER: 'Tìm Tiên Tri',
  DOPPELGANGER: 'Chọn người để nhân bản', VAMPIRE: 'Chọn mục tiêu của Ma Cà Rồng', CULT_LEADER: 'Kết nạp vào Giáo Phái',
};

function nightPanel(step: NightStepView, name: (id: string) => string, ui: TableState, timedCall: boolean): HTMLElement {
  const draft = ui.drafts.get(step.id) ?? {};
  ui.drafts.set(step.id, draft);
  const use = (input: AbilityInput) => ui.command({ type: 'USE_ABILITY', stepId: step.id, input });
  const skip = 'optional' in step && step.optional && button('Bỏ qua', () =>
    ui.command({ type: 'SKIP_ABILITY', stepId: step.id }), { class: 'quiet', 'data-focus': step.id + ':skip' });
  const action = (input: AbilityInput, enabled: boolean, label = 'Xác nhận') =>
    el('div', { class: 'actions' }, button(label, () => use(input), {
      disabled: !enabled, class: 'primary', 'data-focus': step.id + ':confirm',
    }), skip);
  const required = 'optional' in step && !step.optional && !timedCall ? requiredWarning() : null;
  switch (step.kind) {
    case 'WAITING': return panel('Đang chờ', placeholder(step.message), step.required && !timedCall ? requiredWarning() : null);
    case 'DONE': return panel('Hoàn tất');
    case 'WOLF_TARGET': return wolfPanel(step, draft, name, ui, timedCall);
    case 'BIG_BAD_WOLF': {
      const options = (['LEFT', 'RIGHT'] as const).filter((dir) => step.directions[dir] !== undefined);
      return panel('Đòn phụ của Sói Trùm', ...options.map((direction) =>
        button((direction === 'LEFT' ? 'Bên trái · ' : 'Bên phải · ') + name(step.directions[direction]!),
          () => use({ direction }), { 'data-focus': step.id + direction })), skip, required);
    }
    case 'WITCH': {
      const makeSelect = (title: string, key: 'heal' | 'poison', ids: string[]) => selectField(title, draft[key] ?? '',
        [['', 'Không dùng'], ...ids.map((id) => [id, name(id)] as const)], (value) => {
          draft[key] = value;
          ui.rerender();
        });
      const blind = step.wolfTargets === undefined;
      const heal = step.healRemaining && draft.heal && (blind || step.wolfTargets?.includes(draft.heal))
        ? { heal: blind ? {} : { targetId: draft.heal } } : {};
      const poison = step.poisonRemaining && draft.poison && step.poisonTargets.includes(draft.poison)
        ? { poisonTargetId: draft.poison } : {};
      return panel('Bình thuốc của Phù Thủy',
        step.healRemaining ? blind
          ? toggle('Dùng bình cứu · mục tiêu được giữ kín', draft.heal === 'blind', (checked) => {
            draft.heal = checked ? 'blind' : '';
            ui.rerender();
          }) : step.wolfTargets?.length ? makeSelect('Bình cứu', 'heal', step.wolfTargets)
            : placeholder('Không có mục tiêu để cứu.')
          : placeholder('Bình cứu đã hết.'),
        step.poisonRemaining ? makeSelect('Bình độc', 'poison', step.poisonTargets) : placeholder('Bình độc đã hết.'),
        action({ ...heal, ...poison }, !!(heal.heal || poison.poisonTargetId), 'Dùng thuốc'));
    }
    default: {
      const cupid = step.kind === 'CUPID';
      const maximum = cupid ? step.targetCount : 1;
      const selected = (draft.targets ?? []).filter((id) => step.targets.includes(id));
      const targets = pickList(step.targets, name, selected, (id) => {
        draft.targets = selected.includes(id) ? selected.filter((target) => target !== id) : [...selected, id].slice(-maximum);
        ui.rerender();
      }, step.id);
      return panel(cupid ? 'Ghép đôi hai người' : abilityTitles[step.kind], required, targets,
        action(cupid ? { targetIds: selected } : { targetId: selected[0] }, selected.length === maximum));
    }
  }
}

function wolfPanel(
  step: Extract<NightStepView, { kind: 'WOLF_TARGET' }>, draft: Draft, name: (id: string) => string,
  ui: TableState, timedCall: boolean,
) {
  const { options, firstPick, selected, teammatePicks } = step;
  const valid = (id: string) => step.targets.includes(id);
  const primary = draft.primary && valid(draft.primary) ? draft.primary : selected;
  const sacrifice = !!options?.canSacrificeCub && (draft.sacrifice ?? options.sacrificeCub);
  const extra = (draft.extra ?? options?.extraTargetIds ?? []).filter((id) => id !== primary && valid(id));
  const limit = options?.extraTargetLimit ?? 0;
  const useExtras = !!options && (!options.canSacrificeCub || sacrifice) && limit > 0;
  const submit = (targetId: string, extraTargetIds: string[] = [], sacrificeCub = false) => {
    delete draft.primary;
    delete draft.extra;
    delete draft.sacrifice;
    ui.command({ type: 'WOLF_PICK', targetId, extraTargetIds, sacrificeCub });
  };
  const picks = pickList(step.targets, name, [primary], (id) => {
    if (options) {
      draft.primary = id;
      ui.rerender();
    } else submit(id);
  }, 'wolf-primary');
  const changed = draft.primary !== undefined || draft.extra !== undefined || draft.sacrifice !== undefined;
  const hint = timedCall
    ? placeholder('Khi hết giờ, mục tiêu có nhiều lượt chọn nhất sẽ bị cắn. Hòa thì không cắn.')
    : requiredWarning();
  return panel('Bầy Sói chọn mục tiêu', hint, picks,
    options?.canSacrificeCub ? toggle('Hy sinh Sói Con', sacrifice, (checked) => {
      draft.sacrifice = checked;
      draft.extra = [];
      ui.rerender();
    }) : null,
    useExtras && el('div', { class: 'stack' }, el('strong', {}, 'Mục tiêu bổ sung · ' + extra.length + '/' + limit),
      pickList(step.targets.filter((id) => id !== primary), name, extra, (id) => {
        draft.extra = extra.includes(id) ? extra.filter((target) => target !== id) : [...extra, id].slice(-limit);
        ui.rerender();
      }, 'wolf-extra')),
    teammatePicks?.length ? el('ul', { class: 'pack-picks' }, ...teammatePicks.map((pick) => el('li', {},
      el('strong', {}, name(pick.playerId)),
      el('span', {}, pick.targetId === null ? 'Đang chọn'
        : [name(pick.targetId), ...(pick.extraTargetIds ?? []).map(name),
          ...(pick.sacrificeCub ? ['Hy sinh Sói Con'] : []), pick.confirmed ? 'Đã xác nhận' : 'Chưa xác nhận'].join(' · '))))) : null,
    el('div', { class: 'actions' },
      firstPick && button('Chọn theo đề xuất đầu tiên', () =>
        submit(firstPick.targetId, firstPick.extraTargetIds, firstPick.sacrificeCub), { 'data-focus': 'wolf-match' }),
      !!options && button('Gửi lựa chọn', () => { if (primary) submit(primary, useExtras ? extra : [], sacrifice); },
        { disabled: !primary || ((sacrifice || extra.length > 0) && useExtras && extra.length !== limit),
          'data-focus': 'wolf-pick' }),
      button(step.confirmed && !changed ? 'Đã xác nhận' : 'Xác nhận mục tiêu',
        () => ui.command({ type: 'WOLF_CONFIRM' }), {
          disabled: !selected || step.confirmed || changed, class: 'primary', 'data-focus': 'wolf-confirm',
        })));
}

function privateResults(view: LivingView): HTMLElement {
  const resultNames = { WEREWOLF: 'Ma Sói', VAMPIRE: 'Ma Cà Rồng', NEITHER: 'Không phải Sói hay Ma Cà Rồng',
    SEER: 'Tiên Tri', NOT_SEER: 'Không phải Tiên Tri' };
  return panel('Thông tin riêng của bạn',
    el('ul', { class: 'event-list' }, ...[...view.privateResults].reverse().map((entry) => {
      let message: string;
      if (entry.type === 'ROLE_NOTICE') message = entry.message;
      else {
        const name = seatName(view.seats, entry.targetId);
        message = entry.type === 'CULT_RECRUITED' ? 'Đã kết nạp ' + name : name + ' · ' + resultNames[entry.result];
      }
      return el('li', {}, el('small', {}, 'Vòng ' + entry.round), el('span', {}, message));
    })));
}

export const voteKey = (vote: PublishedVote): string => vote.round + ':' + vote.stage;

function published(votes: PublishedVote[], name: (id: string) => string, newVotes: Set<string>): HTMLElement {
  return panel('Kết quả công khai', ...votes.map((vote, index) => {
    const groups = new Map<string, number>();
    const lines: HTMLElement[] = [];
    for (const { voterId, selection, candidateId, weight } of vote.ballots) {
      const choice = selection === null ? 'Bỏ qua' : candidateId
        ? name(candidateId) + ' · ' + (selection === 'DEATH' ? 'CHẾT' : 'SỐNG') : name(selection);
      const key = JSON.stringify([candidateId, selection]);
      groups.set(key, (groups.get(key) ?? 0) + weight);
      lines.push(el('li', {}, el('strong', {}, name(voterId)), el('span', {}, choice + (weight > 1 ? ' ×' + weight : ''))));
    }
    const scores = [...groups.entries()].sort((a, b) => b[1] - a[1]);
    const max = scores[0]?.[1] ?? 1;
    return el('details', { class: 'published', open: index === 0 },
      el('summary', {}, phases[vote.stage] + ' · Vòng ' + vote.round),
      el('div', { class: 'vote-tally' + (newVotes.has(voteKey(vote)) ? ' tally-new' : '') },
        ...scores.map(([key, total]) => {
          const [candidateId, selection] = JSON.parse(key) as [string | null, string | null];
          const label = candidateId ? name(candidateId) + ' · '
            + (selection === 'DEATH' ? 'CHẾT' : selection === 'LIFE' ? 'SỐNG' : 'Bỏ qua')
            : selection ? name(selection) : 'Bỏ qua';
          return el('div', { class: 'tally-row' }, el('span', {}, label),
            el('span', { class: 'tally-track', 'aria-hidden': 'true' },
              el('span', { style: 'width:' + (100 * total / max) + '%' })), el('strong', {}, String(total)));
        })),
      el('details', { class: 'ballot-details' }, el('summary', {}, 'Xem từng phiếu'), el('ul', { class: 'event-list' }, ...lines)));
  }));
}

export function dawnContent(report: DeathReport, seats: readonly PublicSeat[]): HTMLElement {
  return el('div', {}, report.deaths.length ? el('ul', { class: 'event-list' }, ...report.deaths.map((death) =>
    el('li', {}, el('strong', {}, seatName(seats, death.playerId)), death.revealedRole
      ? el('span', { class: 'inline-role' }, emblem(death.revealedRole), roleName(death.revealedRole)) : null)))
    : placeholder('Không có ai chết trong đêm.'));
}

export function deadScreen(shot: Extract<PlayerView, { kind: 'DEAD_SCREEN' }>['shot'], command: Command): HTMLElement {
  if (!shot) return el('main', { class: 'dead page' }, el('h1', {}, 'Bạn đã chết'));
  return el('main', { class: 'dead shot page' }, panel('Phát súng cuối của Thợ Săn',
    clock(shot.deadline), ...shot.targets.map((id, index) =>
      button(shot.targetNames?.[id] ?? 'Mục tiêu ' + (index + 1), () => command({ type: 'HUNTER_SHOT', targetId: id }),
        { 'data-focus': 'shot:' + id })),
    button('Không bắn', () => command({ type: 'HUNTER_SHOT', targetId: null }), { class: 'quiet', 'data-focus': 'no-shot' })));
}

const eventNames: Record<string, string> = {
  GAME_STARTED: 'Trận đấu bắt đầu', NIGHT_STARTED: 'Màn đêm buông xuống', DAWN: 'Bình minh',
  DISCUSSION_STARTED: 'Bắt đầu thảo luận', PLAYER_READY: 'Sẵn sàng bỏ phiếu', HOST_STARTED_VOTING: 'Chủ phòng bắt đầu bỏ phiếu',
  VOTE_STARTED: 'Mở phiếu', VOTE_TIMED_OUT: 'Hết thời gian bỏ phiếu', VOTE_PUBLISHED: 'Công bố phiếu bầu',
  PLAYER_REMOVED: 'Người chơi bị loại', DEATH_REPORT: 'Báo cáo tử vong', GAME_ENDED: 'Trận đấu kết thúc',
  SEER_RESULT: 'Kết quả của Tiên Tri', WOLF_SEER_RESULT: 'Kết quả của Sói Pháp Sư', CULT_RECRUITED: 'Kết nạp vào Giáo Phái',
  ROLE_NOTICE: 'Thông báo về vai', NOISE_COMPLETED: 'Đã giải bài tính', NOISE_RETRY: 'Thử lại bài tính',
  DEATH_PROMPT: 'Mở phát súng cuối', DEATH_PROMPT_ANSWERED: 'Đã trả lời phát súng cuối',
  TWINS_LINKED: 'Sinh Đôi nhận ra nhau', LOVERS_LINKED: 'Cặp đôi được kết nối', ROLE_REVEALED: 'Công khai vai',
  MAYOR_REVEALED: 'Công khai Thị Trưởng', PRINCE_REVEALED: 'Công khai Hoàng Tử',
};

function eventText(event: TimelineEvent, seats: readonly PublicSeat[]): string {
  if (typeof event.message === 'string') return event.message;
  const label = eventNames[event.type] ?? 'Diễn biến trong trận';
  if (event.type === 'DEATH_REPORT') {
    const report = event.report as DeathReport | undefined;
    const names = report?.deaths.map(({ playerId }) => seatName(seats, playerId)) ?? [];
    return label + ' · ' + (names.length ? names.join(', ') : 'Không có ai chết');
  }
  const playerId = typeof event.playerId === 'string' ? event.playerId : event.targetId;
  return typeof playerId === 'string' ? label + ' · ' + seatName(seats, playerId) : label;
}

export function endScreen(
  view: Extract<PlayerView, { kind: 'GAME_END' }>, host: boolean, restart: (lobby: boolean) => void,
): HTMLElement {
  const roles = [...view.roles].sort((a, b) => a.seat - b.seat);
  return el('main', { class: 'page end stack' }, el('h1', {}, 'Trận đấu kết thúc'),
    el('div', { class: 'victories' }, ...(view.winners.length ? view.winners.map((winner) => {
      const [label, faction] = winnerNames[winner.kind];
      return el('section', { class: 'winner faction-' + faction }, heading(label + ' chiến thắng'),
        el('p', {}, winner.playerIds.map((id) => seatName(roles, id)).join(', ')));
    }) : [el('section', { class: 'winner' }, heading('Không có người thắng'))])),
    host && el('div', { class: 'actions' },
      button('Chơi lại', () => restart(false), { class: 'primary', 'data-focus': 'replay' }),
      button('Về sảnh', () => restart(true), { 'data-focus': 'return-lobby' })),
    heading('Vai của mọi người'),
    el('ul', { class: 'end-roles' }, ...roles.map((seat) => el('li', { class: 'parchment faction-' + seat.currentFaction,
      'data-key': seat.id, 'data-voice-seat': seat.id },
      rolePortrait(seat.effectiveRole, seat.currentFaction), el('strong', {}, seat.name), el('span', {}, roleName(seat.effectiveRole)),
      seat.baseRole !== seat.effectiveRole ? el('small', {}, 'Ban đầu · ' + roleName(seat.baseRole)) : null))),
    view.history && panel('Diễn biến trận đấu',
      el('ol', { class: 'event-list timeline' }, ...view.history.map((event) =>
        el('li', {}, el('small', {}, 'Vòng ' + event.round), el('span', {}, eventText(event, roles)))))));
}
