(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const easing = 'cubic-bezier(.22,.74,.22,1)';
  const running = new WeakMap();

  function disclose(details, open) {
    const summary = details.querySelector('summary');
    const start = details.getBoundingClientRect().height;
    running.get(details)?.cancel();
    running.delete(details);
    delete details.dataset.expanding;
    details.open = open;
    const end = details.getBoundingClientRect().height;
    if (reduced.matches || start === end) return;
    details.open = true;
    details.dataset.expanding = open;
    const motion = details.animate([{height: start + 'px'}, {height: end + 'px'}],
      {duration: 320, easing});
    running.set(details, motion);
    const cleanup = () => {
      if (running.get(details) !== motion) return;
      running.delete(details);
      delete details.dataset.expanding;
      details.open = open;
      if (!open && details.contains(document.activeElement)) summary.focus({preventScroll:true});
    };
    motion.onfinish = cleanup;
  }
  document.addEventListener('click', event => {
    const summary = event.target.closest('summary');
    if (!summary) return;
    const details = summary.parentElement;
    event.preventDefault();
    disclose(details, details.dataset.expanding === 'false' || !details.open);
  });
  document.addEventListener('click', event => {
    const picker = event.target.closest('.picker');
    if (picker && event.target.type === 'radio') disclose(picker, false);
  });

  // Delegate to the same decision handler for swipes and accessible buttons.
  let drag;
  function reset(card) {
    card.classList.remove('dragging');
    card.style.transform = '';
    card.querySelector('.swipe-cue').textContent = '';
  }
  function choose(button) {
    const screen = button.closest('.study');
    if (!screen || screen.dataset.leaving) return;
    screen.dataset.leaving = 'true';
    const card = screen.querySelector('.study-card');
    const left = button.dataset.v.endsWith(':y');
    const start = getComputedStyle(card).transform;
    const end = 'translateX(' + (left ? -1 : 1) * (card.clientWidth + 32) + 'px) rotate(' + (left ? -9 : 9) + 'deg)';
    const commit = () => {
      if (screen.isConnected) button.dispatchEvent(new CustomEvent('word-decision', {bubbles:true}));
    };
    if (reduced.matches) return commit();
    card.querySelector('.swipe-cue').textContent = left ? 'Знаю' : 'Не знаю';
    card.animate([{transform:start, opacity:1},{transform:end, opacity:0}],
      {duration:300,easing,fill:'forwards'}).finished.then(commit, () => {});
  }
  document.addEventListener('click', e => {
    const button = e.target.closest('[data-a="know"]');
    if (button) choose(button);
  });
  document.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    const surface = e.target.closest('#app');
    const card = surface?.querySelector('.study:not([data-leaving]) .study-card');
    if (!card) return;
    drag = {surface, card, id:e.pointerId, x:e.clientX, y:e.clientY, dx:0, horizontal:false};
  });
  document.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const {surface, card, x, y} = drag, dx = e.clientX - x, dy = e.clientY - y;
    if (!drag.horizontal) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
      drag.horizontal = true;
      surface.setPointerCapture(e.pointerId);
      card.classList.add('dragging');
    }
    drag.dx = dx;
    card.style.transform = 'translateX(' + dx + 'px) rotate(' + Math.max(-9,Math.min(9,dx/18)) + 'deg)';
    card.querySelector('.swipe-cue').textContent = Math.abs(dx) > 24 ? (dx < 0 ? 'Знаю' : 'Не знаю') : '';
  });
  function release(e) {
    if (drag?.id !== e.pointerId) return;
    const {card, dx} = drag;
    drag = null;
    if (e.type === 'pointerup' && Math.abs(dx) >= Math.min(75, card.clientWidth * .21)) {
      choose(card.closest('.study').querySelector('[data-v$="' + (dx < 0 ? ':y' : ':n') + '"]'));
    } else reset(card);
  }
  for (const type of ['pointerup','pointercancel']) document.addEventListener(type, release);
  document.addEventListener('lostpointercapture', e => {
    if (e.target === drag?.surface) release(e);
  });
  for (const type of ['gesturestart','gesturechange','dblclick']) {
    document.addEventListener(type, e => {
      if (type !== 'dblclick' || !e.target.closest('input,textarea')) e.preventDefault();
    }, {passive:false});
  }
  document.addEventListener('touchmove', e => {
    if (e.touches.length > 1) e.preventDefault();
  }, {passive:false});
})();
