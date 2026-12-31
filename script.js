(function () {
  'use strict';
  var sp = window.matchMedia('(max-width:760px)'), tab = window.matchMedia('(max-width:1000px)');
  var calm = window.matchMedia('(prefers-reduced-motion:reduce)').matches || (navigator.connection && navigator.connection.saveData);

  /* 画面と回線に合う映像を選ぶ。大きく細かい画面で、なめらかに再生できる機械には4K、それ以外は2560、回線が細いときは軽い映像 */
  function pick(name, small) {
    var base = 'video/' + name, plain = base + (small ? '-sp.mp4' : '.mp4'), net = navigator.connection;
    var wide = window.innerWidth * (window.devicePixelRatio || 1);
    var list = small ? [['-sp.hevc.mp4', 'hvc1.2.4.L123.B0', 1080, 1440]]
      : [['-4k.av1.mp4', 'av01.0.12M.10', 3840, 1858], ['-4k.hevc.mp4', 'hvc1.2.4.L150.B0', 3840, 1858]];
    if (!small && net && net.effectiveType && net.effectiveType !== '4g') return Promise.resolve(base + '-lite.mp4');
    if (!navigator.mediaCapabilities || (!small && wide < 2000)) return Promise.resolve(plain);
    return list.reduce(function (p, f) {
      return p.then(function (hit) {
        return hit || navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType: 'video/mp4; codecs="' + f[1] + '"', width: f[2], height: f[3], bitrate: small ? 3e6 : 8e6, framerate: 30 } })
          .then(function (i) { return i.supported && i.smooth && i.powerEfficient ? base + f[0] : ''; }, function () { return ''; });
      });
    }, Promise.resolve('')).then(function (hit) { return hit || plain; });
  }

  /* 背景の映像：見えているときだけ動かす。「動きを減らす」設定・データ節約中は写真のまま */
  document.querySelectorAll('[data-film]').forEach(function (v) {
    var box = v.closest('section'), btn = box.querySelector('[data-stop]'), stopped = false, seen = false;
    var small = box.className === 'sora' ? tab.matches : sp.matches; /* 空撮は、タブレットでも正方形の映像 */
    /* 最初の画面の写真はすぐ、下の空撮の写真は近づいてから読む */
    function still() { v.poster = small ? v.dataset.posterSp : v.dataset.poster; }
    if (box.classList.contains('hero')) still();
    else new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { still(); o.disconnect(); } }, { rootMargin: '1000px 0px' }).observe(box);
    if (calm) return;
    /* 映像は、文字と写真が出そろってから読み始める */
    var ready = new Promise(function (ok) {
      if (document.readyState === 'complete') ok(); else window.addEventListener('load', ok);
    }).then(function () { return pick(v.dataset.filmName, small); });
    function play() {
      ready.then(function (src) {
        if (!v.src) v.src = src;
        if (stopped || !seen) return;
        var p = v.play(); if (p) p.catch(function () { if (!stopped && seen) btn.hidden = true; });
      });
    }
    v.addEventListener('playing', function () { btn.hidden = false; });
    /* 読み込みが追いつかず3秒止まったら、軽い映像に替えて続きから流す */
    var wait = 0;
    if (!small) v.addEventListener('waiting', function () {
      clearTimeout(wait);
      wait = setTimeout(function () {
        var t = v.currentTime; if (v.src.indexOf('-lite') > 0 || v.readyState > 2 || !seen || stopped) return;
        v.src = 'video/' + v.dataset.filmName + '-lite.mp4'; v.currentTime = t; play();
      }, 3000);
    });
    btn.addEventListener('click', function () {
      stopped = !stopped;
      if (stopped) v.pause(); else play();
      btn.textContent = stopped ? '映像を動かす' : '映像を止める';
    });
    new IntersectionObserver(function (es) {
      seen = es[0].isIntersecting;
      if (seen && !stopped) play(); else if (!seen) v.pause();
    }, { threshold: 0.15 }).observe(box);
  });

  /* 最初の画面のテロップ：いま流れている作品の名前を出す（秒は video/hero.mp4 のカットに合わせる） */
  var telop = document.querySelector('[data-telop]'), film = document.querySelector('.hero [data-film]');
  var cuts = [
    [0, '日本遺産 南国宮崎の古墳景観', '2024年の作品から'],
    [4.8, '宮崎県西都市 就農PR動画', '2022年の作品から'],
    [7.3, '宮ノ下そうめん流し', '2023年の作品から'],
    [10.3, '日本遺産 南国宮崎の古墳景観', '2024年の作品から']
  ], now = 0;
  film.addEventListener('timeupdate', function () {
    var i = cuts.length - 1; while (i && film.currentTime < cuts[i][0]) i--;
    if (i === now) return; now = i;
    telop.children[0].textContent = cuts[i][1]; telop.children[1].textContent = cuts[i][2];
  });

  /* 作品：押したら、その場で YouTube を再生（押すまで YouTube には何も送らない） */
  document.querySelectorAll('[data-yt]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      var f = document.createElement('iframe'), d = document.createElement('div');
      f.src = 'https://www.youtube-nocookie.com/embed/' + a.dataset.yt + '?autoplay=1&rel=0';
      f.title = a.closest('.work').querySelector('h3').textContent;
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      d.className = a.className + ' on'; d.appendChild(f); a.replaceWith(d); f.focus();
    });
  });

  /* 相談フォーム。教室のホームページと同じ EmailJS で、藤﨑のメールへ届ける（鍵は公開用のもの） */
  var form = document.querySelector('[data-form]'), res = document.querySelector('[data-res]'), btn = form.querySelector('button[type=submit]');
  function mail(template, params) {
    return fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service_id: 'TERACO_Gmail', template_id: template, user_id: 'zcA2Cp6c3OstOeY5o', template_params: params })
    }).then(function (r) { if (!r.ok) throw new Error('送信エラー ' + r.status); });
  }
  function send() {
    var v = function (n) { return (form.elements[n].value || '').trim(); };
    var params = {
      name: v('name'), email: v('email'), phone: v('phone') || '（記入なし）', submission_date: new Date().toLocaleString('ja-JP'),
      message: '【映像制作サイトからの相談】\n会社・団体名：' + (v('organization') || '（記入なし）') + '\n作りたい映像：' + v('kind') + '\n\n' + v('message')
    };
    return mail('template_5p9czck', params);
  }
  function check(el) {
    var m = '';
    if (el.required && !el.value.trim()) m = { 'f-name': 'お名前を入れてください。', 'f-mail': 'メールアドレスを入れてください。', 'f-msg': '相談したいことを、ひとことでも入れてください。' }[el.id];
    else if (el.type === 'email' && el.value && !el.checkValidity()) m = 'メールアドレスの形を確かめてください（例：name@example.com）。';
    var old = document.getElementById(el.id + '-e'); if (old) old.remove();
    el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby');
    if (m) {
      var p = document.createElement('p'); p.className = 'err'; p.id = el.id + '-e'; p.textContent = m; el.after(p);
      el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', p.id);
    }
    return !m;
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); res.textContent = '';
    var bad = Array.prototype.filter.call(form.elements, function (el) { return el.id && !check(el); });
    if (bad.length) { bad[0].focus(); return; }
    if (form.elements.website.value) return; /* 人には見えない欄。機械の書き込みを止める */
    btn.disabled = true; btn.textContent = '送っています';
    send().then(function () {
      form.reset(); res.className = 'f-w res ok';
      res.textContent = '相談を受け付けました。内容を確かめて、順番にご連絡します。';
    }, function () {
      res.className = 'f-w res ng';
      res.textContent = '送れませんでした。お手数ですが、電話（090-6738-1469）かメール（fujisaki@teraco-labo.com）でご連絡ください。書いた内容は、このまま残っています。';
    }).then(function () { btn.disabled = false; btn.textContent = '相談を送る'; res.scrollIntoView({ block: 'nearest' }); });
  });
  form.addEventListener('change', function (e) { if (e.target.hasAttribute('aria-invalid')) check(e.target); });
}());
