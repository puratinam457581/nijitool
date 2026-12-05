(() => {
  'use strict';
  const C7 = ['#E5333A','#F08A24','#F5C518','#1EA86B','#1E88E5','#2F3C9E','#8E44AD'];
  const CL = {
    sol:    { c: '#E8457A', d: '#B8285A', n: 'ソル' },
    luna:   { c: '#2F6FDB', d: '#1F4FA8', n: 'ルナ' },
    comet:  { c: '#13A79E', d: '#0B7A73', n: 'コメット' },
    stella: { c: '#F2B705', d: '#8A6800', n: 'ステラ' },
  };
  const seq = ['sol', 'luna', 'comet', 'stella'];
  const $ = (id) => document.getElementById(id);
  const mini = (cls, k) => ({
    bg: `linear-gradient(180deg, color-mix(in oklch, ${C7[k % 7]} 75%, white) 0 46%, #fff 46% 100%)`,
    bd: `1.5px solid ${CL[cls].c}`,
  });
  const emptyCard = { bg: '#E3EAF2', bd: '1px dashed #C3D0DE' };
  const deck = (n) => Array.from({ length: 50 }, (_, i) => (i < n ? mini('luna', (i * 3) % 7) : emptyCard));
  const cell = (d, extra = '') => `<i style="background:${d.bg};border:${d.bd};${extra}"></i>`;

  /* ---- nav ---- */
  const NAV = ['HOME', 'CARDS', 'DECKS', 'GUIDE', 'SETTINGS'];
  $('gnav').innerHTML = NAV.map((t, i) =>
    `<a href="${i === 0 ? '#top' : '#' + t.toLowerCase()}" class="${i === 0 ? 'on' : ''}">${t}<span></span></a>`).join('');
  $('ft-nav').innerHTML = NAV.map((t, i) => `<a href="${i === 0 ? '#top' : '#' + t.toLowerCase()}">${t}</a>`).join('');

  /* ---- 7-color bits ---- */
  const bars = (grad) => C7.map(c => `<i style="background:${grad(c)}"></i>`).join('');
  $('hero-bars').innerHTML = bars(c => `linear-gradient(90deg,transparent,${c} 40%,transparent)`);
  $('cta-bars').innerHTML = bars(c => `linear-gradient(90deg,transparent,${c} 40%,transparent)`);
  $('data-bars').innerHTML = bars(c => `linear-gradient(90deg,transparent,${c})`);
  $('badge-lit').innerHTML = C7.map((c, i) => `<i style="background:${c};animation-delay:${(0.15 + i * 0.09).toFixed(2)}s"></i>`).join('');
  $('cta-chips').innerHTML = C7.map(c => `<i style="background:${c}"></i>`).join('');

  /* ---- tool-screen mock in hero ---- */
  const cand = Array.from({ length: 12 }, (_, i) => {
    const badge = i % 4 === 1 ? '2/4' : (i === 5 ? '4/4' : '');
    const m = mini('luna', i + 2);
    return `<i style="background:${m.bg};border:${m.bd};opacity:${i === 5 ? .4 : 1}">${badge ? `<b>${badge}</b>` : ''}</i>`;
  }).join('');
  $('hero-mock').innerHTML = `
    <div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="url">nijitool / decks / edit</span></div>
    <div class="nav"><span class="l"><img src="assets/nijitool-icon.png" alt=""><b>NIJITOOL</b></span><span class="r"><span>HOME</span><span>CARDS</span><span style="color:#1E88E5">DECKS</span><span>GUIDE</span><span>SETTINGS</span></span></div>
    <div class="body">
      <div class="col">
        <div class="dh"><div class="ch"></div><span class="t">無題のデッキ</span><span class="n">47<span>/50</span></span><span class="ic"><i></i><i></i><i></i></span></div>
        <div class="warn"><b>! 違反 1件</b>あと3枚足りません</div>
        <div class="cards10">${deck(47).map(d => cell(d)).join('')}</div>
      </div>
      <div class="col r">
        <div class="search"><i></i>カード名・効果・#タグ</div>
        <div class="chips"><span class="a">絞り込み 2</span><span class="b">↑↓ Lv順</span></div>
        <div class="cards4">${cand}</div>
      </div>
    </div>`;

  /* ---- floating dummy cards (with image drop slots) ---- */
  const big = (cls, name, lv, power, dots, x) => ({
    color: CL[cls].c, dark: CL[cls].d, cls: CL[cls].n, name, lv, power, dots: dots.map(i => C7[i]),
    art: `radial-gradient(circle at 72% 32%, rgba(255,255,255,.55) 0 16%, transparent 17%), repeating-linear-gradient(-45deg, rgba(255,255,255,.16) 0 6px, transparent 6px 14px), linear-gradient(150deg, ${CL[cls].c}, color-mix(in oklch, ${CL[cls].c} 55%, #0B2B4C))`,
    ...x,
  });
  const floatCard = (c) => `
    <div class="fcard" style="left:${c.x};top:${c.y};width:${c.w};transform:${c.tf}"><div style="animation-delay:${c.d}">
      <div class="face">
        <div class="art" style="background:${c.art}"></div>
        <div class="lv">${c.lv}</div>
        <div class="info">
          <div class="cls" style="color:${c.dark}"><i style="background:${c.color}"></i>${c.cls}</div>
          <div class="nm">${c.name}</div><div class="tx"></div>
          <div class="ft2"><div class="dots">${c.dots.map(d => `<i style="background:${d}"></i>`).join('')}</div><span class="pw">${c.power}</span></div>
        </div>
        <div class="drop-slot" data-slot="${c.slot}" data-label="カード画像"></div>
      </div>
    </div></div>`;
  $('hero-cards').innerHTML = [
    big('luna', 'ライバーカード', 6, '14,000', [4, 6], { x: '640px', y: '470px', w: '140px', tf: 'rotate(-12deg)', d: '.4s', slot: 'hero-card-1' }),
    big('sol', 'イベントカード', 3, '—', [0], { x: '1110px', y: '60px', w: '130px', tf: 'rotate(12deg)', d: '1.6s', slot: 'hero-card-2' }),
  ].map(floatCard).join('');
  $('cta-cards').innerHTML = [
    big('comet', 'ライバーカード', 4, '11,000', [3, 4], { x: '760px', y: '200px', w: '150px', tf: 'rotate(-14deg)', d: '.8s', slot: 'cta-card-1' }),
    big('stella', 'ライバーカード', 5, '12,000', [2, 1], { x: '1060px', y: '150px', w: '150px', tf: 'rotate(12deg)', d: '2s', slot: 'cta-card-2' }),
    big('luna', 'チャンネルカード', 0, '—', [4, 5, 6], { x: '900px', y: '110px', w: '170px', tf: 'rotate(-2deg)', d: '0s', slot: 'cta-card-3' }),
  ].map(floatCard).join('');

  /* ---- features ---- */
  const list14 = Array.from({ length: 14 }, (_, i) => {
    const own = [3, 1, 0, 4, 2, 0, 1, 3, 4, 0, 2, 1, 3, 2][i];
    const m = mini(seq[i % 4], i);
    return `<i style="background:${m.bg};border:${m.bd};opacity:${own ? 1 : .7}"><b style="background:${own ? 'rgba(11,43,76,.9)' : '#9AA8B8'}">×${own}</b></i>`;
  }).join('');
  const shots = {
    list: `
      <div class="lst-top"><div class="s"><i></i>カードを検索</div><span class="f">絞り込み 2</span><span class="o">↑↓ カード番号</span></div>
      <div class="lst-tags"><span class="t">ルナ ×</span><span class="t">Lv 3〜5 ×</span><span class="c">すべて解除</span><span class="n">128件</span></div>
      <div class="cards7">${list14}</div>`,
    deck: `
      <div class="deckbar"><div class="ch"></div><span class="t">ルナ速攻デッキ</span><span class="ok">✓ ルールOK</span><span class="n">50/50<i></i></span></div>
      <div class="cards10 g5">${deck(50).map(d => cell(d)).join('')}</div>`,
    battle: `
      <div class="battle"><div class="c"></div><span class="vs">VS</span><div class="c"></div><span class="cm">COMING IN v2</span></div>`,
    guide: ['はじめに', 'カードを探す', '所持枚数を記録する', 'デッキを組む']
      .map((t, i) => `<div class="guide-row"><span class="n">0${i + 1}</span><span class="t">${t}</span></div>`).join(''),
  };
  const FEATS = [
    { no: '01', t: 'カードリスト', b: '全カードを検索・絞り込み。所持枚数も記録できる', cta: 'カード一覧へ →', href: '#cards', shot: 'list' },
    { no: '02', t: 'デッキ制作', b: 'チャンネルを選んで50枚を組む。ルールは自動でチェック', cta: 'デッキ一覧へ →', href: '#decks', shot: 'deck', rev: true },
    { no: '03', t: '対戦', b: '組んだデッキで対戦', cta: '準備中', shot: 'battle', off: true },
    { no: '04', t: '使い方', b: 'はじめての方へ。ひと通りの使い方をまとめて紹介', cta: '使い方を見る →', href: '#guide', shot: 'guide', rev: true },
  ];
  $('feat-list').innerHTML = FEATS.map(f => `
    <div class="feat${f.rev ? ' rev' : ''}${f.off ? ' off' : ''}">
      <div class="txt">
        <div class="no"><b>${f.no}</b><span>POINT</span></div>
        <h3>${f.t}${f.off ? '<em>準備中</em>' : ''}</h3>
        <p>${f.b}</p>
        ${f.off ? `<span class="go off" aria-disabled="true">${f.cta}</span>` : `<a class="go" href="${f.href}">${f.cta}</a>`}
      </div>
      <div class="shot"><div class="panel">${shots[f.shot]}</div></div>
    </div>`).join('');

  /* ---- data ---- */
  const SETS = [
    { code: 'NJ-BP02', name: 'ブースターパック 第2弾', date: '2026.11.28', n: '120', c: C7[6], latest: true },
    { code: 'NJ-SD05', name: 'スターターデッキ ステラ', date: '2026.11.28', n: '24', c: C7[2], latest: true },
    { code: 'NJ-BP01', name: 'ブースターパック 第1弾', date: '2026.07.17', n: '120', c: C7[4] },
    { code: 'NJ-SD01–04', name: 'スターターデッキ 4種', date: '2026.03.20', n: '96', c: C7[3] },
    { code: 'NJ-PR', name: 'プロモーションカード', date: '—', n: '52', c: C7[0] },
  ];
  $('sets').innerHTML = SETS.map(s => `
    <div class="row"><span class="code"><i style="background:${s.c}"></i>${s.code}</span>
    <span class="nm">${s.name}${s.latest ? '<em>最新</em>' : ''}</span>
    <span class="dt">${s.date}</span><span class="cnt">${s.n}</span></div>`).join('');

  /* ================= image drop slots =================
     Drag & drop (or click) an image onto a dummy card to replace it.
     Images persist in this browser via IndexedDB. */
  const DB = 'nijitool-slots', STORE = 'images';
  const openDb = () => new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const idb = (mode, fn) => openDb().then(db => new Promise((res, rej) => {
    const tx = db.transaction(STORE, mode), req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => res(req.result);
    tx.onerror = () => rej(tx.error);
  })).catch(() => undefined);

  document.querySelectorAll('.drop-slot').forEach(el => {
    const id = el.dataset.slot;
    el.innerHTML = `<img alt=""><div class="hint">${el.dataset.label}<br>ドロップで差し替え</div><button class="clear" type="button" aria-label="画像を元に戻す">×</button><input type="file" accept="image/*">`;
    const img = el.querySelector('img'), input = el.querySelector('input');
    let url = null;
    const show = (blob) => {
      if (url) URL.revokeObjectURL(url);
      url = blob ? URL.createObjectURL(blob) : null;
      img.src = url || '';
      el.classList.toggle('filled', !!blob);
    };
    const accept = (file) => {
      if (!file || !file.type.startsWith('image/')) return;
      show(file);
      idb('readwrite', s => s.put(file, id));
    };
    idb('readonly', s => s.get(id)).then(b => b && show(b));
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('over'); accept(e.dataTransfer.files[0]); });
    el.addEventListener('click', e => {
      if (e.target.closest('.clear')) { show(null); idb('readwrite', s => s.delete(id)); return; }
      input.click();
    });
    input.addEventListener('click', e => e.stopPropagation());
    input.addEventListener('change', () => { accept(input.files[0]); input.value = ''; });
  });
})();
