/* Theme switch. The pick is remembered in this browser only (localStorage); nothing is sent anywhere. */
(function () {
  var root = document.documentElement;
  var buttons = document.querySelectorAll('[data-set-theme]');
  var bar = document.querySelector('meta[name="theme-color"]');

  function show(theme) {
    root.setAttribute('data-theme', theme);
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', buttons[i].getAttribute('data-set-theme') === theme ? 'true' : 'false');
    }
    if (bar) bar.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
  }

  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener('click', function () {
      var theme = this.getAttribute('data-set-theme');
      show(theme);
      try { localStorage.setItem('theme', theme); } catch (e) {}
    });
  }
  show(root.getAttribute('data-theme') || 'lavender');
})();

// Let a tap finish the same gesture as a mouse visit. Scrolling past on touch
// never starts it, and clicking during a greeting won't restart it halfway.
(function () {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const hover = matchMedia('(hover: hover)');
  document.querySelectorAll('.hero-owl, .who, .box-owl, .studio, .numbers').forEach(item => {
    function react() {
      if (!motion.matches || item.classList.contains('reacting')) return;
      item.classList.add('reacting');
      const gestures = item.getAnimations({ subtree: true }).filter(a => a.animationName);
      Promise.allSettled(gestures.map(a => a.finished)).then(() => item.classList.remove('reacting'));
    }
    item.addEventListener('pointerenter', event => {
      if (hover.matches && event.pointerType !== 'touch') react();
    });
    item.addEventListener('click', react);
  });
})();

