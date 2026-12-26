'use strict';

// Кнопка музыки и запуск мелодии с первого жеста (политика автозапуска браузеров).
(function () {
  const btn = document.getElementById('music');
  const music = new Melody();
  window.__melody = music;
  let muted = false; // пользователь выключил музыку вручную

  function paint() {
    const on = music.playing;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Выключить музыку' : 'Включить музыку');
  }
  music.onchange = function () { paint(); };

  btn.addEventListener('click', function () {
    if (music.playing) {
      muted = true;
      music.pause();
    } else {
      muted = false;
      music.start();
    }
    paint();
  });

  function fromButton(e) {
    return !!(e && e.target && e.target.closest && e.target.closest('button'));
  }

  function arm(e) {
    if (fromButton(e)) return;
    if (e && e.isTrusted === false) return; // только настоящий жест пользователя
    if (!muted && !music.playing) {
      music.start();
      paint();
    }
  }

  // Звук создаём только после жеста пользователя — так требует политика браузеров.
  window.addEventListener('pointerdown', arm, { passive: true });
  window.addEventListener('keydown', arm);
  paint();
})();
