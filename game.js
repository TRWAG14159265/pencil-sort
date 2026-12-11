/* Pencil Sort — Infinite Solvable Colored Pencil Sorting Puzzle for iPhone Touch */

(() => {
  const CAPACITY = 4;
  const STORAGE_LEVEL = 'pencil_sort_level_v1';
  const STORAGE_BEST = 'pencil_sort_best_level_v1';

  // 8 Distinct Vivid Colored Pencil Styles
  const PENCIL_COLORS = [
    { name: '紅', main: '#f43f5e', light: '#fda4af', dark: '#9f1239' },
    { name: '藍', main: '#38bdf8', light: '#bae6fd', dark: '#0369a1' },
    { name: '黃', main: '#facc15', light: '#fef08a', dark: '#a16207' },
    { name: '綠', main: '#22c55e', light: '#bbf7d0', dark: '#15803d' },
    { name: '紫', main: '#a855f7', light: '#e9d5ff', dark: '#6b21a8' },
    { name: '橘', main: '#fb923c', light: '#fed7aa', dark: '#c2410c' },
    { name: '粉', main: '#ec4899', light: '#fbcfe8', dark: '#9d174d' },
    { name: '青', main: '#14b8a6', light: '#99f6e4', dark: '#115e59' }
  ];

  // DOM
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const boardFrame = document.getElementById('boardFrame');
  const calloutLayer = document.getElementById('calloutLayer');

  const levelVal = document.getElementById('levelVal');
  const movesVal = document.getElementById('movesVal');
  const bestVal = document.getElementById('bestVal');
  const tipText = document.getElementById('tipText');

  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayDesc = document.getElementById('overlayDesc');
  const resLevel = document.getElementById('resLevel');
  const resMoves = document.getElementById('resMoves');
  const resBest = document.getElementById('resBest');

  const btnNextLevel = document.getElementById('btnNextLevel');
  const btnMusic = document.getElementById('btnMusic');
  const btnSound = document.getElementById('btnSound');
  const btnResetLevel = document.getElementById('btnResetLevel');
  const btnUndo = document.getElementById('btnUndo');
  const btnExtraRack = document.getElementById('btnExtraRack');

  const audio = new window.PencilAudio();

  let viewW = 400;
  let viewH = 500;

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    viewW = Math.max(240, Math.round(rect.width));
    viewH = Math.max(280, Math.round(rect.height));
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // State
  let level = Math.max(1, Number(localStorage.getItem(STORAGE_LEVEL) || 1));
  let bestLevel = Math.max(level, Number(localStorage.getItem(STORAGE_BEST) || 1));
  let initialRacks = [];
  let racks = []; // Array of arrays of color indices (bottom = index 0, top = last)
  let rackLayouts = []; // Computed rects [{ x, y, w, h }]
  let selectedIdx = -1;
  let moves = 0;
  let history = [];
  let extraRackUsed = false;
  let levelCleared = false;

  // Animations & VFX
  let flying = []; // { color, fromX, fromY, toX, toY, toRack, t, delay, w, h }
  let particles = [];
  let shakeIdx = -1;
  let shakeTimer = 0;
  let clock = 0;

  function syncAudioButtons() {
    btnMusic.classList.toggle('active', audio.musicEnabled);
    btnMusic.classList.toggle('muted', !audio.musicEnabled);
    btnSound.textContent = audio.sfxEnabled ? '🔊' : '🔇';
    btnSound.classList.toggle('active', audio.sfxEnabled);
    btnSound.classList.toggle('muted', !audio.sfxEnabled);
  }

  function cloneRacks(src) {
    return src.map((r) => r.slice());
  }

  function isRackSolved(rack) {
    return rack.length === CAPACITY && rack.every((c) => c === rack[0]);
  }

  function isAllSolved() {
    return racks.every((r) => r.length === 0 || isRackSolved(r));
  }

  function getColorCountForLevel(lv) {
    if (lv === 1) return 3;
    if (lv === 2) return 4;
    if (lv <= 4) return 5;
    if (lv <= 7) return 6;
    if (lv <= 11) return 7;
    return 8;
  }

  function generateLevelRacks(lv) {
    const colorCount = getColorCountForLevel(lv);
    const totalEmpty = 2; // 2 empty racks guarantees 100% solvability for any permutation!

    for (let attempt = 0; attempt < 40; attempt++) {
      const pool = [];
      for (let c = 0; c < colorCount; c++) {
        for (let k = 0; k < CAPACITY; k++) pool.push(c);
      }
      // Fisher-Yates shuffle
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const out = [];
      for (let r = 0; r < colorCount; r++) {
        out.push(pool.slice(r * CAPACITY, (r + 1) * CAPACITY));
      }
      // Ensure no rack starts already solved
      if (out.some((r) => isRackSolved(r))) continue;
      for (let e = 0; e < totalEmpty; e++) out.push([]);
      return out;
    }
    // Fallback
    const fallback = [];
    for (let c = 0; c < colorCount; c++) {
      fallback.push([c, (c + 1) % colorCount, c, (c + 1) % colorCount]);
    }
    fallback.push([], []);
    return fallback;
  }

  function computeLayouts() {
    const count = racks.length;
    const rows = count <= 5 ? 1 : 2;
    const topCount = rows === 1 ? count : Math.ceil(count / 2);
    const botCount = count - topCount;

    const padX = 14;
    const padY = 24;
    const gapX = count >= 9 ? 8 : 12;
    const gapY = 24;
    const maxCols = Math.max(topCount, botCount);

    const maxRackW = Math.min(92, (viewW - padX * 2 - gapX * (maxCols - 1)) / maxCols);
    const maxRackH = rows === 1
      ? Math.min(240, viewH - padY * 2 - 40)
      : Math.min(190, (viewH - padY * 2 - gapY - 26) / 2);

    const rackW = Math.max(54, maxRackW);
    const rackH = Math.max(122, maxRackH);

    const totalH = rows === 1 ? rackH : rackH * 2 + gapY;
    const startY = Math.max(padY + 14, (viewH - totalH) / 2 + 10);

    rackLayouts = [];
    for (let i = 0; i < count; i++) {
      const row = rows === 1 ? 0 : (i < topCount ? 0 : 1);
      const colsInThisRow = row === 0 ? topCount : botCount;
      const col = row === 0 ? i : i - topCount;
      const rowW = colsInThisRow * rackW + (colsInThisRow - 1) * gapX;
      const startX = (viewW - rowW) / 2;

      rackLayouts.push({
        x: startX + col * (rackW + gapX),
        y: startY + row * (rackH + gapY),
        w: rackW,
        h: rackH
      });
    }
  }

  function slotRect(rackIdx, slotIdx, lifted = false) {
    const lay = rackLayouts[rackIdx];
    const padX = 6;
    const padY = 8;
    const innerH = lay.h - padY * 2;
    const slotH = innerH / CAPACITY;
    const pH = Math.min(30, slotH * 0.78);
    const pW = lay.w - padX * 2;
    // slotIdx 0 is bottom, 3 is top
    const cy = lay.y + lay.h - padY - slotH * (slotIdx + 0.5) - (lifted ? 16 : 0);
    return {
      x: lay.x + padX,
      y: cy - pH / 2,
      w: pW,
      h: pH
    };
  }

  function updateHUD() {
    levelVal.textContent = level;
    movesVal.textContent = moves;
    if (level > bestLevel) {
      bestLevel = level;
    }
    bestVal.textContent = bestLevel;
    try {
      localStorage.setItem(STORAGE_LEVEL, String(level));
      localStorage.setItem(STORAGE_BEST, String(bestLevel));
    } catch (_) {}

    btnUndo.disabled = history.length === 0 || flying.length > 0;
    btnExtraRack.disabled = extraRackUsed || levelCleared;
    btnExtraRack.textContent = extraRackUsed ? '✓ 已加筆架' : '➕ 加筆架';
  }

  function showCallout(text, color = '#fde047') {
    const el = document.createElement('div');
    el.className = 'callout';
    el.textContent = text;
    el.style.color = color;
    calloutLayer.appendChild(el);
    setTimeout(() => el.remove(), 980);
  }

  function spawnSparkles(cx, cy, color, count = 18) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 60 + Math.random() * 140;
      particles.push({
        x: cx, y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        size: 3 + Math.random() * 4,
        color: i % 2 === 0 ? '#ffffff' : color,
        life: 1
      });
    }
  }

  function loadLevel(lv, keepSameLayout = false) {
    level = lv;
    if (!keepSameLayout) {
      initialRacks = generateLevelRacks(lv);
    }
    racks = cloneRacks(initialRacks);
    selectedIdx = -1;
    moves = 0;
    history = [];
    extraRackUsed = false;
    levelCleared = false;
    flying = [];
    particles = [];
    overlay.classList.remove('visible');
    computeLayouts();
    updateHUD();
    tipText.textContent = `第 ${level} 關・將 ${getColorCountForLevel(level)} 色鉛筆整齊分類`;
  }

  function canMove(fromIdx, toIdx) {
    if (fromIdx === toIdx) return false;
    const src = racks[fromIdx];
    const dst = racks[toIdx];
    if (!src || !dst || src.length === 0 || dst.length >= CAPACITY) return false;
    if (dst.length === 0) return true;
    return dst[dst.length - 1] === src[src.length - 1];
  }

  function executeMove(fromIdx, toIdx) {
    const src = racks[fromIdx];
    const dst = racks[toIdx];
    const topColor = src[src.length - 1];

    // Count how many consecutive top pencils of the same color can move together
    let sameRun = 0;
    for (let i = src.length - 1; i >= 0; i--) {
      if (src[i] === topColor) sameRun++;
      else break;
    }
    const freeSpace = CAPACITY - dst.length;
    const moveCount = Math.min(sameRun, freeSpace);
    if (moveCount <= 0) return;

    history.push(cloneRacks(racks));
    moves++;
    selectedIdx = -1;

    // Launch smooth flying animations for each pencil
    const baseDstLen = dst.length;
    for (let k = 0; k < moveCount; k++) {
      const fromSlot = src.length - 1;
      const fromRect = slotRect(fromIdx, fromSlot, true);
      src.pop();
      const toSlot = baseDstLen + k;
      const toRect = slotRect(toIdx, toSlot, false);

      flying.push({
        color: topColor,
        fromX: fromRect.x,
        fromY: fromRect.y,
        toX: toRect.x,
        toY: toRect.y,
        w: toRect.w,
        h: toRect.h,
        toRack: toIdx,
        t: 0,
        delay: k * 0.055,
        index: k
      });
    }

    updateHUD();
  }

  function handleRackTap(idx) {
    if (levelCleared || flying.length > 0) return;
    audio.unlock();

    if (selectedIdx === -1) {
      if (racks[idx].length === 0 || isRackSolved(racks[idx])) return;
      selectedIdx = idx;
      audio.pick();
      return;
    }

    if (selectedIdx === idx) {
      selectedIdx = -1;
      return;
    }

    if (canMove(selectedIdx, idx)) {
      executeMove(selectedIdx, idx);
    } else {
      // If tapping another non-empty rack, smoothly switch selection or shake
      if (racks[idx].length > 0 && !isRackSolved(racks[idx])) {
        selectedIdx = idx;
        audio.pick();
      } else {
        shakeIdx = idx;
        shakeTimer = 0.25;
        selectedIdx = -1;
        audio.invalid();
      }
    }
  }

  function undoMove() {
    if (history.length === 0 || flying.length > 0 || levelCleared) return;
    racks = history.pop();
    moves = Math.max(0, moves - 1);
    selectedIdx = -1;
    audio.undo();
    updateHUD();
  }

  function addExtraRack() {
    if (extraRackUsed || levelCleared || flying.length > 0) return;
    extraRackUsed = true;
    racks.push([]);
    selectedIdx = -1;
    computeLayouts();
    audio.pick();
    showCallout('➕ 已新增空筆架！', '#fde047');
    updateHUD();
  }

  function update(dt) {
    clock += dt;

    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
      if (shakeTimer <= 0) shakeIdx = -1;
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      p.life -= dt * 1.9;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update flying pencils
    let landedAnyRack = -1;
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      if (f.delay > 0) {
        f.delay -= dt;
        continue;
      }
      f.t += dt / 0.19;
      if (f.t >= 1) {
        racks[f.toRack].push(f.color);
        audio.drop(f.index);
        landedAnyRack = f.toRack;
        flying.splice(i, 1);
      }
    }

    if (landedAnyRack !== -1 && flying.length === 0) {
      if (isRackSolved(racks[landedAnyRack])) {
        const lay = rackLayouts[landedAnyRack];
        const col = PENCIL_COLORS[racks[landedAnyRack][0]].main;
        spawnSparkles(lay.x + lay.w / 2, lay.y + lay.h / 2, col, 20);
        audio.rackComplete();
        showCallout('✨ 完成一組！', PENCIL_COLORS[racks[landedAnyRack][0]].light);
      }

      if (isAllSolved()) {
        levelCleared = true;
        const nextBest = Math.max(bestLevel, level + 1);
        bestLevel = nextBest;
        try {
          localStorage.setItem(STORAGE_BEST, String(bestLevel));
          localStorage.setItem(STORAGE_LEVEL, String(level + 1));
        } catch (_) {}
        audio.levelClear();
        setTimeout(() => {
          overlayTitle.textContent = `第 ${level} 關完成！`;
          overlayDesc.textContent = '所有彩色鉛筆都完美歸類了！';
          resLevel.textContent = level;
          resMoves.textContent = moves;
          resBest.textContent = bestLevel;
          overlay.classList.add('visible');
        }, 420);
      }
      updateHUD();
    }
  }

  /* ==================== Crisp Sharpened Pencil Renderer ==================== */

  function drawRoundedRect(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.closePath();
  }

  function drawPencil(x, y, w, h, colorIdx) {
    const pal = PENCIL_COLORS[colorIdx] || PENCIL_COLORS[0];
    const eraserW = Math.max(7, w * 0.11);
    const ferruleW = Math.max(5, w * 0.075);
    const coneW = Math.max(13, w * 0.22);
    const bodyW = Math.max(10, w - eraserW - ferruleW - coneW);

    ctx.save();

    // Subtle drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    drawRoundedRect(x + 1, y + 3, w - coneW * 0.4, h, h * 0.25);
    ctx.fill();

    // 1. Pink Eraser on Left
    ctx.fillStyle = '#fda4af';
    drawRoundedRect(x, y + 1, eraserW + 3, h - 2, h * 0.28);
    ctx.fill();

    // 2. Metallic Silver Ferrule Band
    const fx = x + eraserW;
    const fGrad = ctx.createLinearGradient(0, y, 0, y + h);
    fGrad.addColorStop(0, '#f1f5f9');
    fGrad.addColorStop(0.5, '#94a3b8');
    fGrad.addColorStop(1, '#475569');
    ctx.fillStyle = fGrad;
    ctx.fillRect(fx, y + 0.5, ferruleW, h - 1);

    // 3. Glossy Hexagonal Colored Barrel
    const bx = fx + ferruleW;
    ctx.fillStyle = pal.light;
    ctx.fillRect(bx, y, bodyW, h * 0.3);
    ctx.fillStyle = pal.main;
    ctx.fillRect(bx, y + h * 0.3, bodyW, h * 0.42);
    ctx.fillStyle = pal.dark;
    ctx.fillRect(bx, y + h * 0.72, bodyW, h * 0.28);

    // Subtle crisp top shine line
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(bx + 1, y + 2, bodyW - 2, 2);

    // 4. Sharpened Wood Cone
    const cx = bx + bodyW;
    const tipX = x + w;
    const midY = y + h / 2;

    const woodGrad = ctx.createLinearGradient(0, y, 0, y + h);
    woodGrad.addColorStop(0, '#fef3c7');
    woodGrad.addColorStop(0.55, '#f5d0a9');
    woodGrad.addColorStop(1, '#c08457');
    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(tipX, midY);
    ctx.lineTo(cx, y + h);
    ctx.closePath();
    ctx.fill();

    // 5. Colored Lead Tip
    const leadStart = cx + coneW * 0.62;
    const leadHalf = (h / 2) * 0.38;
    ctx.fillStyle = pal.main;
    ctx.beginPath();
    ctx.moveTo(leadStart, midY - leadHalf);
    ctx.lineTo(tipX, midY);
    ctx.lineTo(leadStart, midY + leadHalf);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, viewW, viewH);

    // Draw Racks
    for (let i = 0; i < racks.length; i++) {
      const lay = rackLayouts[i];
      if (!lay) continue;
      const isSel = selectedIdx === i;
      const solved = isRackSolved(racks[i]);
      const validTarget = selectedIdx !== -1 && selectedIdx !== i && canMove(selectedIdx, i);
      const shakeX = shakeIdx === i ? Math.sin(clock * 55) * 5 : 0;

      ctx.save();
      ctx.translate(shakeX, 0);

      // Rack acrylic tray body
      drawRoundedRect(lay.x, lay.y, lay.w, lay.h, 14);
      if (solved) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.4;
      } else if (isSel) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.6;
      } else if (validTarget) {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.12)';
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.65)';
        ctx.lineWidth = 2;
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.strokeStyle = 'rgba(165, 180, 252, 0.28)';
        ctx.lineWidth = 1.6;
      }
      ctx.fill();
      ctx.stroke();

      // Determine top same-color group to lift when selected
      let liftStartIdx = racks[i].length;
      if (isSel && racks[i].length > 0) {
        const topC = racks[i][racks[i].length - 1];
        liftStartIdx = racks[i].length - 1;
        while (liftStartIdx > 0 && racks[i][liftStartIdx - 1] === topC) {
          liftStartIdx--;
        }
      }

      // Draw Pencils inside Rack
      for (let s = 0; s < racks[i].length; s++) {
        const lifted = isSel && s >= liftStartIdx;
        const rect = slotRect(i, s, lifted);
        drawPencil(rect.x, rect.y, rect.w, rect.h, racks[i][s]);
      }

      // Solved Star Badge on top edge
      if (solved) {
        ctx.fillStyle = '#fde047';
        ctx.font = '900 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('★', lay.x + lay.w / 2, lay.y - 6);
      }

      ctx.restore();
    }

    // Draw Flying Pencils in smooth parabolic arc
    for (const f of flying) {
      if (f.delay > 0) {
        drawPencil(f.fromX, f.fromY, f.w, f.h, f.color);
        continue;
      }
      const u = Math.min(1, f.t);
      const ease = 1 - Math.pow(1 - u, 3);
      const cx = f.fromX + (f.toX - f.fromX) * ease;
      const cy = f.fromY + (f.toY - f.fromY) * ease - Math.sin(u * Math.PI) * 56;
      drawPencil(cx, cy, f.w, f.h, f.color);
    }

    // Draw Sparkle Particles
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ==================== Tap Input ==================== */

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    for (let i = 0; i < rackLayouts.length; i++) {
      const lay = rackLayouts[i];
      if (x >= lay.x - 4 && x <= lay.x + lay.w + 4 && y >= lay.y - 16 && y <= lay.y + lay.h + 8) {
        handleRackTap(i);
        return;
      }
    }
    selectedIdx = -1;
  });

  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  btnNextLevel.addEventListener('click', () => loadLevel(level + 1, false));
  btnResetLevel.addEventListener('click', () => loadLevel(level, true));
  btnUndo.addEventListener('click', undoMove);
  btnExtraRack.addEventListener('click', addExtraRack);
  btnMusic.addEventListener('click', () => { audio.toggleMusic(); syncAudioButtons(); });
  btnSound.addEventListener('click', () => { audio.toggleSfx(); syncAudioButtons(); });

  // Init
  resizeCanvas();
  syncAudioButtons();
  loadLevel(level, false);

  window.addEventListener('resize', () => {
    resizeCanvas();
    computeLayouts();
  });
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      resizeCanvas();
      computeLayouts();
    }).observe(boardFrame);
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