// Keep each story's links immediately after its trigger in the tab order.
(function () {
  const template = document.querySelector('#platforms');
  if (!template) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const header = document.querySelector('.top');
  const viewport = window.visualViewport;
  const grid = document.querySelector('.shorts');
  const cards = [...grid.querySelectorAll('.short')];
  const button = document.querySelector('.shorts-next');
  let active, pending, destination, timer;

  function position(story) {
    const { card, group, links } = story;
    const rect = card.getBoundingClientRect();
    const pill = card.querySelector('.pill').getBoundingClientRect();
    const bounds = grid.getBoundingClientRect();
    const top = Math.max(header.getBoundingClientRect().bottom, viewport?.offsetTop || 0, bounds.top) + 10;
    const bottom = Math.min(viewport ? viewport.offsetTop + viewport.height : innerHeight, bounds.bottom) - 12;
    const edge = viewport?.offsetLeft || 0;
    const left = Math.max(edge + 10, bounds.left + 6);
    const right = Math.min(edge + (viewport?.width || document.documentElement.clientWidth) - 10, bounds.right - 6);
    const narrow = links.length === 4 && rect.width < 200;
    group.classList.toggle('compact', narrow);
    const w = group.offsetWidth, h = group.offsetHeight;
    if (rect.bottom < top || rect.top > bottom || rect.right < left || rect.left > right ||
        w > right - left || h > bottom - top) return false;

    const clamp = (x, min, max) => Math.min(Math.max(x, min), max);
    const x = clamp(rect.left + (rect.width - w) / 2, left, right - w);
    const below = card.querySelector('.vid-title').getBoundingClientRect().top - 8;
    const above = pill.top - h - 10;
    const y = clamp(below + h <= bottom ? below : above, top, bottom - h);
    group.style.left = (x - rect.left) + 'px';
    group.style.top = (y - rect.top) + 'px';
    card.classList.toggle('covered', y + h >= below);
    return {
      x: clamp(pill.left + pill.width / 2, left + 22, right - 22) - x,
      y: clamp(pill.top + pill.height / 2, top + 22, bottom - 22) - y
    };
  }

  function close(instant = false) {
    const story = active;
    if (!story) return;
    active = null;
    const { card, group, motions } = story;
    card.setAttribute('aria-expanded', 'false');
    group.inert = true;
    function finish() {
      if (active === story) return;
      group.hidden = true;
      card.classList.remove('covered');
      motions.forEach(m => m.cancel());
    }
    if (instant || reduced.matches || !motions.length) return finish();
    motions.forEach(m => { m.playbackRate = -2; m.play(); });
    motions[motions.length - 1].onfinish = finish;
  }

  function open(story) {
    close(true);
    const { card, group, links } = story;
    story.motions.forEach(m => m.cancel());
    story.motions = [];
    group.hidden = false;
    group.inert = false;
    active = story;
    const origin = position(story);
    if (!origin) return close(true);
    card.setAttribute('aria-expanded', 'true');
    if (!reduced.matches && group.animate) {
      story.motions = links.map((link, i) => {
        const dx = origin.x - link.offsetLeft - 22;
        const dy = origin.y - link.offsetTop - 22;
        const bend = dy < 0 ? -9 : 9;
        return link.animate([
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.24)', opacity: 0 },
          { transform: 'translate(' + dx * .32 + 'px,' + (dy * .55 + bend) + 'px) scale(.78)', opacity: 1, offset: .42 },
          { transform: 'translate(0,0) scale(1.065)', opacity: 1, offset: .78 },
          { transform: 'translate(0,0) scale(1)', opacity: 1 }
        ], { duration: 290, delay: i * 28, easing: 'ease-out', fill: 'both' });
      });
    }
    links[0].focus({ preventScroll: true });
  }

  document.querySelectorAll('.shorts .vid').forEach((card, i) => {
    const group = template.content.firstElementChild.cloneNode(true);
    for (const link of [...group.children]) {
      const url = card.dataset[link.dataset.platform];
      if (url) link.href = url;
      else link.remove();
    }
    if (!group.childElementCount) return;
    group.id = 'platforms-' + i;
    group.hidden = true;
    card.after(group);
    card.setAttribute('aria-controls', group.id);
    card.setAttribute('aria-expanded', 'false');
    card.setAttribute('role', 'button');
    const story = { card, group, links: [...group.children], motions: [] };
    card.addEventListener('keydown', event => {
      if (event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) card.click();
      }
    });
    card.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button) return;
      event.preventDefault();
      if (active === story) close();
      else if (visible(card)) open(story);
      else {
        // Reveal a sliver at the nearest edge without skipping the other visible stories.
        slide(i > grid.scrollLeft / step ? i - count + 1 : i, story);
      }
    });
  });

  let step, count, last, warmed, previous = grid.scrollLeft;
  function visible(card) {
    const rect = card.getBoundingClientRect();
    const bounds = grid.getBoundingClientRect();
    return rect.left >= bounds.left + 9 && rect.right <= bounds.right - 9;
  }

  function update() {
    const index = Math.round(grid.scrollLeft / step);
    const end = grid.scrollLeft >= last * step - 1;
    if (button.classList.contains('rewind') !== end) {
      button.classList.toggle('rewind', end);
      button.setAttribute('aria-label', end ? 'Πάλι από την αρχή' : 'Επόμενο βίντεο');
    }
    if (warmed === index) return;
    warmed = index;
    // Warm two more covers in either direction, using the existing local images.
    cards.slice(Math.max(0, index - 2), index + count + 2).forEach(item => {
      const img = item.querySelector('img');
      if (img?.loading === 'lazy') {
        img.fetchPriority = 'low';
        img.loading = 'eager';
      }
    });
  }

  function measure() {
    if (!cards.length) return;
    step = cards[0].getBoundingClientRect().width + parseFloat(getComputedStyle(grid).columnGap);
    count = Number(getComputedStyle(grid).getPropertyValue('--count'));
    last = Math.max(0, cards.length - count);
    warmed = null;
    button.hidden = !last;
    update();
  }

  function settle() {
    destination = null;
    const story = pending;
    pending = null;
    if (story && visible(story.card)) open(story);
  }

  function slide(index, story = null) {
    close(true);
    clearTimeout(timer);
    pending = story;
    destination = Math.max(0, Math.min(index, last));
    grid.scrollTo({ left: destination * step, behavior: reduced.matches ? 'instant' : 'smooth' });
  }

  // The bottom trails the moving tape, swings past centre and loses energy.
  // Independent rotate leaves the resting tilt and hover lift intact.
  let nextSwing = 0;
  function swing(direction) {
    if (reduced.matches || performance.now() < nextSwing) return;
    nextSwing = performance.now() + 430;
    const first = Math.max(0, Math.floor(grid.scrollLeft / step) - 1);
    cards.slice(first, first + count + 3).forEach((item, i) => {
      const pic = item.querySelector('.vid-pic');
      const angle = -direction * (i % 2 ? 3.6 : 3.1);
      pic.animate?.([0, 1, -.62, .32, -.12, 0].map((factor, j) => ({
        rotate: angle * factor + 'deg', offset: [0, .17, .42, .65, .84, 1][j],
        easing: j ? 'ease-in-out' : 'ease-out'
      })), { duration: 640 + i % 3 * 32, delay: i * 15 });
    });
  }

  button.addEventListener('click', () => {
    const current = destination ?? Math.round(grid.scrollLeft / step);
    nextSwing = 0;
    slide(current >= last ? 0 : current + 1);
  });
  grid.addEventListener('scroll', () => {
    close(true);
    swing(Math.sign(grid.scrollLeft - previous));
    previous = grid.scrollLeft;
    update();
    clearTimeout(timer);
    timer = setTimeout(settle, 100);
  }, { passive: true });
  grid.addEventListener('pointerdown', () => { pending = destination = null; });
  grid.addEventListener('focusin', event => {
    if (event.target.matches('.vid:focus-visible') && !visible(event.target)) {
      slide(cards.indexOf(event.target.parentElement));
    }
  });
  grid.classList.add('ready');
  measure();
  new ResizeObserver(measure).observe(grid);
  reduced.addEventListener('change', () => {
    if (reduced.matches) grid.querySelectorAll('.vid-pic').forEach(pic => pic.getAnimations().forEach(a => a.cancel()));
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') pending = null;
    if (active && event.key === 'Escape') {
      const card = active.card;
      close();
      card.focus({ preventScroll: true });
    }
  });
  document.addEventListener('click', event => {
    if (pending && !pending.card.contains(event.target)) pending = null;
    if (active && !active.card.parentElement.contains(event.target)) close();
  });
  document.addEventListener('focusin', event => {
    if (pending && pending.card !== event.target) pending = null;
    if (active && !active.card.parentElement.contains(event.target)) close(true);
  });
  function reposition() {
    if (active && !position(active)) close(true);
  }
  for (const target of [window, viewport]) {
    target?.addEventListener('resize', reposition);
    target?.addEventListener('scroll', reposition, { passive: true });
  }
})();
