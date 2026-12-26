        (function() {
            let canvas = null, ctx = null;
            let width = 0, height = 0;
            let animId = null;
            let currentMode = 'default';
            let mouse = { x: -1000, y: -1000, lastX: -1000, lastY: -1000, vx: 0, vy: 0, active: false };
            let smoothMouse = { x: -1000, y: -1000 };

            // --- 1. MAGNETIC DOT GRID ---
            let dots = [];
            const DOT_SPACING = 28;
            const MOUSE_RADIUS = 145;
            const MAX_PULL = 22;

            function initDots() {
                dots = [];
                let cols = Math.ceil(width / DOT_SPACING) + 2;
                let rows = Math.ceil(height / DOT_SPACING) + 2;
                for (let r = 0; r < rows; r++) {
                    for (let c = 0; c < cols; c++) {
                        let ox = c * DOT_SPACING;
                        let oy = r * DOT_SPACING;
                        dots.push({
                            ox: ox, oy: oy,
                            x: ox, y: oy,
                            r: 1.5,
                            alpha: 0.16,
                            isAccent: false,
                            active: false
                        });
                    }
                }
            }

            function renderDots(isDark, accentColor) {
                let restingColor = isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(100, 116, 139, 0.18)';
                ctx.beginPath();
                ctx.fillStyle = restingColor;
                let activeDots = [];

                for (let i = 0; i < dots.length; i++) {
                    let d = dots[i];
                    let dx = mouse.x - d.ox;
                    let dy = mouse.y - d.oy;

                    if (mouse.active && Math.abs(dx) < MOUSE_RADIUS && Math.abs(dy) < MOUSE_RADIUS) {
                        let dist = Math.hypot(dx, dy);
                        if (dist < MOUSE_RADIUS) {
                            d.active = true;
                            let t = 1 - (dist / MOUSE_RADIUS);
                            let pullRatio = t * t * (3 - 2 * t);
                            let force = pullRatio * MAX_PULL;
                            let angle = Math.atan2(dy, dx);
                            let targetX = d.ox + Math.cos(angle) * force;
                            let targetY = d.oy + Math.sin(angle) * force;

                            d.x += (targetX - d.x) * 0.22;
                            d.y += (targetY - d.y) * 0.22;
                            d.r = Math.max(0.5, d.r + (1.5 + pullRatio * 1.9 - d.r) * 0.22);
                            d.alpha = 0.2 + pullRatio * 0.8;
                            d.isAccent = pullRatio > 0.28;
                            activeDots.push(d);
                            continue;
                        }
                    }

                    if (d.active) {
                        d.x += (d.ox - d.x) * 0.12;
                        d.y += (d.oy - d.y) * 0.12;
                        d.r = Math.max(0.5, d.r + (1.5 - d.r) * 0.12);
                        d.alpha += (0.16 - d.alpha) * 0.12;
                        if (Math.abs(d.x - d.ox) < 0.15 && Math.abs(d.y - d.oy) < 0.15) {
                            d.x = d.ox;
                            d.y = d.oy;
                            d.r = 1.5;
                            d.active = false;
                            d.alpha = 0.16;
                            d.isAccent = false;
                        } else {
                            activeDots.push(d);
                            continue;
                        }
                    }

                    ctx.moveTo(d.ox + 1.5, d.oy);
                    ctx.arc(d.ox, d.oy, 1.5, 0, Math.PI * 2);
                }
                ctx.fill();

                for (let i = 0; i < activeDots.length; i++) {
                    let ad = activeDots[i];
                    ctx.beginPath();
                    ctx.arc(ad.x, ad.y, Math.max(0.5, ad.r), 0, Math.PI * 2);
                    ctx.fillStyle = ad.isAccent ? accentColor : (isDark ? `rgba(255,255,255,${ad.alpha})` : `rgba(15,23,42,${ad.alpha})`);
                    ctx.fill();
                }
            }

            // --- 2. SUNSET (WARM LANTERN & LUMINOUS EMBERS) ---
            let embers = [];
            function initSunset() {
                embers = [];
                for (let i = 0; i < 32; i++) {
                    embers.push({
                        x: Math.random() * width,
                        y: Math.random() * height,
                        vx: (Math.random() - 0.5) * 0.5,
                        vy: -0.3 - Math.random() * 0.6,
                        r: 1.5 + Math.random() * 2.5,
                        color: Math.random() > 0.5 ? 'rgba(251, 146, 60, ' : 'rgba(244, 63, 94, ',
                        alpha: 0.25 + Math.random() * 0.55,
                        phase: Math.random() * Math.PI * 2,
                        phaseSpeed: 0.015 + Math.random() * 0.02
                    });
                }
            }

            function renderSunset(isDark) {
                for (let i = 0; i < embers.length; i++) {
                    let p = embers[i];
                    p.phase += p.phaseSpeed;
                    p.x += p.vx + Math.sin(p.phase) * 0.45;
                    p.y += p.vy;

                    // Gio doi huong dom lua nhe nhang khi chuot luot qua (khong choi mat)
                    let dx = p.x - mouse.x;
                    let dy = p.y - mouse.y;
                    let dist = Math.hypot(dx, dy);
                    if (dist < 120 && mouse.active) {
                        let angle = Math.atan2(dy, dx);
                        let draft = (1 - dist / 120) * 1.5;
                        p.x += Math.cos(angle + 0.3) * draft;
                        p.y += Math.sin(angle + 0.3) * draft - 0.3;
                    }

                    if (p.y < -20) { p.y = height + 10; p.x = Math.random() * width; }
                    if (p.x < -20) p.x = width + 10;
                    if (p.x > width + 20) p.x = -10;

                    let currentAlpha = p.alpha * (0.65 + Math.sin(p.phase) * 0.35);
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, Math.max(0.5, p.r), 0, Math.PI * 2);
                    ctx.fillStyle = p.color + currentAlpha + ')';
                    ctx.fill();
                }
            }

            // --- 3. OCEAN (FLUID WATER RIPPLES & BIOLUMINESCENT PLANKTON) ---
            let ripples = [];
            let bubbles = [];
            let lastRippleTime = 0;

            function initOcean() {
                bubbles = [];
                ripples = [];
                for (let i = 0; i < 26; i++) {
                    bubbles.push({
                        x: Math.random() * width,
                        y: Math.random() * height,
                        vy: -0.35 - Math.random() * 0.55,
                        r: 2 + Math.random() * 3.8,
                        phase: Math.random() * Math.PI * 2,
                        phaseSpeed: 0.02 + Math.random() * 0.02
                    });
                }
            }

            function renderOcean(isDark) {
                let now = Date.now();
                let moveDist = Math.hypot(mouse.x - mouse.lastX, mouse.y - mouse.lastY);
                if (mouse.active && moveDist > 8 && now - lastRippleTime > 110) {
                    ripples.push({
                        x: mouse.x, y: mouse.y,
                        r: 6, maxR: 90,
                        alpha: 0.55
                    });
                    mouse.lastX = mouse.x;
                    mouse.lastY = mouse.y;
                    lastRippleTime = now;
                }

                for (let i = ripples.length - 1; i >= 0; i--) {
                    let rip = ripples[i];
                    rip.r += 1.6;
                    rip.alpha -= 0.012;
                    if (rip.alpha <= 0 || rip.r >= rip.maxR) {
                        ripples.splice(i, 1);
                        continue;
                    }
                    ctx.beginPath();
                    ctx.arc(rip.x, rip.y, Math.max(0.5, rip.r), 0, Math.PI * 2);
                    ctx.strokeStyle = isDark ? `rgba(56, 189, 248, ${rip.alpha})` : `rgba(14, 165, 233, ${rip.alpha * 0.75})`;
                    ctx.lineWidth = 1.6;
                    ctx.stroke();
                }



                for (let i = 0; i < bubbles.length; i++) {
                    let b = bubbles[i];
                    b.phase += b.phaseSpeed;
                    b.x += Math.sin(b.phase) * 0.4;
                    b.y += b.vy;

                    let dx = b.x - mouse.x;
                    let dy = b.y - mouse.y;
                    let dist = Math.hypot(dx, dy);
                    if (dist < 100 && mouse.active) {
                        let push = (1 - dist / 100) * 2.6;
                        b.x += (dx / (dist || 1)) * push;
                    }

                    if (b.y < -15) { b.y = height + 15; b.x = Math.random() * width; }
                    ctx.beginPath();
                    ctx.arc(b.x, b.y, Math.max(0.5, b.r), 0, Math.PI * 2);
                    ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.38)' : 'rgba(14, 165, 233, 0.30)';
                    ctx.lineWidth = 1.2;
                    ctx.stroke();
                }
            }

            // --- 4. AURORA (BO TRÃ’N SIÃŠU MÆ¯á»¢T NHÆ¯ SÃ“NG BIá»‚N ÃŠM Äá»€M) ---
            let auroraTime = 0;
            function renderAurora(isDark) {
                auroraTime += 0.014;
                let layers = [
                    { yRatio: 0.30, amp: 55, speed: 0.8, colorStart: isDark ? 'rgba(16, 185, 129, 0.22)' : 'rgba(16, 185, 129, 0.15)', colorEnd: 'rgba(16, 185, 129, 0)' },
                    { yRatio: 0.50, amp: 65, speed: 1.1, colorStart: isDark ? 'rgba(6, 182, 212, 0.20)' : 'rgba(6, 182, 212, 0.14)', colorEnd: 'rgba(6, 182, 212, 0)' },
                    { yRatio: 0.70, amp: 50, speed: 0.7, colorStart: isDark ? 'rgba(168, 85, 247, 0.22)' : 'rgba(168, 85, 247, 0.15)', colorEnd: 'rgba(168, 85, 247, 0)' }
                ];

                for (let l of layers) {
                    let baseY = height * l.yRatio;
                    let pts = [];
                    let step = 26;

                    // TÃ­nh toÃ¡n tá»a Ä‘á»™ sÃ³ng vá»›i hÃ m cosine trÆ¡n nháºµn
                    for (let x = -50; x <= width + 50; x += step) {
                        let wave = Math.sin(x * 0.0026 + auroraTime * l.speed) * l.amp 
                                 + Math.cos(x * 0.0052 - auroraTime * 0.45) * (l.amp * 0.55)
                                 + Math.sin(x * 0.008 + auroraTime * 0.25) * (l.amp * 0.2);
                        let y = baseY + wave;

                        // Uá»‘n lÆ°á»£n bo trÃ²n hÃ¬nh chuÃ´ng (Gaussian Bell Curve) - KHÃ”NG BAO GIá»œ bá»‹ nhá»n tam giÃ¡c!
                        if (mouse.active) {
                            let absDx = Math.abs(x - mouse.x);
                            if (absDx < 260) {
                                let norm = absDx / 260;
                                let bell = Math.cos(norm * Math.PI * 0.5);
                                let pull = bell * bell; // Uá»‘n mÆ°á»£t 2 bá» vai cá»§a sÃ³ng
                                y += (mouse.y - y) * pull * 0.46;
                            }
                        }
                        pts.push({ x: x, y: y });
                    }

                    // Váº½ Ä‘Æ°á»ng cong sÃ³ng biá»ƒn bo trÃ²n trÆ¡n tru báº±ng thuáº­t toÃ¡n BÃ©zier trung Ä‘iá»ƒm
                    ctx.beginPath();
                    ctx.moveTo(0, height);
                    ctx.lineTo(pts[0].x, pts[0].y);

                    for (let i = 0; i < pts.length - 1; i++) {
                        let xc = (pts[i].x + pts[i + 1].x) / 2;
                        let yc = (pts[i].y + pts[i + 1].y) / 2;
                        ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
                    }
                    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
                    ctx.lineTo(width, height);
                    ctx.closePath();

                    let grad = ctx.createLinearGradient(0, Math.max(0, baseY - 80), 0, height);
                    grad.addColorStop(0, l.colorStart);
                    grad.addColorStop(0.5, l.colorEnd);
                    ctx.fillStyle = grad;
                    ctx.fill();
                }


            }

            // --- 5. PASTEL (SQUISHY JELLY MARSHMALLOW BLOBS) ---
            let pastelBlobs = [];
            const PASTEL_PALETTE = ['#fda4af', '#d8b4fe', '#fed7aa', '#a7f3d0', '#bae6fd', '#fef08a'];

            function initPastel() {
                pastelBlobs = [];
                for (let i = 0; i < 18; i++) {
                    pastelBlobs.push({
                        x: Math.random() * width,
                        y: Math.random() * height,
                        vx: (Math.random() - 0.5) * 0.6,
                        vy: (Math.random() - 0.5) * 0.6,
                        r: 24 + Math.random() * 28,
                        color: PASTEL_PALETTE[i % PASTEL_PALETTE.length],
                        scaleX: 1, scaleY: 1
                    });
                }
            }

            function renderPastel(isDark) {
                for (let i = 0; i < pastelBlobs.length; i++) {
                    let b = pastelBlobs[i];
                    b.x += b.vx;
                    b.y += b.vy;

                    if (b.x < b.r) { b.x = b.r; b.vx *= -1; }
                    if (b.x > width - b.r) { b.x = width - b.r; b.vx *= -1; }
                    if (b.y < b.r) { b.y = b.r; b.vy *= -1; }
                    if (b.y > height - b.r) { b.y = height - b.r; b.vy *= -1; }

                    let dx = b.x - mouse.x;
                    let dy = b.y - mouse.y;
                    let dist = Math.hypot(dx, dy);
                    let reactRange = b.r + 105;

                    if (dist < reactRange && mouse.active) {
                        let repel = (1 - dist / reactRange) * 5.2;
                        b.x += (dx / (dist || 1)) * repel;
                        b.y += (dy / (dist || 1)) * repel;
                        b.scaleX = 1 + repel * 0.045;
                        b.scaleY = 1 - repel * 0.045;
                    } else {
                        b.scaleX += (1 - b.scaleX) * 0.08;
                        b.scaleY += (1 - b.scaleY) * 0.08;
                    }

                    ctx.save();
                    ctx.translate(b.x, b.y);
                    ctx.scale(b.scaleX, b.scaleY);
                    ctx.beginPath();
                    ctx.arc(0, 0, Math.max(0.5, b.r), 0, Math.PI * 2);
                    ctx.fillStyle = b.color;
                    ctx.globalAlpha = isDark ? 0.16 : 0.26;
                    ctx.fill();
                    ctx.restore();
                }
                ctx.globalAlpha = 1;
            }

            // --- 6. GALAXY (MUA SAO BANG LIEN TUC, CUC QUANG BAC CUC RANDOM MAU & 110 VI SAO) ---
            let stars = [];
            let meteors = [];
            let stardust = [];
            let galaxyAuroraTime = 0;
            let galaxyAuroraPalette = null;

            // Ngan hang bang mau Cuc quang Bac Cuc ruc ro ngau nhien
            const GALAXY_AURORA_PALETTES = [
                // 1. Bac Cuc co dien: Ngoc luc bao & Xanh lam bang gia
                { name: 'Emerald Arctic', c1: 'rgba(16, 185, 129, 0.24)', c2: 'rgba(6, 182, 212, 0.16)', c3: 'rgba(16, 185, 129, 0)' },
                // 2. Vu tru tim mong mo: Tim Neon & Hong Magenta
                { name: 'Cosmic Violet', c1: 'rgba(168, 85, 247, 0.26)', c2: 'rgba(236, 72, 153, 0.18)', c3: 'rgba(168, 85, 247, 0)' },
                // 3. Bang tuyet Bac Cuc: Xanh Cyan Dien & Tim Cham Indigo
                { name: 'Polar Blue', c1: 'rgba(56, 189, 248, 0.26)', c2: 'rgba(99, 102, 241, 0.18)', c3: 'rgba(56, 189, 248, 0)' },
                // 4. Cuc quang mat troi: Vang Ho Phach & Do Hong Lua
                { name: 'Solar Aurora', c1: 'rgba(251, 191, 36, 0.22)', c2: 'rgba(244, 63, 94, 0.18)', c3: 'rgba(244, 63, 94, 0)' },
                // 5. Suong dem Bac Au: Xanh Bac Ha & Tim Oai Huong
                { name: 'Nordic Mint', c1: 'rgba(52, 211, 153, 0.24)', c2: 'rgba(192, 132, 252, 0.18)', c3: 'rgba(52, 211, 153, 0)' },
                // 6. Bao tu do tham: Do San Ho & Xanh Ngoc Bien Sau
                { name: 'Crimson Storm', c1: 'rgba(244, 63, 94, 0.24)', c2: 'rgba(20, 184, 166, 0.18)', c3: 'rgba(20, 184, 166, 0)' }
            ];

            function initGalaxy() {
                stars = [];
                meteors = [];
                stardust = [];
                galaxyAuroraTime = Math.random() * 100;

                // Chon ngau nhien 1 bang mau Cuc quang moi lan doi sang nen Ngan Ha
                galaxyAuroraPalette = GALAXY_AURORA_PALETTES[Math.floor(Math.random() * GALAXY_AURORA_PALETTES.length)];

                // 110 ngoi sao da tang chieu sau
                for (let i = 0; i < 110; i++) {
                    stars.push({
                        x: Math.random() * width,
                        y: Math.random() * height,
                        r: 0.8 + Math.random() * 2.3,
                        angle: Math.random() * Math.PI * 2,
                        distFromCenter: 35 + Math.random() * 320,
                        orbitSpeed: 0.005 + Math.random() * 0.014,
                        baseSpeedX: (Math.random() - 0.5) * 0.25,
                        baseSpeedY: (Math.random() - 0.5) * 0.25,
                        phase: Math.random() * Math.PI * 2,
                        phaseSpeed: 0.02 + Math.random() * 0.04,
                        color: Math.random() > 0.6 ? 'rgba(192, 132, 252, ' : (Math.random() > 0.3 ? 'rgba(125, 211, 252, ' : 'rgba(255, 255, 255, ')
                    });
                }

                // Khoi tao dot mua sao bang ban dau
                for (let i = 0; i < 4; i++) {
                    spawnMeteor(true);
                }
            }

            function spawnMeteor(randomY = false) {
                let speed = 9 + Math.random() * 6;
                let angle = 0.62 + (Math.random() - 0.5) * 0.15; // goc bay tu phai tren chech xuong trai duoi
                meteors.push({
                    x: Math.random() * (width + 200),
                    y: randomY ? Math.random() * height * 0.6 : -40 - Math.random() * 50,
                    vx: -Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    len: 70 + Math.random() * 80,
                    size: 1.5 + Math.random() * 1.5,
                    alpha: 0.85 + Math.random() * 0.15,
                    trailColor: Math.random() > 0.4 ? 'rgba(255, 255, 255, ' : 'rgba(199, 210, 254, '
                });
            }

            function renderGalaxy(isDark) {
                // --- A. CUC QUANG BAC CUC CHUYEN MAU NGAU NHIEN BO TRON MEM MAI PHIA SAU ---
                if (galaxyAuroraPalette) {
                    galaxyAuroraTime += 0.012;
                    let layers = [
                        { yRatio: 0.24, amp: 48, speed: 0.85, colorStart: galaxyAuroraPalette.c1, colorMid: galaxyAuroraPalette.c2 },
                        { yRatio: 0.42, amp: 58, speed: 1.15, colorStart: galaxyAuroraPalette.c2, colorMid: galaxyAuroraPalette.c1 }
                    ];

                    for (let l of layers) {
                        let baseY = height * l.yRatio;
                        let pts = [];
                        let step = 28;

                        for (let x = -50; x <= width + 50; x += step) {
                            let wave = Math.sin(x * 0.0028 + galaxyAuroraTime * l.speed) * l.amp
                                     + Math.cos(x * 0.0058 - galaxyAuroraTime * 0.5) * (l.amp * 0.5);
                            let y = baseY + wave;

                            // Uon luon bo tron Ãªm ai khi co chuot
                            if (mouse.active) {
                                let absDx = Math.abs(x - mouse.x);
                                if (absDx < 240) {
                                    let bell = Math.cos((absDx / 240) * Math.PI * 0.5);
                                    y += (mouse.y - y) * (bell * bell) * 0.38;
                                }
                            }
                            pts.push({ x: x, y: y });
                        }

                        ctx.beginPath();
                        ctx.moveTo(0, height);
                        ctx.lineTo(pts[0].x, pts[0].y);

                        for (let i = 0; i < pts.length - 1; i++) {
                            let xc = (pts[i].x + pts[i + 1].x) / 2;
                            let yc = (pts[i].y + pts[i + 1].y) / 2;
                            ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
                        }
                        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
                        ctx.lineTo(width, height);
                        ctx.closePath();

                        let grad = ctx.createLinearGradient(0, Math.max(0, baseY - 70), 0, height);
                        grad.addColorStop(0, l.colorStart);
                        grad.addColorStop(0.35, l.colorMid);
                        grad.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
                        ctx.fillStyle = grad;
                        ctx.fill();
                    }
                }

                // --- B. VET BUI SAO VU TRU (STARDUST SPARKLES) KHI CHUOT DI CHUYEN ---
                if (mouse.active && Math.hypot(mouse.vx, mouse.vy) > 1.2 && stardust.length < 35) {
                    stardust.push({
                        x: mouse.x + (Math.random() - 0.5) * 14,
                        y: mouse.y + (Math.random() - 0.5) * 14,
                        vx: (Math.random() - 0.5) * 0.4,
                        vy: (Math.random() - 0.5) * 0.4 - 0.15,
                        r: 0.9 + Math.random() * 1.4,
                        alpha: 0.85,
                        decay: 0.025 + Math.random() * 0.02,
                        color: Math.random() > 0.5 ? '255, 255, 255' : '216, 180, 254'
                    });
                }

                for (let i = stardust.length - 1; i >= 0; i--) {
                    let p = stardust[i];
                    p.x += p.vx;
                    p.y += p.vy;
                    p.alpha -= p.decay;
                    if (p.alpha <= 0) {
                        stardust.splice(i, 1);
                        continue;
                    }
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                    ctx.fillStyle = `rgba(${p.color}, ${p.alpha})`;
                    ctx.fill();
                }

                // --- C. 110 NGOI SAO BAY TU NHIEN & PHAT SANG LAP LANH KHI CHUOT LUOT QUA ---
                for (let i = 0; i < stars.length; i++) {
                    let s = stars[i];
                    s.phase += s.phaseSpeed;

                    s.x += s.baseSpeedX;
                    s.y += s.baseSpeedY;
                    if (s.x < 0) s.x = width;
                    if (s.x > width) s.x = 0;
                    if (s.y < 0) s.y = height;
                    if (s.y > height) s.y = 0;

                    let alpha = 0.3 + Math.sin(s.phase) * 0.35;
                    let radius = s.r;

                    // Tuong tac tinh te: chuot luot qua lam ngoi sao bung sang va nhe nhang bay chech di
                    if (mouse.active) {
                        let dx = s.x - mouse.x;
                        let dy = s.y - mouse.y;
                        if (Math.abs(dx) < 110 && Math.abs(dy) < 110) {
                            let dist = Math.hypot(dx, dy);
                            if (dist < 110) {
                                let proximity = 1 - (dist / 110);
                                alpha = Math.min(1, alpha + proximity * 0.65);
                                radius = s.r * (1 + proximity * 0.55);
                                s.x += (dx / (dist || 1)) * proximity * 0.8;
                                s.y += (dy / (dist || 1)) * proximity * 0.8;
                            }
                        }
                    }

                    ctx.beginPath();
                    ctx.arc(s.x, s.y, Math.max(0.5, radius), 0, Math.PI * 2);
                    ctx.fillStyle = s.color + Math.max(0.1, alpha) + ')';
                    ctx.fill();
                }

                // --- D. MUA SAO BANG LIEN TUC & HOANH TRANG ---
                // Tu dong sinh them sao bang de luon co 3-5 sao bang tren bau troi
                if (meteors.length < 5 && Math.random() < 0.06) {
                    spawnMeteor(false);
                }

                // Neu chuot vung nhanh, kich hoat con mua sao bang bang qua chuot
                if (mouse.active && Math.hypot(mouse.vx, mouse.vy) > 18 && Math.random() < 0.2) {
                    spawnMeteor(false);
                }

                for (let i = meteors.length - 1; i >= 0; i--) {
                    let m = meteors[i];
                    m.x += m.vx;
                    m.y += m.vy;
                    m.alpha -= 0.015;

                    if (m.alpha <= 0 || m.x < -200 || m.y > height + 200) {
                        meteors.splice(i, 1);
                        continue;
                    }

                    // Tinh diem duoi cua sao bang
                    let hyp = Math.hypot(m.vx, m.vy);
                    let tailX = m.x - (m.vx / hyp) * m.len;
                    let tailY = m.y - (m.vy / hyp) * m.len;

                    // Ve vet duoi sao bang vuot qua bau troi
                    let meteorGrad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
                    meteorGrad.addColorStop(0, `rgba(255, 255, 255, ${m.alpha})`);
                    meteorGrad.addColorStop(0.3, m.trailColor + (m.alpha * 0.7) + ')');
                    meteorGrad.addColorStop(1, m.trailColor + '0)');

                    ctx.beginPath();
                    ctx.moveTo(m.x, m.y);
                    ctx.lineTo(tailX, tailY);
                    ctx.strokeStyle = meteorGrad;
                    ctx.lineWidth = m.size;
                    ctx.stroke();

                    // Dau sao bang sang ruc
                    ctx.beginPath();
                    ctx.arc(m.x, m.y, m.size * 1.3, 0, Math.PI * 2);
                    ctx.fillStyle = `rgba(255, 255, 255, ${m.alpha})`;
                    ctx.fill();
                }
            }
            // --- 7. MESH (CYBER QUANTUM SYNAPSE NETWORK - TIEN TIEN NHAT) ---
            let meshNodes = [];
            let meshPulses = [];

            function initMesh() {
                meshNodes = [];
                meshPulses = [];
                meshPulses = [];
                for (let i = 0; i < 48; i++) {
                    meshNodes.push({
                        x: Math.random() * width,
                        y: Math.random() * height,
                        vx: (Math.random() - 0.5) * 0.65,
                        vy: (Math.random() - 0.5) * 0.65,
                        r: 1.8 + Math.random() * 1.6,
                        isHub: (i % 7 === 0), // Diem nut chu chot Hub
                        rot: Math.random() * Math.PI * 2,
                        energy: 0
                    });
                }
            }

            function renderMesh(isDark) {
                // 1. Cap nhat vi tri cac diem nut
                for (let i = 0; i < meshNodes.length; i++) {
                    let n = meshNodes[i];
                    n.x += n.vx;
                    n.y += n.vy;
                    if (n.x < 0 || n.x > width) n.vx *= -1;
                    if (n.y < 0 || n.y > height) n.vy *= -1;
                    if (n.isHub) n.rot += 0.012;

                    // Luc hut tu truong rat nhe nhang, khong giat cuc
                    if (mouse.active) {
                        let dx = mouse.x - n.x;
                        let dy = mouse.y - n.y;
                        let dist = Math.hypot(dx, dy);
                        if (dist < 130) {
                            let pull = (1 - dist / 130) * 0.9;
                            n.x += (dx / dist) * pull;
                            n.y += (dy / dist) * pull;
                            n.energy = Math.max(n.energy, (1 - dist / 130) * 0.85);
                        }
                    }

                    n.energy *= 0.94; // Giam dan nang luong

                    // Ve diem nut
                    ctx.beginPath();
                    ctx.arc(n.x, n.y, Math.max(0.5, n.r + n.energy * 1.3), 0, Math.PI * 2);
                    ctx.fillStyle = n.isHub 
                        ? (isDark ? '#e879f9' : '#c026d3') 
                        : (isDark ? 'rgba(56, 189, 248, 0.75)' : 'rgba(2, 132, 199, 0.65)');
                    ctx.fill();

                    // Diem nut Hub co vong kim cuong xoay thanh lich
                    if (n.isHub) {
                        ctx.save();
                        ctx.translate(n.x, n.y);
                        ctx.rotate(n.rot);
                        ctx.beginPath();
                        ctx.strokeRect(-5, -5, 10, 10);
                        ctx.strokeStyle = isDark ? 'rgba(217, 70, 239, 0.45)' : 'rgba(192, 38, 211, 0.35)';
                        ctx.lineWidth = 0.9;
                        ctx.stroke();
                        ctx.restore();
                    }
                }

                // Ket noi thanh lich toi da 2 diem nut gan nhat voi chuot (khong roi mat nhu mang nhen)
                if (mouse.active) {
                    let nearby = [];
                    for (let i = 0; i < meshNodes.length; i++) {
                        let n = meshNodes[i];
                        let dist = Math.hypot(mouse.x - n.x, mouse.y - n.y);
                        if (dist < 120) {
                            nearby.push({ node: n, dist: dist });
                        }
                    }
                    nearby.sort((a, b) => a.dist - b.dist);
                    let count = Math.min(2, nearby.length);
                    for (let k = 0; k < count; k++) {
                        let item = nearby[k];
                        let lineAlpha = (1 - item.dist / 120) * (isDark ? 0.32 : 0.22);
                        ctx.beginPath();
                        ctx.moveTo(item.node.x, item.node.y);
                        ctx.lineTo(mouse.x, mouse.y);
                        ctx.strokeStyle = item.node.isHub ? `rgba(217, 70, 239, ${lineAlpha})` : `rgba(56, 189, 248, ${lineAlpha})`;
                        ctx.lineWidth = 0.8;
                        ctx.stroke();
                    }
                }

                // 2. Noi cac diem nut lan can voi nhau & sinh xung tin hieu (Data Pulses)
                for (let i = 0; i < meshNodes.length; i++) {
                    for (let j = i + 1; j < meshNodes.length; j++) {
                        let dx = meshNodes[i].x - meshNodes[j].x;
                        if (Math.abs(dx) >= 110) continue;
                        let dy = meshNodes[i].y - meshNodes[j].y;
                        if (Math.abs(dy) >= 110) continue;
                        let dist = Math.hypot(dx, dy);
                        if (dist < 110) {
                            ctx.beginPath();
                            ctx.moveTo(meshNodes[i].x, meshNodes[i].y);
                            ctx.lineTo(meshNodes[j].x, meshNodes[j].y);
                            let alpha = (1 - dist / 110) * (isDark ? 0.28 : 0.18);
                            ctx.strokeStyle = isDark ? `rgba(148, 163, 184, ${alpha})` : `rgba(100, 116, 139, ${alpha})`;
                            ctx.lineWidth = 0.95;
                            ctx.stroke();

                            // Sinh xung tin hieu chay doc theo day
                            if (Math.random() < 0.003 && meshPulses.length < 15) {
                                meshPulses.push({
                                    fromNode: meshNodes[i],
                                    toNode: meshNodes[j],
                                    progress: 0,
                                    speed: 0.02 + Math.random() * 0.025
                                });
                            }
                        }
                    }
                }

                // 3. Ve cac goi xung tin hieu (Data Pulses) chay doc theo mang luoi
                for (let k = meshPulses.length - 1; k >= 0; k--) {
                    let pulse = meshPulses[k];
                    pulse.progress += pulse.speed;
                    if (pulse.progress >= 1) {
                        meshPulses.splice(k, 1);
                        continue;
                    }
                    let px = pulse.fromNode.x + (pulse.toNode.x - pulse.fromNode.x) * pulse.progress;
                    let py = pulse.fromNode.y + (pulse.toNode.y - pulse.fromNode.y) * pulse.progress;

                    ctx.beginPath();
                    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
                    ctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
                    ctx.fill();
                }
            }

            // --- 8. SAKURA (CANH HOA ANH DAO CO KHUYT CHE DOI & HOA 5 CANH CHUAN XAC) ---
            let petals = [];

            // Ham ve canh hoa anh dao chan thuc voi khe cháº» Ä‘Ã´i (V-notch) dac trung
            function drawSakuraPetalShape(size) {
                let h = size;
                let w = size * 0.62;
                ctx.beginPath();
                ctx.moveTo(0, h * 0.65); // Cuong canh hoa
                // Bau cong trai len
                ctx.bezierCurveTo(-w * 0.85, h * 0.3, -w * 1.15, -h * 0.35, -w * 0.55, -h * 0.75);
                // Khe che doi hinh chu V mem mai o dinh canh hoa (dac trung hoa anh dao, khong bao gio bi nham thanh la cay)
                ctx.bezierCurveTo(-w * 0.25, -h * 0.82, -w * 0.06, -h * 0.48, 0, -h * 0.42);
                // Canh phai
                ctx.bezierCurveTo(w * 0.06, -h * 0.48, w * 0.25, -h * 0.82, w * 0.55, -h * 0.75);
                // Bau cong phai xuong cuong
                ctx.bezierCurveTo(w * 1.15, -h * 0.35, w * 0.85, h * 0.3, 0, h * 0.65);
                ctx.closePath();

                // Gradient mau hong phan trang sua loang dan sang hong sen ruc ro o dau canh
                let grad = ctx.createLinearGradient(0, h * 0.65, 0, -h * 0.8);
                grad.addColorStop(0, '#fff1f2'); // Cuong trang sua hong nhe
                grad.addColorStop(0.55, '#fbcfe8'); // Giua canh hong phan
                grad.addColorStop(1, '#f43f5e'); // Dinh canh hong dao ruc ro
                ctx.fillStyle = grad;
                ctx.fill();

                // Gan song canh hoa tinh te
                ctx.beginPath();
                ctx.moveTo(0, h * 0.5);
                ctx.lineTo(0, -h * 0.2);
                ctx.strokeStyle = 'rgba(244, 63, 94, 0.22)';
                ctx.lineWidth = 0.8;
                ctx.stroke();
            }

            // Ham ve nguyen ca bong hoa anh dao 5 canh no ro
            function drawFullSakuraFlowerShape(size) {
                for (let k = 0; k < 5; k++) {
                    ctx.save();
                    ctx.rotate((k * Math.PI * 2) / 5);
                    ctx.translate(0, -size * 0.42);
                    drawSakuraPetalShape(size * 0.58);
                    ctx.restore();
                }
                // Nuy hoa vang o giua
                ctx.beginPath();
                ctx.arc(0, 0, size * 0.16, 0, Math.PI * 2);
                ctx.fillStyle = '#fbbf24';
                ctx.fill();
            }

            function initSakura() {
                petals = [];
                for (let i = 0; i < 30; i++) {
                    petals.push({
                        x: Math.random() * width,
                        y: Math.random() * height,
                        vx: 0.35 + Math.random() * 0.65,
                        vy: 0.85 + Math.random() * 1.15,
                        size: 9 + Math.random() * 8,
                        flip: Math.random() * Math.PI * 2,
                        flipSpeed: 0.02 + Math.random() * 0.03,
                        tilt: Math.random() * Math.PI * 2,
                        tiltSpeed: 0.015 + Math.random() * 0.02,
                        angle: Math.random() * Math.PI * 2,
                        isFullFlower: (i % 6 === 0), // 1 trong 6 item la nguyen ca bong hoa 5 canh!
                        alpha: 0.55 + Math.random() * 0.35
                    });
                }
            }

            function renderSakura(isDark) {
                for (let i = 0; i < petals.length; i++) {
                    let p = petals[i];
                    p.flip += p.flipSpeed;
                    p.tilt += p.tiltSpeed;
                    p.angle += 0.012;
                    p.x += p.vx + Math.sin(p.flip) * 0.7;
                    p.y += p.vy;

                    // Luong gio chuot uon luon hat tung canh hoa bay len
                    if (mouse.active) {
                        let dx = p.x - mouse.x;
                        let dy = p.y - mouse.y;
                        let dist = Math.hypot(dx, dy);
                        if (dist < 140) {
                            let wind = (1 - dist / 140) * 4.2;
                            p.x += (dx / (dist || 1)) * wind;
                            p.y += (dy / (dist || 1)) * wind - 1.6; // Gio hat bop len cao
                        }
                    }

                    if (p.y > height + 25) { p.y = -25; p.x = Math.random() * width; }
                    if (p.x > width + 25) p.x = -25;

                    ctx.save();
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.angle);
                    // Lat lat 3D trong gio khong gian
                    ctx.scale(Math.cos(p.flip), Math.sin(p.tilt) * 0.35 + 0.75);
                    ctx.globalAlpha = p.alpha;

                    if (p.isFullFlower) {
                        drawFullSakuraFlowerShape(p.size * 1.3);
                    } else {
                        drawSakuraPetalShape(p.size);
                    }

                    ctx.restore();
                }
                ctx.globalAlpha = 1;
            }
            // --- 9. DEFAULT & CUSTOM (AMBIENT GLASS SPOTLIGHT) ---
            function renderSpotlight(isDark, accentRgb) {
                if (!mouse.active) return;
                let glow = ctx.createRadialGradient(smoothMouse.x, smoothMouse.y, 0, smoothMouse.x, smoothMouse.y, 220);
                glow.addColorStop(0, `rgba(${accentRgb}, ${isDark ? 0.06 : 0.035})`);
                glow.addColorStop(0.6, `rgba(${accentRgb}, ${isDark ? 0.015 : 0.008})`);
                glow.addColorStop(1, `rgba(${accentRgb}, 0)`);
                ctx.fillStyle = glow;
                ctx.fillRect(0, 0, width, height);
            }

            // --- ROBUST ANIMATION LOOP & CONTROLLER ---
            let cachedIsDark = false;
            let cachedAccentColor = '#2563eb';
            let cachedAccentRgb = '37, 99, 235';
            let lastThemeSync = 0;

            function syncThemeStyles(force) {
                let now = performance.now();
                if (!force && (now - lastThemeSync < 800)) return;
                lastThemeSync = now;
                cachedIsDark = document.body.classList.contains('theme-dark');
                try {
                    let style = getComputedStyle(document.documentElement);
                    cachedAccentColor = style.getPropertyValue('--accent-color').trim() || '#2563eb';
                    cachedAccentRgb = style.getPropertyValue('--accent-rgb').trim() || '37, 99, 235';
                } catch(e) {}
            }
            syncThemeStyles(true);

            let lastBgFrameTime = 0;
            let isUserScrolling = false;
            let examPaused = false;
            let scrollThrottleTimer = null;
            window.addEventListener('scroll', function() {
                isUserScrolling = true;
                if (scrollThrottleTimer) clearTimeout(scrollThrottleTimer);
                scrollThrottleTimer = setTimeout(() => { isUserScrolling = false; }, 100);
            }, { passive: true });

            function loop(timestamp) {
                if (!canvas || !ctx || examPaused || document.hidden) {
                    animId = null;
                    return;
                }

                let isIdle = (currentMode === 'default' && !mouse.active);
                if (isIdle) {
                    animId = null;
                    return;
                }

                let minInterval = isUserScrolling ? 32 : 16.6;
                if (timestamp && (timestamp - lastBgFrameTime) < minInterval) {
                    animId = requestAnimationFrame(loop);
                    return;
                }
                lastBgFrameTime = timestamp || performance.now();

                try {
                    if (mouse.active) {
                        smoothMouse.x += (mouse.x - smoothMouse.x) * 0.14;
                        smoothMouse.y += (mouse.y - smoothMouse.y) * 0.14;
                    }

                    // Tối ưu hóa: Không gọi getComputedStyle 60-144 lần/giây để tránh tụt FPS
                    syncThemeStyles(false);

                    ctx.save();
                    ctx.setTransform(1, 0, 0, 1, 0, 0);
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    ctx.restore();

                    switch (currentMode) {
                        case 'dotgrid':
                            renderDots(cachedIsDark, cachedAccentColor);
                            break;
                        case 'sunset':
                            renderSunset(cachedIsDark);
                            break;
                        case 'ocean':
                            renderOcean(cachedIsDark);
                            break;
                        case 'aurora':
                            renderAurora(cachedIsDark);
                            break;
                        case 'pastel':
                            renderPastel(cachedIsDark);
                            break;
                        case 'galaxy':
                            renderGalaxy(cachedIsDark);
                            break;
                        case 'mesh':
                            renderMesh(cachedIsDark);
                            break;
                        case 'sakura':
                            renderSakura(cachedIsDark);
                            break;
                        default:
                            renderSpotlight(cachedIsDark, cachedAccentRgb);
                            break;
                    }
                } catch (err) {
                    // Chống crash loop
                }

                animId = requestAnimationFrame(loop);
            }

            function resize() {
                if (!canvas) return;
                width = window.innerWidth;
                height = window.innerHeight;
                let dpr = 1.0;
                canvas.width = Math.round(width * dpr);
                canvas.height = Math.round(height * dpr);
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                syncThemeStyles(true);

                if (currentMode === 'dotgrid') initDots();
                if (currentMode === 'sunset') initSunset();
                if (currentMode === 'ocean') initOcean();
                if (currentMode === 'pastel') initPastel();
                if (currentMode === 'galaxy') initGalaxy();
                if (currentMode === 'mesh') initMesh();
                if (currentMode === 'sakura') initSakura();
            }

            function setMode(modeKey) {
                currentMode = modeKey || 'default';

                dots = [];
                embers = [];
                ripples = [];
                bubbles = [];
                pastelBlobs = [];
                stars = [];
                planets = [];
                meteors = [];
                stardust = [];
                meshNodes = [];
                meshPulses = [];
                petals = [];

                if (canvas && ctx) {
                    ctx.save();
                    ctx.setTransform(1, 0, 0, 1, 0, 0);
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    ctx.restore();
                }

                if (currentMode === 'dotgrid') initDots();
                if (currentMode === 'sunset') initSunset();
                if (currentMode === 'ocean') initOcean();
                if (currentMode === 'pastel') initPastel();
                if (currentMode === 'galaxy') initGalaxy();
                if (currentMode === 'mesh') initMesh();
                if (currentMode === 'sakura') initSakura();
            }

            window.initInteractiveBackground = function() {
                canvas = document.getElementById('bg-fx-canvas');
                if (!canvas) return;
                ctx = canvas.getContext('2d');

                window.addEventListener('resize', resize);
                window.addEventListener('pointermove', function(e) {
                    mouse.vx = e.clientX - mouse.x;
                    mouse.vy = e.clientY - mouse.y;
                    mouse.x = e.clientX;
                    mouse.y = e.clientY;
                    if (!mouse.active) {
                        smoothMouse.x = e.clientX;
                        smoothMouse.y = e.clientY;
                        mouse.lastX = e.clientX;
                        mouse.lastY = e.clientY;
                    }
                    mouse.active = true;
                    if (!examPaused && !document.hidden && !animId) loop();
                }, { passive: true });

                window.addEventListener('pointerleave', function() {
                    mouse.x = -1000;
                    mouse.y = -1000;
                    mouse.active = false;
                });

                document.addEventListener('visibilitychange', function() {
                    if (document.hidden || examPaused) {
                        if (animId) { cancelAnimationFrame(animId); animId = null; }
                    } else {
                        if (!animId) loop();
                    }
                });

                let saved = localStorage.getItem('azota_bg_style') || 'default';
                resize();
                setMode(saved);
                if (!examPaused && !animId) loop();
            };

            window.bgFX = {
                setMode: function(modeKey) {
                    setMode(modeKey);
                    if (!examPaused && !document.hidden && !animId) loop();
                },
                setExamPause: function(paused) {
                    examPaused = !!paused;
                    if (examPaused) {
                        if (animId) { cancelAnimationFrame(animId); animId = null; }
                        if (canvas && ctx) {
                            ctx.save();
                            ctx.setTransform(1, 0, 0, 1, 0, 0);
                            ctx.clearRect(0, 0, canvas.width, canvas.height);
                            ctx.restore();
                        }
                    } else if (!document.hidden && !animId) {
                        loop();
                    }
                }
            };
        })();
