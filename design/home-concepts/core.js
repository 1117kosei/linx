/* 4案で共通の中身とふるまい。見た目は各案の HTML に書く。
   中身は mobile/src/data.ts のダミーデータと同じ（比較のため日付は 12.22 に固定） */
const F = {
  yui: { n: 'ゆい', c: '#12B886' }, haruto: { n: 'はると', c: '#3B5BFF' }, mio: { n: 'みお', c: '#B06BFF' }, ren: { n: 'れん', c: '#FF7A45' },
  sota: { n: 'そうた', c: '#F0A21A' }, sakura: { n: 'さくら', c: '#FF5C8A' }, hinata: { n: 'ひなた', c: '#22B8CF' }, kaito: { n: 'かいと', c: '#94D82D' },
  riku: { n: 'りく', c: '#E64980' }, aoi: { n: 'あおい', c: '#4C6EF5' }, itsuki: { n: 'いつき', c: '#7950F2' }, me: { n: 'あなた', c: '#7D92FF' },
};
const DATE = '12.22';
const POSTS = [
  { id: 'p1', who: ['yui', 'hinata'], title: '膝の上の猫', text: 'ひなたの家の猫が初めて膝に乗ってくれた。今日は動けない', ago: 8, s: '00', re: ['heart', 'star'], cm: [['ren', 'それは動けないやつ'], ['hinata', 'うちの子えらい']] },
  { id: 'p2', who: ['mio', 'haruto'], title: 'フットサル観戦', text: '', ago: 120, s: '09', re: ['heart', 'heart', 'star'], cm: [] },
  { id: 'p3', who: ['ren', 'kaito', 'sota'], title: '1曲、弾けた', text: 'スタジオでずっと練習してた曲、3人で最後まで弾けた', ago: 60, s: '07', re: ['star'], cm: [['yui', '今度聴かせて！']] },
  { id: 'p4', who: ['aoi', 'itsuki'], title: 'レポート完走', text: '図書館で2人でレポート提出した。ちょっと寝る', ago: 130, s: '04', re: [], cm: [] },
  { id: 'p5', who: ['sakura', 'yui', 'mio', 'riku'], title: '誕生日ケーキ', text: 'みんなありがとう！', ago: 200, s: '08', re: ['heart', 'heart', 'heart'], cm: [] },
];
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (t) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const post = (id) => POSTS.find((p) => p.id === id);
const img = (p, i) => (p.src ? p.src[i] : `photos/s${p.s}_${i}.jpg`);
const ago = (m) => (m <= 0 ? 'たった今' : m < 60 ? `${m}分前` : `${Math.floor(m / 60)}時間前`);
const names = (p) => (p.who.length > 1 ? `${F[p.who[0]].n} × ${p.who.slice(1).map((w) => F[w].n).join('・')}` : F[p.who[0]].n);
const av = (id) => `<i class="av" style="--c:${F[id].c}">${F[id].n[0]}</i>`;
const pile = (ids) => `<span class="pile">${ids.map(av).join('')}</span>`;

