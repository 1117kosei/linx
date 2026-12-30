/**
 * 遠隔リンク中の映像と声を、スマホどうしで直接つなぐ（WebRTC）。ブラウザの機能だけを使うので、今はWeb版だけで動く。
 * 合図は1往復だけ: id が小さいほうが offer を送り、もう片方が answer を返す。届かなければ送りなおす。
 */
export type Signal = { k: string; type: 'offer' | 'answer'; sdp: string };
export type LineState = 'connecting' | 'on' | 'failed';

/** ここに中継（TURN）を足せば、直接つながらない回線でもつながる */
export const ICE: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];

/** 自分あてに届いた合図を、開いている遠隔リンクの画面に渡す */
type Heard = { from: string; session: string; data: Signal };
const ears = new Set<(h: Heard) => void>();
export const hear = (h: Heard) => ears.forEach((f) => f(h));
export const listen = (f: (h: Heard) => void) => { ears.add(f); return () => { ears.delete(f); }; };

export const canVideo = () => typeof RTCPeerConnection !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

const TRY_MS = 9000, TRIES = 3;
type Line = { pc: RTCPeerConnection; k: string; video: RTCRtpSender; audio: RTCRtpSender; stream: MediaStream; timer?: ReturnType<typeof setTimeout> };

/** 1人のスマホから見た、全員とのつながり。人が増えたり抜けたりしたら setPeers を呼ぶだけ */
export class Mesh {
  private lines = new Map<string, Line>();
  private tries = new Map<string, number>();
  private waits = new Map<string, ReturnType<typeof setTimeout>>(); // offer を待つ側の、あきらめるまでの時計
  private peers: string[] = [];
  private known = new Set<string>();
  private early = new Map<string, Signal>(); // こちらの準備ができる前に届いた offer
  private video: MediaStreamTrack | null = null;
  private audio: MediaStreamTrack | null = null;
  private closed = false;

  constructor(
    private me: string,
    private send: (to: string, s: Signal) => Promise<unknown>,
    private onChange: (id: string, state: LineState | null, stream: MediaStream | null) => void,
    private ice: RTCIceServer[] = ICE,
  ) {}

  setPeers(ids: string[]) {
    this.peers = ids.filter((x) => x !== this.me);
    for (const id of [...this.known]) if (!this.peers.includes(id)) this.forget(id);
    for (const id of this.peers) if (!this.known.has(id)) { this.known.add(id); if (this.me < id) this.offer(id); else { this.wait(id); const s = this.early.get(id); if (s) this.receive(id, s); } }
    for (const l of this.lines.values()) this.limit(l);
  }

  /** 相手が画面に戻ってきたとき、つながらずに終わっていた人ともう一度ためす */
  retry() {
    for (const id of this.known) if (!this.lines.has(id)) { this.tries.delete(id); if (this.me < id) this.offer(id); else this.wait(id); }
  }

  /** カメラを切りかえたとき、ミュートしたときも、つなぎ直さずに中身だけ入れかえる */
  setTracks(video: MediaStreamTrack | null, audio: MediaStreamTrack | null) {
    this.video = video;
    this.audio = audio;
    for (const l of this.lines.values()) {
      if (!l.video) continue; // まだ offer を読んでいる途中。このあと receive が今の中身を乗せる
      l.video.replaceTrack(video).then(() => this.limit(l)).catch(() => {});
      l.audio.replaceTrack(audio).catch(() => {});
    }
  }

