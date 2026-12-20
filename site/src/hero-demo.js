export function initHeroDemo() {
  const root = document.getElementById('hero-demo');
  if (!root) return;

  const dot = document.getElementById('demo-dot');
  const statusTitle = document.getElementById('demo-status-title');
  const statusSub = document.getElementById('demo-status-sub');
  const progressLabel = document.getElementById('demo-progress-label');
  const progressCount = document.getElementById('demo-progress-count');
  const progressFill = document.getElementById('demo-progress-fill');
  const startBtn = document.getElementById('demo-start-btn');
  const logsEl = document.getElementById('demo-logs');
  const logCountEl = document.getElementById('demo-log-count');
  const questions = Array.from(root.querySelectorAll('.pta-q'));

  const answers = ['B', 'D', 'A'];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let timers = [];
  let inView = true;
  let running = false;

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers = [];
  }

  function schedule(fn, ms) {
    const id = setTimeout(() => {
      if (!inView || document.hidden) return;
      fn();
    }, ms);
    timers.push(id);
  }

  function setLogs(items) {
    logsEl.innerHTML = '';
    for (const item of items) {
      const li = document.createElement('li');
      li.textContent = item.text;
      if (item.ok) li.classList.add('is-ok');
      logsEl.appendChild(li);
    }
    logCountEl.textContent = String(items.length);
  }

  function appendLog(text, ok = false) {
    const li = document.createElement('li');
    li.textContent = text;
    if (ok) li.classList.add('is-ok');
    logsEl.appendChild(li);
    while (logsEl.children.length > 4) {
      logsEl.removeChild(logsEl.firstChild);
    }
    logCountEl.textContent = String(logsEl.children.length);
  }

  function resetVisuals() {
    dot.className = 'pnc-status-dot';
    statusTitle.textContent = '准备就绪';
    statusSub.textContent = '进入题目后开始';
    progressLabel.textContent = '等待开始';
    progressCount.textContent = '0/3';
    progressFill.className = 'pnc-progress-fill';
    progressFill.style.transform = 'scaleX(0)';
    startBtn.classList.remove('is-pressed');
    startBtn.textContent = '开始解题';
    for (const q of questions) {
      q.classList.remove('is-scanning', 'is-answered');
      for (const opt of q.querySelectorAll('.pta-opt')) {
        opt.classList.remove('is-picked');
      }
    }
    setLogs([{ text: '面板已就绪，进入具体题目后开始。', ok: false }]);
  }

  function showCompletedStatic() {
    dot.className = 'pnc-status-dot is-done';
    statusTitle.textContent = '本页已保存 3/3';
    statusSub.textContent = '示意数据 · 全部完成';
    progressLabel.textContent = '已完成';
    progressCount.textContent = '3/3';
    progressFill.className = 'pnc-progress-fill is-done';
    progressFill.style.transform = 'scaleX(1)';
    startBtn.textContent = '重新运行';
    questions.forEach((q, idx) => {
      q.classList.remove('is-scanning');
      q.classList.add('is-answered');
      const opt = q.querySelector(`.pta-opt[data-opt="${answers[idx]}"]`);
      if (opt) opt.classList.add('is-picked');
    });
    setLogs([
      { text: '第 1 题 · 已填写 B', ok: true },
      { text: '第 2 题 · 已填写 D', ok: true },
      { text: '第 3 题 · 已填写 A', ok: true },
      { text: '本页已保存 3/3', ok: true },
    ]);
  }

  function pickQuestion(idx) {
    questions.forEach((q, i) => {
      q.classList.toggle('is-scanning', i === idx);
    });
    const q = questions[idx];
    const ans = answers[idx];
    const opt = q.querySelector(`.pta-opt[data-opt="${ans}"]`);
    if (opt) opt.classList.add('is-picked');
    q.classList.remove('is-scanning');
    q.classList.add('is-answered');
    progressCount.textContent = `${idx + 1}/3`;
    progressFill.style.transform = `scaleX(${((idx + 1) / 3).toFixed(3)})`;
    appendLog(`第 ${idx + 1} 题 · 已填写 ${ans}`, true);
  }

  function runCycle() {
    clearTimers();
    resetVisuals();

    // Button press state
    schedule(() => {
      startBtn.classList.add('is-pressed');
    }, 950);

    // Start scanning
    schedule(() => {
      startBtn.classList.remove('is-pressed');
      startBtn.textContent = '运行中…';
      dot.className = 'pnc-status-dot is-active';
      statusTitle.textContent = '读取题目';
      statusSub.textContent = '并发请求中 · 示意';
      progressLabel.textContent = '作答进度';
      questions[0]?.classList.add('is-scanning');
      setLogs([{ text: '已识别本页 3 道单选题', ok: false }]);
    }, 1250);

    // Answer Q1, Q2, Q3
    schedule(() => {
      pickQuestion(0);
      questions[1]?.classList.add('is-scanning');
    }, 2400);

    schedule(() => {
      pickQuestion(1);
      questions[2]?.classList.add('is-scanning');
    }, 3650);

    schedule(() => {
      pickQuestion(2);
    }, 4900);

    // Save complete
    schedule(() => {
      dot.className = 'pnc-status-dot is-done';
      statusTitle.textContent = '本页已保存 3/3';
      statusSub.textContent = '等待进入下一页';
      progressLabel.textContent = '已完成';
      progressFill.classList.add('is-done');
      startBtn.textContent = '开始解题';
      appendLog('本页已保存 3/3', true);
    }, 5900);

    // Loop after pause
    schedule(() => {
      if (running && inView && !document.hidden) runCycle();
    }, 9100);
  }

  function start() {
    if (reducedMotion) {
      showCompletedStatic();
      return;
    }
    if (running) return;
    running = true;
    runCycle();
  }

  function stop() {
    running = false;
    clearTimers();
  }

  if (reducedMotion) {
    showCompletedStatic();
  } else {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          inView = entry.isIntersecting;
          if (inView && !document.hidden) start();
          else stop();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(root);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else if (inView) start();
    });
  }

  // Subtle 3D pointer tilt (max 4 deg, desktop pointer only)
  const canTilt = !reducedMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (canTilt) {
    root.addEventListener('pointermove', (e) => {
      const rect = root.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      const rx = (-y * 4).toFixed(2);
      const ry = (x * 4).toFixed(2);
      root.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    });
    root.addEventListener('pointerleave', () => {
      root.style.transform = 'rotateX(0deg) rotateY(0deg)';
    });
  }
}
