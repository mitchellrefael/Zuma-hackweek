(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const livesEl = document.getElementById("lives");
  const waveEl = document.getElementById("wave");
  const comboEl = document.getElementById("combo");
  const scoreEl = document.getElementById("score");
  const overlayEl = document.getElementById("gameOverOverlay");
  const overlayTitleEl = document.getElementById("overlayTitle");
  const overlayStatsEl = document.getElementById("overlayStats");
  const restartBtn = document.getElementById("restartBtn");

  const BALL_RADIUS = 13;
  const BALL_DIAMETER = BALL_RADIUS * 2;
  const BULLET_SPEED = 11.5;
  const COLORS = [
    { name: "red",    fill: "#ff4d5a", rim: "#ff9aa2", glow: "rgba(255,77,90,0.35)" },
    { name: "yellow", fill: "#ffd13b", rim: "#fff0a8", glow: "rgba(255,209,59,0.35)" },
    { name: "blue",   fill: "#3b8bff", rim: "#9ec5ff", glow: "rgba(59,139,255,0.35)" },
    { name: "green",  fill: "#2fd16b", rim: "#9bf2ba", glow: "rgba(47,209,107,0.35)" },
    { name: "purple", fill: "#b465ff", rim: "#dfb8ff", glow: "rgba(180,101,255,0.35)" }
  ];

  // --- Web Audio synth SFX (tanpa file eksternal) ---
  let audioCtx = null;
  function playTone(freq, duration, type = "sine", gainVal = 0.08) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {}
  }

  // --- Spiral Track dengan Arc-Length Table ---
  // s = 0 adalah ujung dekat skull/pit (tujuan bahaya), s = totalLength adalah pintu masuk awal
  const trackSamples = [];
  let totalTrackLength = 0;

  function buildSpiralTrack() {
    trackSamples.length = 0;
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.52;
    const steps = 2400;
    const turns = 2.65; // spiral besar & berliku
    const maxR = 238;
    const minR = 54;

    let prev = null;
    totalTrackLength = 0;

    // Kita buat dari luar (awal masuk, s besar) ke dalam (skull pit, s = 0)
    for (let i = 0; i <= steps; i++) {
      const u = i / steps; // 0 = luar (spawn), 1 = dalam (skull)
      const angle = (1 - u) * turns * Math.PI * 2 - 0.55;
      // Sedikit variasi elips agar terasa seperti jalur kuil Zuma
      const rx = maxR - u * (maxR - minR);
      const ry = rx * 0.84;
      const x = cx + Math.cos(angle) * rx;
      const y = cy + Math.sin(angle) * ry;

      if (prev) {
        totalTrackLength += Math.hypot(x - prev.x, y - prev.y);
      }
      trackSamples.push({ x, y, sFromPit: 0, angle });
      prev = { x, y };
    }

    // Hitung jarak s dari skull pit (ujung dalam = 0) sampai pintu masuk (ujung luar = totalTrackLength)
    let acc = 0;
    trackSamples[trackSamples.length - 1].sFromPit = 0;
    for (let i = trackSamples.length - 2; i >= 0; i--) {
      const a = trackSamples[i + 1];
      const b = trackSamples[i];
      acc += Math.hypot(b.x - a.x, b.y - a.y);
      b.sFromPit = acc;
    }
    totalTrackLength = acc;
  }

  function getPointAtS(s) {
    const clamped = Math.max(0, Math.min(totalTrackLength, s));
    // trackSamples diurutkan menurun berdasarkan sFromPit (indeks 0 = max s, indeks akhir = 0)
    let lo = 0;
    let hi = trackSamples.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (trackSamples[mid].sFromPit >= clamped) lo = mid;
      else hi = mid;
    }
    const p1 = trackSamples[lo];
    const p2 = trackSamples[hi];
    const span = p1.sFromPit - p2.sFromPit || 1;
    const ratio = (p1.sFromPit - clamped) / span;
    return {
      x: p1.x + (p2.x - p1.x) * ratio,
      y: p1.y + (p2.y - p1.y) * ratio
    };
  }

  // --- State Game ---
  const state = {
    lives: 3,
    score: 0,
    wave: 1,
    combo: 0,
    gameOver: false,
    shake: 0,
    aimAngle: 0,
    activeColorIdx: 0,
    nextColorIdx: 1,
    chain: [],       // diurutkan dari depan (dekat pit, s kecil) ke belakang (dekat spawn, s besar)
    bullets: [],
    particles: [],
    spawnedInWave: 0,
    waveTargetCount: 24,
    lastTime: performance.now()
  };

  function randomColorIdx() {
    const paletteSize = Math.min(COLORS.length, 3 + Math.floor((state.wave - 1) / 2));
    return Math.floor(Math.random() * paletteSize);
  }

  function syncHud() {
    livesEl.textContent = state.lives > 0 ? "♥".repeat(state.lives) : "0";
    waveEl.textContent = String(state.wave);
    comboEl.textContent = `${Math.max(1, state.combo)}x`;
    scoreEl.textContent = String(state.score);
  }

  function startWave(waveNum) {
    state.wave = waveNum;
    state.chain = [];
    state.bullets = [];
    state.combo = 0;
    state.waveTargetCount = 22 + waveNum * 6;
    state.spawnedInWave = 0;

    // Isi awal deretan bola di bagian luar track
    const initialCount = Math.min(12, state.waveTargetCount);
    for (let i = 0; i < initialCount; i++) {
      const s = totalTrackLength - i * BALL_DIAMETER;
      state.chain.push({
        s,
        colorIdx: randomColorIdx()
      });
      state.spawnedInWave++;
    }
    syncHud();
  }

  function resetGame() {
    state.lives = 3;
    state.score = 0;
    state.gameOver = false;
    state.shake = 0;
    state.particles = [];
    state.activeColorIdx = randomColorIdx();
    state.nextColorIdx = randomColorIdx();
    overlayEl.classList.remove("active");
    startWave(1);
  }

  // --- Efek Partikel ---
  function spawnBurst(x, y, colorHex, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 1.6 + Math.random() * 3.8;
      state.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 1,
        color: colorHex,
        r: 3 + Math.random() * 3.5
      });
    }
  }

  // --- Mekanik Match-3+ & Combo Khas Zuma ---
  function resolveMatchesFrom(startIdx) {
    if (startIdx < 0 || startIdx >= state.chain.length) return;
    let totalPopped = 0;
    let currentIdx = startIdx;
    let chainStep = 0;

    while (currentIdx >= 0 && currentIdx < state.chain.length) {
      const targetColor = state.chain[currentIdx].colorIdx;
      let left = currentIdx;
      let right = currentIdx;

      while (left - 1 >= 0 && state.chain[left - 1].colorIdx === targetColor) left--;
      while (right + 1 < state.chain.length && state.chain[right + 1].colorIdx === targetColor) right++;

      const matchCount = right - left + 1;
      if (matchCount < 3) break;

      chainStep++;
      state.combo = chainStep;
      const removed = state.chain.splice(left, matchCount);
      totalPopped += removed.length;

      removed.forEach(b => {
        const pt = getPointAtS(b.s);
        spawnBurst(pt.x, pt.y, COLORS[b.colorIdx].fill, 10);
      });

      playTone(340 + chainStep * 120, 0.16, "triangle", 0.1);
      state.score += removed.length * 25 * chainStep;

      // Tarik bagian belakang (indeks >= left) mendekat ke depan agar celah tertutup
      if (left > 0 && left < state.chain.length) {
        const frontNeighborS = state.chain[left - 1].s;
        const desiredS = frontNeighborS + BALL_DIAMETER;
        const delta = desiredS - state.chain[left].s;
        for (let k = left; k < state.chain.length; k++) {
          state.chain[k].s += delta;
        }
        // Cek apakah pertemuan di batas `left - 1` dan `left` punya warna sama untuk combo lanjutan
        if (state.chain[left - 1].colorIdx === state.chain[left].colorIdx) {
          currentIdx = left;
          continue;
        }
      }
      break;
    }

    if (totalPopped === 0) {
      state.combo = 0;
    }
    syncHud();
  }

  // --- Rapikan Jarak Antarbola pada Chain ---
  function enforceChainSpacing() {
    if (state.chain.length === 0) return;

    // Dari depan ke belakang: bola belakang tidak boleh menembus bola di depannya (s lebih kecil)
    for (let i = 1; i < state.chain.length; i++) {
      const minAllowedS = state.chain[i - 1].s + BALL_DIAMETER;
      if (state.chain[i].s < minAllowedS) {
        state.chain[i].s = minAllowedS;
      }
    }
  }

  // --- Update Logika Game ---
  function update(dt) {
    if (state.gameOver) return;

    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 28);
    }

    const baseSpeed = 34 + (state.wave - 1) * 7.5; // px per detik di sepanjang track

    // Gerakkan deretan bola menuju skull pit (s mengecil menuju 0)
    for (let i = 0; i < state.chain.length; i++) {
      state.chain[i].s -= baseSpeed * dt;
    }
    enforceChainSpacing();

    // Spawn bola baru dari pintu masuk (s = totalTrackLength) jika masih ada kuota wave
    if (state.spawnedInWave < state.waveTargetCount) {
      const lastBall = state.chain[state.chain.length - 1];
      const canSpawn = !lastBall || lastBall.s <= totalTrackLength - BALL_DIAMETER;
      if (canSpawn) {
        state.chain.push({
          s: totalTrackLength,
          colorIdx: randomColorIdx()
        });
        state.spawnedInWave++;
      }
    } else if (state.chain.length === 0) {
      // Menang wave! Naik ke wave berikutnya
      playTone(580, 0.25, "sine", 0.1);
      state.score += 150 * state.wave;
      startWave(state.wave + 1);
      return;
    }

    // Cek bahaya: bola terdepan masuk ke skull pit (s <= 8)
    if (state.chain.length > 0 && state.chain[0].s <= 8) {
      state.lives -= 1;
      state.shake = 12;
      playTone(130, 0.35, "sawtooth", 0.12);
      syncHud();

      if (state.lives <= 0) {
        state.gameOver = true;
        overlayTitleEl.textContent = "GAME OVER";
        overlayStatsEl.textContent = `Skor Akhir: ${state.score} • Wave Tercapai: ${state.wave}`;
        overlayEl.classList.add("active");
        return;
      } else {
        // Ulang gelombang saat ini dengan nyawa tersisa
        startWave(state.wave);
        return;
      }
    }

    // Update peluru & deteksi tumbukan ke bola di track
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.52;

    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      b.x += b.vx * dt * 60;
      b.y += b.vy * dt * 60;

      // Keluar layar
      if (b.x < -30 || b.x > canvas.width + 30 || b.y < -30 || b.y > canvas.height + 30) {
        state.bullets.splice(i, 1);
        continue;
      }

      // Cek tabrakan dengan bola pada chain
      let hitIdx = -1;
      let bestDist = Infinity;
      for (let j = 0; j < state.chain.length; j++) {
        const p = getPointAtS(state.chain[j].s);
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < BALL_DIAMETER - 2 && d < bestDist) {
          bestDist = d;
          hitIdx = j;
        }
      }

      if (hitIdx !== -1) {
        const hitBall = state.chain[hitIdx];
        const hitPos = getPointAtS(hitBall.s);

        // Tentukan apakah disisipkan di depan (s lebih kecil) atau belakang (s lebih besar) bola yang terkena
        const prevPos = hitIdx > 0 ? getPointAtS(hitBall.s - BALL_DIAMETER * 0.5) : hitPos;
        const nextPos = getPointAtS(hitBall.s + BALL_DIAMETER * 0.5);
        const distToPrev = Math.hypot(b.x - prevPos.x, b.y - prevPos.y);
        const distToNext = Math.hypot(b.x - nextPos.x, b.y - nextPos.y);

        const insertIdx = distToPrev < distToNext ? hitIdx : hitIdx + 1;
        const insertS = hitBall.s;

        // Geser bola mulai dari insertIdx ke belakang agar memberi ruang bagi bola baru
        for (let k = insertIdx; k < state.chain.length; k++) {
          state.chain[k].s += BALL_DIAMETER;
        }
        state.chain.splice(insertIdx, 0, {
          s: insertS,
          colorIdx: b.colorIdx
        });
        enforceChainSpacing();

        state.bullets.splice(i, 1);
        playTone(460, 0.08, "sine", 0.07);
        resolveMatchesFrom(insertIdx);
      }
    }

    // Update partikel
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vx *= 0.95;
      pt.vy *= 0.95;
      pt.life -= dt * 2.2;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
  }

  // --- Render Visual ---
  function drawBall(x, y, colorIdx, radius = BALL_RADIUS) {
    const c = COLORS[colorIdx];
    ctx.save();
    ctx.shadowColor = c.glow;
    ctx.shadowBlur = 10;

    const grad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.15, x, y, radius);
    grad.addColorStop(0, c.rim);
    grad.addColorStop(0.45, c.fill);
    grad.addColorStop(1, "#111");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Kilau kecil di sudut atas kiri
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.arc(x - radius * 0.32, y - radius * 0.32, radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      const sx = (Math.random() - 0.5) * state.shake;
      const sy = (Math.random() - 0.5) * state.shake;
      ctx.translate(sx, sy);
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Gambar jalur spiral
    if (trackSamples.length > 1) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Bayangan luar jalur
      ctx.strokeStyle = "rgba(5, 12, 8, 0.75)";
      ctx.lineWidth = BALL_DIAMETER + 8;
      ctx.beginPath();
      ctx.moveTo(trackSamples[0].x, trackSamples[0].y);
      for (let i = 1; i < trackSamples.length; i += 2) {
        ctx.lineTo(trackSamples[i].x, trackSamples[i].y);
      }
      ctx.stroke();

      // Permukaan dalam jalur
      ctx.strokeStyle = "rgba(63, 108, 82, 0.25)";
      ctx.lineWidth = BALL_DIAMETER - 2;
      ctx.stroke();
      ctx.restore();

      // Skull pit di ujung (indeks terakhir)
      const pit = trackSamples[trackSamples.length - 1];
      ctx.save();
      ctx.fillStyle = "#2b0d12";
      ctx.strokeStyle = "#ff5c6c";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pit.x, pit.y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ff8fa3";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PIT", pit
search.opensuse.org/
sudo tee /usr/local/bin/zuma-hackweek > /dev/null << 'EOF'
#!/usr/bin/env bash
cd "$HOME/hackweek-zuma/Zuma" || exit 1
python3 -u -m http.server 8080 --bind 127.0.0.1 &
PID=$!
trap "kill $PID 2>/dev/null || true" EXIT
echo "Game berjalan di http://127.0.0.1:8080 (tekan Ctrl+C untuk berhenti)"
wait $PID
