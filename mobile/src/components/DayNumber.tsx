import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Photo } from '../data';
import { C } from '../theme';
import { PhotoView } from './ui';

/** 数字の形（Inter SemiBold、1文字=1000。w=送り幅、l/r=左右の端）。フォントを読み込まずにどの端末でも同じ形にする */
const DIGITS = [
  { w: 660, l: 50, r: 609, d: 'M330 10Q242 10 179 -34Q117 -79 83 -162Q50 -245 50 -363Q50 -481 84 -565Q117 -648 179 -693Q242 -737 330 -737Q418 -737 480 -693Q543 -648 576 -565Q609 -481 609 -363Q609 -245 576 -162Q543 -79 481 -34Q418 10 330 10ZM330 -100Q377 -100 410 -131Q443 -162 461 -220Q478 -279 478 -363Q478 -448 461 -507Q443 -566 410 -597Q377 -628 330 -628Q282 -628 249 -597Q216 -566 199 -507Q182 -448 182 -363Q182 -279 199 -220Q216 -162 249 -131Q282 -100 330 -100Z' },
  { w: 423, l: 46, r: 350, d: 'M350 -728V0H221V-611H216L46 -489V-613L206 -728Z' },
  { w: 623, l: 62, r: 563, d: 'M65 0V-94L318 -342Q354 -379 378 -407Q402 -436 414 -462Q427 -489 427 -520Q427 -554 411 -579Q395 -604 368 -617Q341 -631 306 -631Q270 -631 242 -616Q215 -602 201 -574Q186 -547 186 -510H62Q62 -579 93 -630Q125 -681 180 -709Q235 -737 308 -737Q380 -737 436 -710Q491 -683 521 -635Q552 -587 552 -526Q552 -486 537 -447Q522 -409 483 -360Q444 -312 373 -243L246 -114V-109H563V0Z' },
  { w: 636, l: 52, r: 586, d: 'M318 10Q241 10 182 -17Q123 -43 88 -90Q54 -136 52 -197H184Q186 -167 203 -146Q221 -124 251 -112Q281 -100 318 -100Q357 -100 387 -113Q417 -127 434 -152Q452 -176 452 -208Q452 -242 434 -267Q417 -292 384 -307Q351 -321 305 -321H240V-422H305Q343 -422 372 -435Q400 -449 417 -473Q433 -497 433 -528Q433 -559 419 -582Q405 -605 379 -618Q354 -631 319 -631Q286 -631 257 -619Q229 -607 211 -585Q194 -563 193 -532H67Q68 -593 102 -639Q136 -685 193 -711Q250 -737 320 -737Q393 -737 447 -710Q500 -683 530 -637Q560 -591 560 -536Q560 -475 523 -433Q487 -392 428 -378V-373Q479 -366 514 -343Q549 -319 568 -283Q586 -247 586 -202Q586 -141 551 -93Q517 -45 456 -18Q396 10 318 10Z' },
  { w: 666, l: 52, r: 617, d: 'M52 -135V-239L361 -728H447V-579H395L186 -249V-243H617V-135ZM398 0V-167L401 -214V-728H523V0Z' },
  { w: 612, l: 51, r: 562, d: 'M302 10Q230 10 175 -17Q119 -43 86 -90Q53 -137 51 -197H178Q180 -167 197 -145Q214 -122 241 -109Q269 -96 302 -96Q341 -96 371 -114Q401 -132 418 -163Q436 -195 436 -236Q436 -277 418 -310Q400 -342 369 -360Q338 -378 298 -378Q265 -378 233 -366Q202 -354 183 -333L65 -353L103 -728H524V-618H211L190 -425H194Q215 -449 252 -464Q289 -479 333 -479Q382 -479 424 -462Q466 -444 497 -411Q528 -379 545 -335Q562 -291 562 -239Q562 -167 529 -111Q496 -55 437 -22Q378 10 302 10Z' },
  { w: 640, l: 50, r: 589, d: 'M328 10Q276 10 226 -8Q177 -26 137 -67Q97 -107 74 -175Q50 -243 50 -343Q50 -437 70 -510Q90 -583 127 -633Q165 -684 217 -711Q270 -737 335 -737Q403 -737 456 -710Q509 -684 542 -637Q575 -591 583 -532H455Q444 -574 414 -599Q383 -625 335 -625Q285 -625 249 -595Q214 -565 196 -510Q177 -454 177 -377H183Q200 -409 228 -431Q255 -454 290 -466Q325 -478 364 -478Q428 -478 479 -447Q530 -417 560 -363Q589 -310 589 -240Q589 -169 557 -112Q524 -56 465 -23Q406 10 328 10ZM327 -96Q366 -96 396 -115Q427 -134 445 -166Q463 -198 463 -238Q463 -277 446 -309Q428 -340 398 -359Q368 -377 329 -377Q300 -377 275 -366Q250 -355 231 -336Q212 -316 202 -291Q192 -266 192 -237Q192 -199 209 -167Q227 -135 258 -115Q289 -96 327 -96Z' },
  { w: 576, l: 41, r: 536, d: 'M90 0 400 -613V-618H41V-728H536V-615L226 0Z' },
  { w: 640, l: 50, r: 590, d: 'M320 10Q241 10 180 -17Q119 -43 85 -90Q50 -136 50 -195Q50 -240 70 -279Q90 -317 125 -343Q159 -369 202 -376V-381Q146 -394 111 -439Q77 -484 77 -542Q77 -599 108 -643Q140 -687 195 -712Q250 -737 320 -737Q390 -737 445 -712Q500 -687 531 -643Q563 -599 563 -542Q563 -484 528 -439Q493 -394 438 -381V-376Q480 -369 515 -343Q549 -317 570 -279Q590 -240 590 -195Q590 -136 555 -90Q521 -43 459 -17Q398 10 320 10ZM320 -91Q361 -91 391 -105Q421 -119 438 -145Q455 -170 455 -204Q455 -239 438 -266Q420 -292 389 -308Q359 -324 320 -324Q281 -324 250 -308Q219 -293 202 -266Q184 -239 184 -204Q184 -170 201 -145Q217 -120 248 -105Q279 -91 320 -91ZM320 -422Q354 -422 379 -436Q405 -450 420 -474Q436 -498 436 -530Q436 -562 421 -585Q406 -608 380 -622Q354 -635 320 -635Q285 -635 259 -622Q233 -608 219 -585Q204 -562 204 -530Q204 -498 219 -474Q233 -450 260 -436Q286 -422 320 -422Z' },
  { w: 640, l: 50, r: 589, d: 'M305 10Q237 10 184 -17Q131 -43 98 -90Q65 -137 57 -197H186Q196 -155 226 -129Q257 -103 305 -103Q356 -103 391 -132Q426 -162 445 -218Q463 -273 463 -351H458Q440 -320 413 -297Q385 -275 351 -263Q316 -250 276 -250Q213 -250 161 -281Q110 -312 80 -365Q50 -419 50 -487Q50 -559 83 -616Q117 -673 176 -706Q235 -739 313 -738Q365 -738 414 -720Q463 -702 503 -661Q542 -621 566 -553Q589 -485 589 -385Q589 -292 570 -218Q550 -145 512 -94Q475 -43 423 -16Q370 10 305 10ZM311 -351Q340 -351 365 -362Q391 -373 409 -393Q428 -412 438 -438Q449 -463 449 -492Q449 -529 431 -561Q414 -593 383 -612Q353 -631 313 -631Q274 -631 244 -613Q213 -594 195 -562Q177 -530 177 -490Q177 -451 195 -419Q212 -388 242 -369Q272 -351 311 -351Z' },
];
const TOP = 742, BOTTOM = 14, H = TOP + BOTTOM; // 数字の上端と下端（ベースラインから）
const TIGHT = 45; // 2文字の間をつめる量
const MIN_W = 1040; // 「11」のように細い日も、数字が高くなりすぎないようにする最低の幅

