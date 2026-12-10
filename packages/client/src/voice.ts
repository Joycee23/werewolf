import type { ClientMessage, IceServer, PlayerId, VoiceChannel, VoiceServerMessage, VoiceSignal } from '@masoi/shared';

type Outgoing = Extract<ClientMessage, { type: 'VOICE_SIGNAL' | 'VOICE_STATE' }>;
type PeerState = { speaking: boolean; muted: boolean };
export type MicMode = 'open' | 'push';
type Volume = { muted: boolean; volume: number };

interface Link {
  id: PlayerId;
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  settingAnswer: boolean;
  pending: VoiceSignal[];
  restarted: boolean;
  work: Promise<void>;
  state?: PeerState;
}

export class VoiceManager {
  channel: VoiceChannel | null = null;
  mode: MicMode = 'open';
  enabled = false;
  requesting = false;
  error = '';
  playbackBlocked = false;
  private links = new Map<PlayerId, Link>();
  private volumes = new Map<PlayerId, Volume>();
  private stream?: MediaStream;
  private capture = 0;
  private held = new Set<'pointer' | 'space'>();
  private context?: AudioContext;
  private analyser?: AnalyserNode;
  private source?: MediaStreamAudioSourceNode;
  private meter?: number;
  private speakingAt = -Infinity;
  private state: PeerState = { muted: true, speaking: false };

  constructor(
    private readonly send: (message: Outgoing) => void,
    private readonly update: () => void,
    private readonly updateIndicators: () => void,
  ) {}

  get peers(): PlayerId[] { return [...this.links.keys()]; }
  get talking(): boolean { return !this.state.muted; }

  isSpeaking(id: PlayerId, self: PlayerId | undefined): boolean {
    if (id === self) return this.state.speaking;
    const state = this.links.get(id)?.state;
    return !!state?.speaking && !state.muted && !this.volumeFor(id).muted;
  }

  volumeFor(id: PlayerId): Volume { return this.volumes.get(id) ?? { muted: false, volume: 1 }; }

  setVolume(id: PlayerId, volume: Volume): void {
    this.volumes.set(id, volume);
    const audio = this.links.get(id)?.audio;
    if (audio) this.applyVolume(audio, volume);
    this.updateIndicators();
  }

  handle(message: VoiceServerMessage, self: PlayerId): void {
    switch (message.type) {
      case 'VOICE_CHANNEL': return this.setChannel(message.channel, message.peers, message.iceServers, self);
      case 'VOICE_SIGNAL': {
        const link = this.links.get(message.from);
        if (link) this.enqueue(link, () => this.signal(link, message.data));
        return;
      }
      case 'VOICE_PEER_STATE': {
        const link = this.links.get(message.playerId);
        if (link) {
          link.state = message;
          this.updateIndicators();
        }
      }
    }
  }

  suspend(): void { this.setChannel(null, [], [], ''); }

  reset(): void {
    this.suspend();
    this.stopMic();
    this.volumes.clear();
    this.error = '';
    this.playbackBlocked = false;
  }

  setMode(mode: MicMode): void {
    this.mode = mode;
    this.release();
  }

  setHeld(source: 'space' | 'pointer', held: boolean): void {
    if (held && this.mode === 'push' && this.enabled && this.channel !== null) this.held.add(source);
    else this.held.delete(source);
    this.applyMic();
  }

  release(): void {
    this.held.clear();
    this.applyMic();
  }

  async toggleMic(): Promise<void> {
    if (this.enabled || this.requesting) {
      this.stopMic();
      return;
    }
    if (!this.channel) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.error = 'Không thể dùng mic ở địa chỉ này. Hãy mở trò chơi bằng HTTPS, localhost hoặc ứng dụng Ma Sói.';
      this.update();
      return;
    }