/* ロゴ: 今のロゴと同じ「2つの輪＋linx」。形は変えず色だけ --l1 --l2 で変える */
const LOGO = `<span class="logo" role="img" aria-label="linx"><svg viewBox="0 0 38 24"><circle cx="13.2" cy="12" r="8.4"/><circle class="r2" cx="24.8" cy="12" r="8.4"/></svg><b>linx</b></span>`;
/* リンクのボタン: ふだんは離れた2つの輪、押すとカチッとはまる */
const RINGS = `<span class="rings" aria-hidden="true"><i></i><i></i></span>`;
const S = {
  add: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 19c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5M18.5 8v6M15.5 11h6"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
  today: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  sky: '<path d="M12 3.5l2.2 5.1 5.3.4-4 3.6 1.2 5.3L12 15.1l-4.7 2.8 1.2-5.3-4-3.6 5.3-.4z"/>',
  chat: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4 3.5V17a2 2 0 0 1-2-2zM8.5 9h7M8.5 12.5h4.5"/>',
  me: '<circle cx="12" cy="8.5" r="4"/><path d="M4 20c.8-4 4-6 8-6s7.2 2 8 6"/>',
  heart: '<path d="M12 20.4C5 15.8 1.8 11.8 3.3 7.4 4.9 3.4 10 2.9 12 7c2-4.1 7.1-3.6 8.7.4C22.2 11.8 19 15.8 12 20.4z"/>',
  star: '<path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3-4.8-4.3 6.4-.7z"/>',
  go: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const ic = (k, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${S[k]}</svg>`;
const STATUS = `<div class="status" aria-hidden="true"><b>21:41</b><span><svg viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx=".8"/><rect x="5" y="5.5" width="3" height="6.5" rx=".8"/><rect x="10" y="3" width="3" height="9" rx=".8"/><rect x="15" y="0" width="3" height="12" rx=".8"/></svg><svg viewBox="0 0 17 12"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M1.6 4.3a9.800 9.8 0 0 1 13.8 0M4.200 7a6.100 6.1 0 0 1 8.6 0"/></g><circle cx="8.5" cy="10" r="1.6"/></svg><svg class="bat" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.6" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="17" height="9" rx="2.2"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2z" opacity=".5"/></svg></span></div>`;
const tabs = (center = '', icons = true) => {
  const t = (k, l) => `<button data-tab="${k}" ${k === 'today' ? 'aria-current="page"' : ''}>${icons ? ic(k) : ''}<span>${l}</span></button>`;
  return `<nav>${t('today', 'きょう')}${t('sky', 'Sky')}${center}${t('chat', 'チャット')}${t('me', 'プロフィール')}</nav><div class="home" aria-hidden="true"></div>`;
};
const chain = (p) => `<span class="chain" data-re="${p.id}">${chainIn(p)}</span>`;
const chainIn = (p) => `${(p.re.length ? p.re : ['heart']).map((k, i) => ic(k, p.mine != null && i === p.re.length - 1 ? 'mine' : p.re.length ? '' : 'none')).join('')}<b>${p.re.length}</b>`;
const comments = (p) => `<button class="cm" data-cm="${p.id}">${cmIn(p)}</button>`;
const cmIn = (p) => `${p.cm.slice(-2).map(([w, t]) => `<span class="c"><b>${F[w].n}</b><em>${esc(t)}</em></span>`).join('')}<span class="add">${p.cm.length ? 'コメントする…' : 'コメントを追加…'}</span>`;
const aim = (p) => `<button class="aim" data-aim="${p.id}" aria-label="ハートを送る。下に引っぱって離す。タップで星に切り替え">${ic('heart')}</button>`;

/* ---------- ふるまい ---------- */
let toastT;
const toast = (t) => { const e = $('.toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1800); };
const sheet = (h) => { $('.toast').classList.remove('on'); $('.sheet>div').innerHTML = h; $('.sheet').classList.add('on'); };
const shut = () => $('.sheet').classList.remove('on');

function sendReaction(id, shape, from) {
  const p = post(id), ph = $(`[data-photo="${id}"]`), a = from.getBoundingClientRect(), b = ph.getBoundingClientRect();
  const f = document.createElement('div');
  f.className = 'fly'; f.innerHTML = ic(shape);
  f.style.cssText = `left:${a.left + a.width / 2}px;top:${a.top + a.height / 2}px`;
  document.body.append(f);
  const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = Math.max(b.top, 60) / 2 + Math.min(b.bottom, innerHeight - 90) / 2 - a.top - a.height / 2;
  f.animate([{ transform: 'translate(-50%,-50%) scale(.4)' }, { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(1.6) rotate(360deg)`, opacity: 1, offset: .6 },
    { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(2.3) rotate(360deg)`, opacity: 0 }], { duration: 800, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => f.remove();
  if (p.mine != null) p.re.pop();
  p.mine = shape; p.re.push(shape);
  $(`[data-re="${id}"]`).innerHTML = chainIn(p);
  from.classList.add('sent');
  toast(`${p.who.map((w) => F[w].n).join('・')}に${shape === 'heart' ? 'ハート' : '星'}を送った！`);
}
function bindAim(el) {
  let y0 = null, d = 0, shape = 'heart';
  el.addEventListener('pointerdown', (e) => { y0 = e.clientY; d = 0; el.setPointerCapture(e.pointerId); el.style.transition = 'none'; });
  el.addEventListener('pointermove', (e) => { if (y0 == null) return; d = Math.max(0, Math.min(80, e.clientY - y0)); el.style.translate = `0 ${d}px`; });
  const up = () => {
    if (y0 == null) return; y0 = null;
    el.style.transition = 'translate .35s cubic-bezier(.3,1.8,.5,1)'; el.style.translate = '0 0';
    if (d > 30) sendReaction(el.dataset.aim, shape, el);
    else if (d < 6) { shape = shape === 'heart' ? 'star' : 'heart'; el.innerHTML = ic(shape); toast(`${shape === 'heart' ? 'ハート' : '星'}にしました（下に引っぱって離すと送れる）`); }
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { d = 10; up(); });
}
const LINK = () => sheet(`<h2>今日会った人とリンクして撮る</h2><p>スマホを重ねて振ると、みんなで同時に撮れます</p><div class="snap">${RINGS}</div><button class="main" data-x>とじる</button>`);
function wire() {
  document.body.insertAdjacentHTML('beforeend', `<div class="toast" role="status"></div><div class="sheet"><div role="dialog" aria-modal="true"></div></div>`);
  $$('.aim').forEach(bindAim);
  document.addEventListener('click', (e) => {
    const t = e.target, on = (q) => t.closest(q);
    let b;
    if (t.classList.contains('sheet') || on('[data-x]')) shut();
    else if ((b = on('[data-wish]'))) {
      const later = b.dataset.wish === 'haruto', who = later ? 'はると' : 'さくら・りく';
      sheet(`<h2>${who}に寄せ書き</h2><p>${later ? '明後日の誕生日に届きます' : '6人がお祝い中'}</p><textarea id="wish-text" placeholder="お祝いのことばを書く" aria-label="寄せ書き"></textarea><button class="main" data-sent="${b.dataset.wish}">${later ? '寄せ書きを予約' : '寄せ書きを送る'}</button>`);
    } else if ((b = on('[data-sent]'))) {
      const later = b.dataset.sent === 'haruto';
      $$(`[data-wish="${b.dataset.sent}"] .wl`).forEach((x) => { x.textContent = later ? '予約済み' : '送りました'; });
      shut(); toast(later ? '寄せ書きを予約しました' : '寄せ書きを送りました');
    } else if ((b = on('[data-cm]'))) {
      const p = post(b.dataset.cm);
      sheet(`<h2>コメント</h2><div class="cl">${p.cm.map(([w, x]) => `<div>${av(w)}<span><b>${F[w].n}</b>${esc(x)}</span></div>`).join('') || '<p>まだコメントはありません</p>'}</div><textarea id="cm-text" placeholder="コメントを書く…" aria-label="コメント"></textarea><button class="main" data-csend="${p.id}">送る</button>`);
    } else if ((b = on('[data-csend]'))) {
      const v = $('#cm-text').value.trim(); if (!v) return;
      const p = post(b.dataset.csend); p.cm.push(['me', v]); const c = $(`[data-cm="${p.id}"]`); c.innerHTML = c.classList.contains('sub') ? `コメント${p.cm.length}` : cmIn(p); shut();
    } else if ((b = on('[data-link]'))) { b.classList.add('in'); setTimeout(() => { (self.onLink || LINK)(); b.classList.remove('in'); }, 260); }
    else if ((b = on('[data-tab]'))) b.dataset.tab === 'today' ? scrollTo({ top: 0, behavior: 'smooth' }) : toast('この比較ページで動くのはホーム画面だけです');
    else if (on('[data-top]')) toast('この比較ページで動くのはホーム画面だけです');
  });
}
