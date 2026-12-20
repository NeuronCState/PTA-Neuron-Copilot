import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './tokens.css';
import './base.css';
import './sections.css';
import './demo.css';
import { initHeroDemo } from './hero-demo.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('js-motion');

/* ---------------- Theme Toggle ---------------- */
function initThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;

  btn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('pnc-theme', next);
    } catch {}
  });
}

/* ---------------- Sticky Nav Border & Mobile Menu ---------------- */
function initNav() {
  const nav = document.getElementById('site-nav');
  if (nav) {
    const onScroll = () => {
      nav.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  const menuBtn = document.getElementById('menu-toggle');
  const menuSheet = document.getElementById('mobile-menu');
  if (!menuBtn || !menuSheet) return;

  const setOpen = (open) => {
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
    menuSheet.hidden = !open;
  };

  menuBtn.addEventListener('click', () => {
    const expanded = menuBtn.getAttribute('aria-expanded') === 'true';
    setOpen(!expanded);
  });

  menuSheet.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => setOpen(false));
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menuSheet.hidden) {
      setOpen(false);
      menuBtn.focus();
    }
  });
}

/* ---------------- Scroll Reveal ---------------- */
function initReveals() {
  const items = document.querySelectorAll('.reveal');
  if (reducedMotion || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-inview'));
    return;
  }

  const obs = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-inview');
          obs.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.1, rootMargin: '0px 0px -40px 0px' },
  );

  items.forEach((el) => obs.observe(el));
}

/* ---------------- Concurrency Slider Lab ---------------- */
function initConcurrencyLab() {
  const slider = document.getElementById('concurrency-slider');
  const valueEl = document.getElementById('concurrency-value');
  const lanesEl = document.getElementById('concurrency-lanes');
  const replayBtn = document.getElementById('concurrency-replay');
  if (!slider || !valueEl || !lanesEl) return;

  let animTimers = [];

  function clearAnim() {
    animTimers.forEach((id) => clearTimeout(id));
    animTimers = [];
  }

  function renderLanes(count) {
    clearAnim();
    valueEl.textContent = String(count);
    lanesEl.innerHTML = '';

    const lanes = [];
    for (let i = 1; i <= count; i++) {
      const lane = document.createElement('div');
      lane.className = 'lane';
      lane.innerHTML = `<span class="lane-id">Q${String(i).padStart(2, '0')}</span><div class="lane-track"><div class="lane-bar"></div></div>`;
      lanesEl.appendChild(lane);
      lanes.push(lane);
    }

    if (reducedMotion) {
      lanes.forEach((l) => l.classList.add('is-done'));
      return;
    }

    requestAnimationFrame(() => {
      lanes.forEach((lane, idx) => {
        const startDelay = 40 + (idx % 5) * 45;
        const finishDelay = 280 + ((idx * 137) % 420);
        animTimers.push(
          setTimeout(() => {
            lane.style.setProperty('--p', (0.55 + ((idx * 19) % 35) / 100).toFixed(2));
            lane.classList.add('is-running');
          }, startDelay),
        );
        animTimers.push(
          setTimeout(() => {
            lane.classList.remove('is-running');
            lane.classList.add('is-done');
          }, finishDelay),
        );
      });
    });
  }

  slider.addEventListener('input', () => renderLanes(Number(slider.value)));
  replayBtn?.addEventListener('click', () => renderLanes(Number(slider.value)));
  renderLanes(Number(slider.value));
}

/* ---------------- Language Cycle ---------------- */
function initLangCycle() {
  const container = document.getElementById('lang-cycle');
  if (!container) return;
  const tokens = Array.from(container.querySelectorAll('.lang-token'));
  if (!tokens.length || reducedMotion) return;

  let active = 0;
  setInterval(() => {
    if (document.hidden) return;
    tokens[active].classList.remove('is-active');
    active = (active + 1) % tokens.length;
    tokens[active].classList.add('is-active');
  }, 1900);
}