  async receive(from: string, s: Signal) {
    if (this.closed) return;
    if (!this.known.has(from)) { if (s.type === 'offer') this.early.set(from, s); return; }
    this.early.delete(from);
    try {
      if (s.type === 'offer' && from < this.me) {
        if (this.lines.get(from)?.k === s.k) return; // 同じ合図が2回届いた
        const l = this.open(from, s.k);
        await l.pc.setRemoteDescription({ type: 'offer', sdp: s.sdp });
        // 相手の offer にある映像と声の席に、自分のも乗せて返す
        const [a, v] = ['audio', 'video'].map((kind) => l.pc.getTransceivers().find((t) => t.receiver.track.kind === kind)!);
        for (const t of [a, v]) t.direction = 'sendrecv';
        l.audio = a.sender; l.video = v.sender;
        await Promise.all([l.audio.replaceTrack(this.audio), l.video.replaceTrack(this.video)]);
        await l.pc.setLocalDescription(await l.pc.createAnswer());
        await this.deliver(from, l, 'answer');
        this.limit(l);
      } else if (s.type === 'answer') {
        const l = this.lines.get(from);
        if (l && l.k === s.k && l.pc.signalingState === 'have-local-offer') await l.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp });
      }
    } catch { /* 送りなおしの合図を待つ */ }
  }

  close() {
    this.closed = true;
    for (const id of [...this.known]) { this.drop(id); clearTimeout(this.waits.get(id)); }
  }

  private open(id: string, k: string): Line {
    this.drop(id);
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    const l = { pc, k, stream: new MediaStream() } as Line;
    this.lines.set(id, l);
    this.onChange(id, 'connecting', null);
    pc.ontrack = (e) => { l.stream.addTrack(e.track); };
    pc.onconnectionstatechange = () => {
      if (this.lines.get(id) !== l) return;
      if (pc.connectionState === 'connected') { clearTimeout(l.timer); clearTimeout(this.waits.get(id)); this.tries.set(id, 0); this.onChange(id, 'on', l.stream); }
      if (pc.connectionState === 'failed') this.again(id);
    };
    if (this.me < id) l.timer = setTimeout(() => this.again(id), TRY_MS);
    return l;
  }

  private async offer(id: string) {
    this.tries.set(id, (this.tries.get(id) ?? 0) + 1);
    const l = this.open(id, Math.random().toString(36).slice(2));
    try {
      l.audio = l.pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
      l.video = l.pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
      await Promise.all([l.audio.replaceTrack(this.audio), l.video.replaceTrack(this.video)]);
      await l.pc.setLocalDescription(await l.pc.createOffer());
      await this.deliver(id, l, 'offer');
      this.limit(l);
    } catch { /* TRY_MS たったらもう一度 */ }
  }

  private again(id: string) {
    if (this.closed || !this.peers.includes(id)) return;
    if (this.me > id) { this.onChange(id, 'connecting', null); this.wait(id); return; }
    if ((this.tries.get(id) ?? 0) < TRIES) this.offer(id); else this.giveUp(id);
  }

  /** offer を待つ側。送る側があきらめるころまで待つ */
  private wait(id: string) {
    clearTimeout(this.waits.get(id));
    this.onChange(id, 'connecting', null);
    this.waits.set(id, setTimeout(() => this.giveUp(id), TRY_MS * (TRIES + 0.5)));
  }

  private giveUp(id: string) {
    this.drop(id);
    this.onChange(id, 'failed', null);
  }

  private forget(id: string) {
    this.drop(id);
    clearTimeout(this.waits.get(id));
    this.known.delete(id);
    this.tries.delete(id);
    this.onChange(id, null, null);
  }

  /** 道の候補を集めおわってから（長くても2秒）、1回で送る */
  private async deliver(id: string, l: Line, type: Signal['type']) {
    if (l.pc.iceGatheringState !== 'complete') {
      await new Promise<void>((ok) => {
        const t = setTimeout(ok, 2000);
        l.pc.addEventListener('icegatheringstatechange', () => { if (l.pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } });
      });
    }
    if (this.lines.get(id) === l && l.pc.localDescription) await this.send(id, { k: l.k, type, sdp: l.pc.localDescription.sdp });
  }

  /** 人数がふえるほど1人あたりの画質を下げて、電池と通信量をおさえる */
  private limit(l: Line) {
    if (!l.video) return;
    const p = l.video.getParameters();
    if (!p.encodings?.length) return;
    const n = this.peers.length;
    p.encodings[0].maxBitrate = n <= 1 ? 900_000 : n <= 3 ? 400_000 : 150_000;
    const { width = 0, height = 0 } = l.video.track?.getSettings() ?? {};
    p.encodings[0].scaleResolutionDownBy = Math.max(1, Math.min(width, height) / (n <= 1 ? 540 : n <= 3 ? 360 : 240));
    l.video.setParameters(p).catch(() => {});
  }

  private drop(id: string) {
    const l = this.lines.get(id);
    if (!l) return;
    clearTimeout(l.timer);
    this.lines.delete(id);
    l.pc.close();
  }
}
