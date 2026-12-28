(function () {
  'use strict';

  var canvas = document.getElementById('titleEmberCanvas');
  var screen = document.getElementById('titleScreen');
  if (!canvas || !screen) return;

  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var particles = [];
  var frame = 0;
  var width = 0;
  var height = 0;
  var density = 48;
  var active = false;
  var reduced = false;
  var media = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function isReduced() {
    var level = document.body && document.body.dataset ? document.body.dataset.anim : '';
    return level === 'lite' || level === 'off' || !!(media && media.matches);
  }

  function resize() {
    var rect = screen.getBoundingClientRect();
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    particles = [];
    for (var i = 0; i < density; i++) particles.push(makeParticle(true));
  }

  function makeParticle(initial) {
    var size = 1 + Math.random() * 2.1;
    return {
      x: Math.random() * width,
      y: initial ? Math.random() * height : height + size + Math.random() * height * .08,
      size: size,
      alpha: .12 + Math.random() * .31,
      speed: .03 + Math.random() * .075,
      drift: (Math.random() - .5) * .018,
      phase: Math.random() * Math.PI * 2,
      warm: Math.random() > .24
    };
  }

  function clear() {
    ctx.clearRect(0, 0, width, height);
  }

  function draw(now) {
    frame = 0;
    reduced = isReduced();
    active = screen.classList.contains('show') && !document.hidden && !document.documentElement.classList.contains('v21-ambient-paused') && !reduced;
    if (!active) {
      clear();
      return;
    }
    ctx.clearRect(0, 0, width, height);
    var t = now * .001;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.y -= p.speed;
      p.x += Math.sin(t * .7 + p.phase) * p.drift;
      if (p.y < -8) {
        particles[i] = makeParticle(false);
        p = particles[i];
      }
      var pulse = .76 + Math.sin(t * 1.1 + p.phase) * .24;
      var alpha = p.alpha * pulse;
      var gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 3.1);
      gradient.addColorStop(0, p.warm ? 'rgba(255, 225, 153, ' + alpha.toFixed(3) + ')' : 'rgba(255, 151, 67, ' + alpha.toFixed(3) + ')');
      gradient.addColorStop(.32, p.warm ? 'rgba(255, 151, 67, ' + (alpha * .82).toFixed(3) + ')' : 'rgba(240, 86, 34, ' + (alpha * .78).toFixed(3) + ')');
      gradient.addColorStop(1, 'rgba(255, 93, 31, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
    frame = window.requestAnimationFrame(draw);
  }

  function sync() {
    reduced = isReduced();
    var rect = screen.getBoundingClientRect();
    if (rect.width !== width || rect.height !== height) resize();
    if (reduced) {
      active = false;
      clear();
      return;
    }
    if (!frame && screen.classList.contains('show') && !document.hidden && !document.documentElement.classList.contains('v21-ambient-paused')) frame = window.requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-anim'] });
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (media) {
    var mediaChange = function () { sync(); };
    if (media.addEventListener) media.addEventListener('change', mediaChange);
    else if (media.addListener) media.addListener(mediaChange);
  }
  new MutationObserver(sync).observe(screen, { attributes: true, attributeFilter: ['class'] });
  sync();
}());
