/* 日付が主役の3案で共通: 撮る前はふつうの数字、リンクして撮ると自分の写真が数字の中に入る */
let mine = null;
/* 写真を小さくし、明るすぎる写真は少し暗くして数字が読めるようにする */
const prep = (im) => { const k = Math.min(1, 1100 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = im.naturalWidth * k; c.height = im.naturalHeight * k; x.drawImage(im, 0, 0, c.width, c.height);
  const s = document.createElement('canvas'); s.width = s.height = 16; const y = s.getContext('2d'); y.drawImage(c, 0, 0, 16, 16);
  const d = y.getImageData(0, 0, 16, 16).data; let l = 0; for (let i = 0; i < d.length; i += 4) l += (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 256 / 255;
  return { url: c.toDataURL('image/jpeg', .86), dark: Math.max(.12, Math.min(.55, (l - .5) * 1.3)) }; };
const shot = async (src) => {
  let p; try { p = await new Promise((ok, no) => { const im = new Image(); im.onload = () => { try { ok(prep(im)); } catch { ok({ url: im.src, dark: .1 }); } }; im.onerror = no; im.src = src; }); } catch { toast('この写真は読み込めませんでした'); return; }
  const n = $('.num'); shut();
  mine = { id: `me${POSTS.length}`, who: ['me', 'mio'], title: 'きょうの投稿', text: '', ago: 0, re: [], cm: [], src: [p.url, 'photos/s01_0.jpg'] };
  POSTS.unshift(mine);
  $('#feed').insertAdjacentHTML('afterbegin', ART(mine));
  scrollTo({ top: 0, behavior: 'smooth' });
  n.classList.remove('has'); void n.offsetWidth;
  n.style.setProperty('--ph', `linear-gradient(rgb(0 0 0/${p.dark}),rgb(0 0 0/${p.dark})),url("${p.url}")`);
  setTimeout(() => { n.classList.add('has'); n.ariaLabel = '12月22日 火曜日。押すと今日の自分の写真を見る'; toast('今日の写真が日付に入りました'); }, 350);
};
self.onLink = () => sheet(`<h2>今日会った人とリンクして撮る</h2><p>スマホを重ねて振ると、みんなで同時に撮れます</p><button class="main" data-try>撮ったことにする（見本の写真）</button><label class="own">自分の写真で試す<input type="file" id="own" accept="image/*"></label><p>写真はこの画面の中だけで使い、どこにも送りません</p>`);
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-try]')) shot('photos/s01_1.jpg');
  if (e.target.closest('.num')) { if (!mine) onLink(); else { sheet(`<h2>${names(mine)}</h2><div class="mineph"><img alt="自分が撮った写真"></div><button class="main" data-x>とじる</button>`); $('.mineph img').src = mine.src[0]; } }
});
document.addEventListener('change', (e) => { if (e.target.id !== 'own' || !e.target.files[0]) return; const u = URL.createObjectURL(e.target.files[0]); shot(u).finally(() => URL.revokeObjectURL(u)); });