    this.error = '';
    this.requesting = true;
    const request = ++this.capture;
    this.update();
    this.resumePlayback();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const track = stream.getAudioTracks()[0];
      if (request !== this.capture || !track) {
        stream.getTracks().forEach((item) => item.stop());
        if (request === this.capture) throw new Error('Không có mic.');
        return;
      }
      track.enabled = false;
      this.stream = stream;
      this.enabled = true;
      this.requesting = false;
      track.onended = () => {
        if (this.stream !== stream) return;
        this.stopMic();
        this.error = 'Mic đã ngắt kết nối. Kiểm tra thiết bị rồi chọn Bật mic.';
        this.update();
      };
      for (const link of this.links.values()) this.attachTrack(link);
      this.applyMic();
      this.startMeter(stream);
    } catch (error) {
      if (request !== this.capture) return;
      this.requesting = false;
      this.error = error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name)
        ? 'Chưa có quyền dùng mic. Hãy cấp quyền trong cài đặt trình duyệt hoặc hệ thống, rồi chọn Bật mic.'
        : 'Không mở được mic. Hãy kiểm tra thiết bị và thử lại.';
      this.update();
    }
  }

  resumePlayback(): void {
    this.playbackBlocked = false;
    this.context ??= typeof AudioContext === 'undefined' ? undefined : new AudioContext();
    void this.context?.resume().catch(() => {});
    for (const link of this.links.values()) if (link.audio.srcObject) this.play(link);
    this.update();
  }

  private stopMic(): void {
    this.capture++;
    this.enabled = false;
    this.requesting = false;
    this.held.clear();
    const stream = this.stream;
    this.applyMic();
    this.stream = undefined;
    stream?.getTracks().forEach((track) => track.stop());
    for (const link of this.links.values()) this.attachTrack(link);
    window.clearInterval(this.meter);
    this.analyser?.disconnect();
    this.analyser = undefined;
    this.source?.disconnect();
    this.source = undefined;
    void this.context?.close().catch(() => {});
    this.context = undefined;
  }

  private setChannel(channel: VoiceChannel | null, peers: PlayerId[], iceServers: IceServer[], self: PlayerId): void {
    const changed = this.channel !== channel;
    if (changed) {
      this.channel = channel;
      this.held.clear();
      // Disable the outgoing track before closing or rebuilding any connections.
      if (this.stream) this.stream.getAudioTracks()[0]!.enabled = false;
      this.state = { muted: true, speaking: false };
      this.speakingAt = -Infinity;
      this.playbackBlocked = false;
    }
    for (const [id, link] of this.links) {
      if (changed || !peers.includes(id)) {
        this.links.delete(id);
        link.audio.pause();
        link.audio.srcObject = null;
        link.pc.close();
      }
    }

    let added = false;
    if (channel) {
      for (const id of peers) {
        if (id === self || this.links.has(id)) continue;
        try {
          this.link(id, self < id, iceServers);
          added = true;
        } catch {
          this.error = 'Không thể kết nối âm thanh. Hãy thử trình duyệt khác hoặc kiểm tra cấu hình máy chủ.';
          break;
        }
      }
    } else this.playbackBlocked = false;

    this.applyMic(changed || added);
    this.updateIndicators();
  }

  private link(id: PlayerId, polite: boolean, iceServers: IceServer[]): void {
    const pc = new RTCPeerConnection({ iceServers });
    const audio = new Audio();
    audio.autoplay = true;
    this.applyVolume(audio, this.volumeFor(id));
    const link: Link = {
      id, pc, audio, polite, makingOffer: false, ignoreOffer: false, settingAnswer: false,
      pending: [], restarted: false, work: Promise.resolve(),
    };
    this.links.set(id, link);
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate) return;
      const { candidate: line, sdpMid, sdpMLineIndex, usernameFragment } = candidate;
      this.sendSignal(link, { candidate: { candidate: line, sdpMid, sdpMLineIndex, usernameFragment } });
    };
    pc.ontrack = ({ track, streams }) => {
      if (track.kind !== 'audio' || this.links.get(id) !== link) return;
      audio.srcObject = streams[0] ?? new MediaStream([track]);
      this.play(link);
    };
    pc.onnegotiationneeded = () => this.enqueue(link, async () => {
      try {
        if (pc.signalingState !== 'stable') return;
        link.makingOffer = true;
        await pc.setLocalDescription();
        this.sendDescription(link);
      } finally {
        link.makingOffer = false;
      }
    });
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') link.restarted = false;
      if (pc.iceConnectionState === 'failed' && !link.polite && !link.restarted) {
        link.restarted = true;
        pc.restartIce();
      }
    };
    // One side creates the initial audio m-line. The other adopts it on the offer.
    if (!polite) this.preferOpus(pc.addTransceiver('audio', { direction: 'sendrecv' }));
    this.attachTrack(link);
  }

  private enqueue(link: Link, work: () => Promise<void>): void {
    link.work = link.work.then(async () => {
      if (this.links.get(link.id) === link) await work();
    }).catch(() => {});
  }

  private attachTrack(link: Link): void {
    const sender = link.pc.getTransceivers().find(({ receiver }) => receiver.track.kind === 'audio')?.sender;
    void sender?.replaceTrack(this.stream?.getAudioTracks()[0] ?? null).catch(() => {});
  }

  private preferOpus(transceiver: RTCRtpTransceiver): void {
    const codecs = RTCRtpSender.getCapabilities('audio')?.codecs.filter(({ mimeType }) => mimeType.toLowerCase() === 'audio/opus');
    if (codecs?.length) transceiver.setCodecPreferences?.(codecs);
  }

  private sendSignal(link: Link, data: VoiceSignal): void {
    if (this.links.get(link.id) === link) this.send({ type: 'VOICE_SIGNAL', to: link.id, data });
  }

  private sendDescription(link: Link): void {
    const description = link.pc.localDescription;
    if (description?.type === 'offer' || description?.type === 'answer') {
      this.sendSignal(link, { description: { type: description.type, sdp: description.sdp } });
    }
  }

  private async signal(link: Link, data: VoiceSignal): Promise<void> {
    const { pc } = link;
    if ('description' in data) {
      const { description } = data;
      const media = description.sdp.match(/^m=.*$/gm);
      if (media?.length !== 1 || !media[0]?.startsWith('m=audio ')) return;
      const ready = !link.makingOffer && (pc.signalingState === 'stable' || link.settingAnswer);
      link.ignoreOffer = description.type === 'offer' && !ready && !link.polite;
      if (link.ignoreOffer) {
        link.pending = [];
        return;
      }
      link.settingAnswer = description.type === 'answer';
      try { await pc.setRemoteDescription(description); }
      finally { link.settingAnswer = false; }
      if (description.type === 'offer') {
        const transceiver = pc.getTransceivers().find(({ receiver }) => receiver.track.kind === 'audio');
        if (transceiver) {
          transceiver.direction = 'sendrecv';
          this.preferOpus(transceiver);
        }
        this.attachTrack(link);
        await pc.setLocalDescription();
        this.sendDescription(link);
      }
      const pending = link.pending;
      link.pending = [];
      for (const signal of pending) if ('candidate' in signal) await pc.addIceCandidate(signal.candidate).catch(() => {});
    } else if (!link.ignoreOffer) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
      else if (link.pending.length < 128) link.pending.push(data);
    }
  }

  private play(link: Link): void {
    void link.audio.play().then(() => {
      if (this.links.get(link.id) === link && this.playbackBlocked
        && [...this.links.values()].every(({ audio }) => !audio.srcObject || !audio.paused)) {
        this.playbackBlocked = false;
        this.update();
      }
    }).catch((error: unknown) => {
      if (this.links.get(link.id) === link && error instanceof DOMException && error.name === 'NotAllowedError') {
        this.playbackBlocked = true;
        this.update();
      }
    });
  }

  private applyVolume(audio: HTMLAudioElement, { muted, volume }: Volume): void {
    audio.muted = muted || volume === 0;
    audio.volume = volume;
  }

  private applyMic(force = false): void {
    const talking = this.enabled && this.channel !== null && (this.mode === 'open' || this.held.size > 0);
    const track = this.stream?.getAudioTracks()[0];
    if (track) track.enabled = talking;
    if (!talking) this.speakingAt = -Infinity;
    this.publish({ muted: !talking, speaking: talking && this.state.speaking }, force);
    this.update();
  }

  private publish(state: PeerState, force = false): void {
    if (!force && state.muted === this.state.muted && state.speaking === this.state.speaking) return;
    this.state = state;
    if (this.channel) this.send({ type: 'VOICE_STATE', ...state });
    this.updateIndicators();
  }

  private startMeter(stream: MediaStream): void {
    if (!this.context) return;
    try {
      const analyser = this.context.createAnalyser();
      analyser.fftSize = 512;
      this.source = this.context.createMediaStreamSource(stream);
      this.source.connect(analyser);
      this.analyser = analyser;
      const samples = new Float32Array(analyser.fftSize);
      this.meter = window.setInterval(() => {
        if (!this.talking) return;
        analyser.getFloatTimeDomainData(samples);
        let power = 0;
        for (const sample of samples) power += sample * sample;
        const now = performance.now();
        if (Math.sqrt(power / samples.length) > .016) this.speakingAt = now;
        this.publish({ muted: false, speaking: now - this.speakingAt < 260 });
      }, 80);
    } catch {
      // Voice transport remains usable without a speaking indicator.
    }
  }
}
