import React, { useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import qrcode from 'qrcode-generator';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { C } from '../theme';
import { Invite, parseInvite } from '../live/invite';
import { Button } from './nativecn/Button';
import { Text as UIText } from './nativecn/Text';
import { Sub } from './ui';

export function QR({ text, size = 180 }: { text: string; size?: number }) {
  const { n, d } = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { n, d };
  }, [text]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="QRコード" style={{ backgroundColor: '#fff', padding: 10, borderRadius: 14, alignSelf: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`}><Path d={d} fill="#000" /></Svg>
    </View>
  );
}

/** カメラでLinxのQRコードを読む */
export function ScanQR({ onFound, onClose }: { onFound: (i: Invite) => void; onClose: () => void }) {
  const [perm, ask] = useCameraPermissions();
  const done = useRef(false);
  const [other, setOther] = useState(false);
  return (
    <View style={{ gap: 12 }}>
      {perm?.granted ? (
        <View style={{ width: '100%', aspectRatio: 1, borderRadius: 18, overflow: 'hidden', backgroundColor: C.ink }}>
          <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={(r) => {
              if (done.current) return;
              const i = parseInvite(r.data);
              if (!i) { setOther(true); return; }
              done.current = true;
              onFound(i);
            }} />
        </View>
      ) : (
        <View style={{ gap: 10, padding: 16, borderRadius: 18, backgroundColor: C.surface }}>
          <Text style={{ color: C.ink, lineHeight: 21 }}>{perm && !perm.canAskAgain ? 'スマホの設定で、カメラを許可してください' : 'QRコードを読むためにカメラを使います'}</Text>
          {(!perm || perm.canAskAgain) && <Button onPress={ask}><UIText>カメラを使う</UIText></Button>}
        </View>
      )}
      {other && <Sub style={{ textAlign: 'center' }}>LinxのQRコードではないみたいです</Sub>}
      <Button variant="outline" onPress={onClose}><UIText>読み取りをやめる</UIText></Button>
    </View>
  );
}