/* ---------------- Assistance Drawer ---------------- */
function initAssistDrawer() {
  const toggle = document.getElementById('assist-toggle');
  const drawer = document.getElementById('assist-drawer');
  if (!toggle || !drawer) return;

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    drawer.hidden = open;
    const label = toggle.querySelector('span');
    if (label) label.textContent = open ? '展开思路与关键语句' : '收起思路与关键语句';
  });
}

/* ---------------- Provider Demo Controls ---------------- */
function initProviderDemo() {
  const rows = Array.from(document.querySelectorAll('.provider-row'));
  rows.forEach((row) => {
    row.addEventListener('click', () => {
      rows.forEach((r) => {
        r.classList.remove('is-selected');
        r.setAttribute('aria-checked', 'false');
      });
      row.classList.add('is-selected');
      row.setAttribute('aria-checked', 'true');
    });
  });

  const segs = Array.from(document.querySelectorAll('.seg-btn'));
  segs.forEach((btn) => {
    btn.addEventListener('click', () => {
      segs.forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
    });
  });
}

/* ---------------- Mini Theme Preview Card ---------------- */
function initMiniThemeCard() {
  const card = document.getElementById('mini-theme-preview');
  const label = document.getElementById('mtc-mode-label');
  if (!card || !label) return;

  card.addEventListener('click', () => {
    const next = card.getAttribute('data-preview') === 'light' ? 'dark' : 'light';
    card.setAttribute('data-preview', next);
    label.textContent = next === 'light' ? '浅色' : '深色';
  });
}

/* ---------------- Workflow Terminal + Steps ---------------- */
function initWorkflow() {
  const steps = Array.from(document.querySelectorAll('.wf-step'));
  const lines = Array.from(document.querySelectorAll('.term-line'));
  const body = document.getElementById('terminal-body');
  const replayBtn = document.getElementById('workflow-replay');
  if (!steps.length || !lines.length || !body) return;

  let timers = [];
  let hasPlayed = false;

  function clearTimers() {
    timers.forEach((id) => clearTimeout(id));
    timers = [];
  }

  function highlightStep(idx) {
    steps.forEach((s, i) => s.classList.toggle('is-active', i === idx));
  }

  function play() {
    clearTimers();
    if (reducedMotion) {
      lines.forEach((l) => l.classList.add('is-visible'));
      highlightStep(5);
      return;
    }

    lines.forEach((l) => l.classList.remove('is-visible'));
    highlightStep(0);

    lines.forEach((line, idx) => {
      const delay = 160 + idx * 540;
      timers.push(
        setTimeout(() => {
          line.classList.add('is-visible');
          const stepIdx = Number(line.getAttribute('data-step') || 0);
          highlightStep(stepIdx);
        }, delay),
      );
    });
  }

  steps.forEach((step, idx) => {
    step.addEventListener('click', () => {
      clearTimers();
      highlightStep(idx);
      lines.forEach((line) => {
        const s = Number(line.getAttribute('data-step') || 0);
        line.classList.toggle('is-visible', s <= idx);
      });
    });
  });

  replayBtn?.addEventListener('click', play);

  if (reducedMotion) {
    play();
  } else {
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !hasPlayed) {
            hasPlayed = true;
            play();
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.25 },
    );
    obs.observe(body);
  }
}

/* ---------------- Helper Mock Toast ---------------- */
function initHelperToast() {
  const toast = document.getElementById('helper-toast');
  if (!toast) return;
  if (reducedMotion) {
    toast.classList.add('is-shown');
    return;
  }

  const obs = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          setTimeout(() => toast.classList.add('is-shown'), 360);
          obs.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.2 },
  );
  obs.observe(toast);
}

initThemeToggle();
initNav();
initReveals();
initHeroDemo();
initConcurrencyLab();
initLangCycle();
initAssistDrawer();
initProviderDemo();
initMiniThemeCard();
initWorkflow();
initHelperToast();
