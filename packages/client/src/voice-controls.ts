import type { PlayerId, VoiceChannel } from '@masoi/shared';
import { button, el, patchContent, selectField } from './dom.js';
import type { MicMode, VoiceManager } from './voice.js';

const channelLabels: Record<VoiceChannel, string> = {
  LOBBY: 'Kênh phòng chờ',
  DAY: 'Cả làng đang nói chuyện',
  WOLF: 'Kênh Sói',
  END: 'Cả làng đang nói chuyện',
};

export class VoiceControls {
  private readonly mic = button('Bật mic', () => void this.voice.toggleMic(), { class: 'mic-toggle' });
  private readonly hold = el('button', { type: 'button', class: 'mic-hold', 'aria-keyshortcuts': 'Space' }, 'Giữ để nói');
  private readonly listen = button('Bật âm thanh', () => this.voice.resumePlayback());
  private readonly channel = el('span', { class: 'voice-channel', role: 'status' });
  private readonly help = el('div', { class: 'voice-help', role: 'status' });
  private readonly mix = el('div', { class: 'voice-popover panel', id: 'voice-controls', popover: 'auto' });
  private readonly audio = el('button', { type: 'button', popovertarget: 'voice-controls' }, 'Âm thanh');
  readonly element = el('div', { class: 'voice-controls', hidden: true },
    el('div', { class: 'voice-buttons' }, this.mic, this.hold, this.audio, this.listen),
    this.channel, this.help, this.mix);
  private selected?: PlayerId;
  private names = new Map<PlayerId, string>();
  private self?: PlayerId;
  private spaceHeld = false;

  constructor(private readonly voice: VoiceManager, private readonly seats: ParentNode) {
    this.hold.onpointerdown = (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      this.hold.setPointerCapture(event.pointerId);
      voice.setHeld('pointer', true);
    };
    const release = () => voice.setHeld('pointer', false);
    this.hold.onpointerup = this.hold.onpointercancel = this.hold.onlostpointercapture = release;
    this.hold.onkeydown = (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (!event.repeat) voice.setHeld('space', true);
    };
    this.hold.onkeyup = (event) => {
      if (event.key === 'Enter') voice.setHeld('space', false);
    };
    this.hold.onblur = () => voice.release();
    window.addEventListener('keydown', (event) => {
      if (event.code !== 'Space' || event.altKey || event.ctrlKey || event.metaKey || this.hold.hidden || event.defaultPrevented) return;
      const target = event.target;
      const onVoiceButton = target === this.hold || target === this.mic || target === this.audio;
      if (document.querySelector('dialog[open]') || this.mix.matches(':popover-open')
        || (target instanceof HTMLElement && !onVoiceButton
        && (target.isContentEditable || target.closest('input, textarea, select, button, a, summary')))) return;
      event.preventDefault();
      if (!event.repeat) {
        this.spaceHeld = true;
        voice.setHeld('space', true);
      }
    });
    window.addEventListener('keyup', (event) => {
      if (event.code !== 'Space' || !this.spaceHeld) return;
      event.preventDefault();
      this.spaceHeld = false;
      voice.setHeld('space', false);
    });
    window.addEventListener('blur', () => voice.release());
    document.addEventListener('visibilitychange', () => { if (document.hidden) voice.release(); });
  }

  render(options: { visible: boolean; night: boolean; enabled: boolean; self?: PlayerId; seats: readonly { id: PlayerId; name: string }[] }): void {
    this.element.hidden = !options.visible;
    this.self = options.self;
    this.names = new Map(options.seats.map(({ id, name }) => [id, name]));
    const { channel, enabled, requesting, mode, error, playbackBlocked, peers, talking } = this.voice;
    if (!peers.includes(this.selected ?? '')) this.selected = peers[0];
    this.mic.textContent = enabled || requesting ? 'Tắt mic' : 'Bật mic';
    this.mic.disabled = !channel && !enabled && !requesting;
    this.mic.classList.toggle('mic-live', talking);
    this.hold.hidden = mode !== 'push' || !channel || !enabled;
    this.hold.setAttribute('aria-pressed', String(talking && mode === 'push'));
    this.listen.hidden = !playbackBlocked;
    this.channel.textContent = channel ? channelLabels[channel] : !options.enabled ? 'Phòng đã tắt trò chuyện bằng mic'
      : options.night ? 'Đang tắt tiếng ban đêm' : 'Kênh thoại hiện không khả dụng';
    const warning = peers.length >= 10 ? 'Kênh có hơn 10 người. Chất lượng âm thanh có thể giảm.' : '';
    const hint = [requesting ? 'Đang chờ quyền dùng mic…' : error, warning].filter(Boolean).join(' ');
    this.help.hidden = !hint;
    this.help.textContent = hint;
    if ((!options.visible || !channel) && this.mix.matches(':popover-open')) this.mix.hidePopover();
    this.renderMix();
    this.updateIndicators();
  }

  updateIndicators(): void {
    for (const seat of this.seats.querySelectorAll<HTMLElement>('[data-voice-seat]')) {
      seat.classList.toggle('seat-speaking', this.voice.isSpeaking(seat.dataset.voiceSeat!, this.self));
    }
  }

  private renderMix(): void {
    const peers = this.voice.peers;
    const id = this.selected;
    const level = id ? this.voice.volumeFor(id) : undefined;
    const range = level && el('input', { type: 'range', min: 0, max: 100, value: Math.round(level.volume * 100),
      'data-focus': 'voice-volume' });
    if (range && id && level) range.oninput = (event) => {
      const input = event.currentTarget as HTMLInputElement;
      this.voice.setVolume(id, { ...level, volume: input.valueAsNumber / 100 });
    };
    patchContent(this.mix, el('div', { class: 'voice-mix' },
      selectField('Chế độ mic', this.voice.mode, [['open', 'Mở mic'], ['push', 'Nhấn để nói']],
        (value) => this.voice.setMode(value as MicMode)),
      this.voice.mode === 'push' && el('small', { class: 'muted' }, 'Giữ phím cách hoặc nút Giữ để nói.'),
      !!id && selectField('Người chơi', id, peers.map((peer) => [peer, this.names.get(peer) ?? 'Người chơi']),
        (value) => { this.selected = value; this.renderMix(); }),
      range && id && level && el('label', { class: 'field' }, 'Âm lượng', range),
      !!id && !!level && button(level.muted ? 'Bỏ tắt tiếng' : 'Tắt tiếng người này', () => {
        this.voice.setVolume(id, { ...this.voice.volumeFor(id), muted: !level.muted });
        this.renderMix();
      }, { 'data-focus': 'voice-mute' })));
  }
}