/**
 * 画面の横幅いっぱいの日付。今日まだ撮っていなければ黒い数字、撮ると左の数字に自分の写真、
 * 右の数字に一緒に撮った人の写真が入る。1〜9日（01〜09）は自分の写真だけを2文字にまたがって入れる。
 * 写真の上に「数字の形の穴があいた白い板」を重ねて切り抜く。hold の間（ほかの画面が前にある間）は入る動きを待つ
 */
export function DayNumber({ day, photo, hold, onPress, label }:
  { day: number; photo?: Photo; hold: boolean; onPress: () => void; label: string }) {
  const [a, b] = [Math.floor(day / 10), day % 10];
  const A = DIGITS[a], B = DIGITS[b];
  const bx = A.w - TIGHT - A.l;
  const ink = bx + B.r;
  const W = Math.max(ink, MIN_W);
  const mid = (A.r - A.l + bx + B.l) / 2; // 左右の写真の境目（2つの数字のすき間のまん中）

  // 画面を開いた時にもう撮ってあれば、最初から写真を見せる
  const [shown, setShown] = useState<Photo | undefined>(photo);
  const black = useRef(new Animated.Value(photo ? 0 : 1)).current;
  useEffect(() => {
    if (hold || photo === shown) return;
    const t = setTimeout(() => {
      black.setValue(1);
      setShown(photo);
      if (photo) Animated.timing(black, { toValue: 0, duration: 700, delay: 80, useNativeDriver: true }).start();
    }, 500);
    return () => clearTimeout(t);
  }, [photo, shown, hold, black]);

  const hole = `M-20 ${-TOP - 20}H${W + 20}V${BOTTOM + 20}H-20Z`;
  const digits = glyph(A.d, -A.l) + glyph(B.d, bx);
  const box = `0 ${-TOP} ${W} ${H}`;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ width: '100%', aspectRatio: W / H }}>
      {shown && (
        <>
          {day < 10
            ? <Side photo={sides(shown)[0]} from={0} to={ink / W} />
            : sides(shown).map((p, i) => <Side key={i} photo={p} from={i ? mid / W : 0} to={i ? ink / W : mid / W} />)}
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={box}>
            <Path d={hole + digits} fill={C.bg} fillRule="evenodd" />
          </Svg>
        </>
      )}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: black }]}>
        <Svg width="100%" height="100%" viewBox={box}>
          <Path d={digits} fill={C.ink} />
        </Svg>
      </Animated.View>
    </Pressable>
  );
}

