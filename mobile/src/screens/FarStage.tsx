import React, { createElement, useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { C } from '../theme';
import type { Friend } from '../data';
import { Avatar, SHOT } from '../components/ui';
import type { FarLine, Side } from '../live/useFarCall';

/** ブラウザの映像。mute=自分のほう（自分の声は出さない） */
function Video({ stream, mirror, mute }: { stream: MediaStream; mirror?: boolean; mute?: boolean }) {
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    el.srcObject = stream;
    el.muted = !!mute;
    const play = () => { el.play().catch(() => {}); };
    play();
    // 音つきの映像は、画面にさわるまで始められないブラウザがある
    document.addEventListener('pointerdown', play);
    return () => { document.removeEventListener('pointerdown', play); el.srcObject = null; };
  }, [stream, mute]);
  return createElement('video', { ref: v, autoPlay: true, playsInline: true, style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: mirror ? 'scaleX(-1)' : undefined } });
}

type Box = { left: number; top: number; width: number; height: number };
const GAP = 4;
/** 話しているとき: 上から順に、ます目に分ける（2人なら上と下で半分ずつ、自分は最後） */
function grid(n: number, w: number, h: number): Box[] {
  const rows = n <= 3 ? Array.from({ length: n - (n > 2 ? 1 : 0) }, (_, i) => (n > 2 && i ? 2 : 1)) : n === 4 ? [2, 2] : n <= 6 ? rowsBy(n, 3) : rowsBy(n, 4);
  const high = (h - GAP * (rows.length - 1)) / rows.length;
  return rows.flatMap((k, r) => Array.from({ length: k }, (_, i) => ({ left: i * ((w + GAP) / k), top: r * (high + GAP), width: (w - GAP * (k - 1)) / k, height: high })));
}
const rowsBy = (n: number, rows: number) => Array.from({ length: rows }, (_, i) => Math.floor((n + i) / rows));
/** 撮るとき: 並びは話しているときのまま、写真に入る範囲（3:4）だけを見せる */
const framed = (b: Box): Box => { const width = Math.floor(Math.min(b.width, b.height * SHOT)), height = Math.round(width / SHOT); return { left: b.left + (b.width - width) / 2, top: b.top + (b.height - height) / 2, width, height }; };

/** 遠隔リンクのビデオ通話の映像。people は自分が最後。撮る画面に変わっても映像は作り直さない（声が途切れないように） */
export function FarStage({ people, mine, lines, away, shoot, width, height }: { people: Friend[]; mine: { stream: MediaStream; side: Side } | null; lines: Record<string, FarLine>; away: string[]; shoot: boolean; width: number; height: number }) {
  const n = people.length;
  if (!width || !n) return null;
  const boxes = shoot ? grid(n, width, height).map(framed) : grid(n, width, height);
  return (
    <View style={{ width, height, borderRadius: shoot ? 0 : 22, overflow: 'hidden' }}>
      {people.map((f, i) => {
        const own = i === n - 1, line = lines[f.id], gone = away.includes(f.id);
        const stream = own ? mine?.stream : line?.stream;
        const note = own ? '' : gone ? '画面が閉じています' : line?.state === 'failed' ? '映像と声がつながりませんでした。写真は撮れます' : line?.state === 'on' ? '' : 'つないでいます…';
        return (
          <View key={f.id} style={[st.tile, boxes[i], shoot && { borderRadius: 16 }]}>
            {stream && <Video stream={stream} mirror={own && mine?.side === 'front'} mute={own} />}
            {!own && !!note && (
              <View style={[StyleSheet.absoluteFill, st.wait]}>
                <Avatar f={f} size={64} />
                <Text style={st.note}>{note}</Text>
              </View>
            )}
            <Text numberOfLines={1} style={st.name}>{own ? 'あなた' : f.name}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function MicIcon({ on }: { on: boolean }) {
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={on ? C.ink : C.bg} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
      {!on && <Path d="M4 4l16 16" />}
    </Svg>
  );
}

const st = StyleSheet.create({
  tile: { position: 'absolute', overflow: 'hidden', backgroundColor: C.surface2 },
  wait: { alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12, backgroundColor: C.surface2 },
  note: { color: C.ink, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  name: { position: 'absolute', left: 10, bottom: 10, maxWidth: '85%', color: '#fff', fontSize: 12, fontWeight: '700', backgroundColor: 'rgba(0,0,0,.5)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
});