/** 数字の後ろに敷く写真。from〜to は横の位置（0〜1） */
function Side({ photo, from, to }: { photo: Photo; from: number; to: number }) {
  return (
    <View style={[s.photo, { left: `${from * 100}%`, width: `${(to - from) * 100}%` }]}>
      <PhotoView photo={photo} />
      {/* 明るい写真でも数字が読めるように、少しだけ暗くする */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.2)' }]} />
    </View>
  );
}

/** 左の数字に自分（1枚目）、右の数字に一緒に撮った人。相手が何人かいる時は、右の数字の中をみんなで分ける */
function sides(photo: Photo): [Photo, Photo] {
  if (photo.kind !== 'composite') return [photo, photo];
  const [me, ...others] = photo.parts;
  return [me, others.length === 1 ? others[0] : { kind: 'composite', parts: others }];
}

/** 文字の形を横に dx ずらす（穴あきの板は1本のパスにしないと抜けないため） */
function glyph(d: string, dx: number) {
  return d.replace(/([MLQHVZ])([^MLQHVZ]*)/g, (_, c: string, rest: string) => {
    if (c === 'Z' || c === 'V') return c + rest;
    const n = rest.trim().split(/[ ,]+/).map(Number);
    return c + n.map((v, i) => (c === 'H' || i % 2 === 0 ? v + dx : v)).join(' ');
  });
}

const s = StyleSheet.create({
  photo: { position: 'absolute', top: 0, bottom: 0, overflow: 'hidden' },
});
