        const STORAGE_KEY = 'azota_stem_data_master_v18';
        const DRAFT_KEY = 'azota_stem_quiz_draft_v18';
        const SESSION_KEY = 'azota_stem_session_v18';
        const SA_MARKER = '[]';
        const ANSWER_LINE_RE = /^\*?\s*(?:Đáp\s*án|Dap\s*an|ĐA|DA)\s*[:：=]\s*(.+)$/i;
        const EXPLANATION_LINE_RE = /^\*?\s*(?:Giải\s*thích|Giai\s*thich|GT)\s*[:：]\s*(.+)$/i;
        const TRANSLATION_LINE_RE = /^\*?\s*(?:Dịch|Dich)\s*[:：]\s*(.+)$/i;
        const DEFAULT_SCORING = { mcq: 0.25, tf: 1, sa: 0.5 };
        const TF_PROGRESSIVE = [0, 0.1, 0.25, 0.5, 1];
        const QUESTION_TIPS_KEY = 'azota_question_tips_v1';
        const SET_HISTORY_KEY = 'azota_set_history_v1';
        const BEST_SCORE_RESET_EPOCH = 'reset_2026_11_28_v1';
        const BEST_SCORE_RESET_DONE_KEY = 'azota_best_score_reset_epoch';
        const SERVER_SCORE_RESET_KEY = 'azota_score_reset_srv_ver';

        // 3 BỘ ĐỀ GỐC CỐ ĐỊNH (Tự động cập nhật / reset đồng bộ)
        const REMOTE_BANK_CACHE_KEY = 'azota_remote_bank_cache_v1';
        let DEFAULT_SETS = (window.__PRELOADED_DEFAULT_SETS && typeof window.__PRELOADED_DEFAULT_SETS === 'object') ? window.__PRELOADED_DEFAULT_SETS : {};
        let remoteBankSyncState = 'idle';

        let appData = { sets: {} };
        let currentActiveSetId = null;
        let activeQuizQuestions = [];
        let incorrectQuestionIndices = [];
        let incorrectQuestionSnapshots = [];
        let selectedMixedSetIds = new Set();
        let lastQuizOrigin = 'single'; // 'single' | 'mixed'
        let lastMixedConfig = null;
        let mixedModalSelectedCount = 0;
        let timerInterval = null;
        let remainingSeconds = 0;
        let isPreviewActive = false;
        let quizActive = false, quizEndTime = null, quizMode = 'full', quizStartedAt = 0;
        let currentFontSize = 1.05;

        let deletedBaseSetIds = new Set();

        function cloneSetObj(s) {
            return JSON.parse(JSON.stringify(s));
        }

        function areSetsEqual(a, b) {
            if(!a || !b) return false;
            return (a.name || '') === (b.name || '')
                && normalizeSectionSlashes(a.rawText || '') === normalizeSectionSlashes(b.rawText || '')
                && (a.timeLimit || 0) === (b.timeLimit || 0)
                && !!a.shuffleParts === !!b.shuffleParts
                && !!a.shuffleAllQuestions === !!b.shuffleAllQuestions
                && !!a.continuousNum === !!b.continuousNum
                && JSON.stringify(a.scoring || null) === JSON.stringify(b.scoring || null)
                && JSON.stringify(a.images || null) === JSON.stringify(b.images || null)
                && JSON.stringify(a.allowedUsers || null) === JSON.stringify(b.allowedUsers || null);
        }

        function buildSlimAppData() {
            let slimSets = {};
            for(let id in appData.sets) {
                if(DEFAULT_SETS[id]) deletedBaseSetIds.delete(id);
                if(!DEFAULT_SETS[id] || !areSetsEqual(appData.sets[id], DEFAULT_SETS[id])) {
                    slimSets[id] = appData.sets[id];
                }
            }
            return {
                _slim: true,
                sets: slimSets,
                deletedIds: Array.from(deletedBaseSetIds)
            };
        }

        function initApp() {
            try { localStorage.removeItem('azota_mistake_vault_v1'); } catch(e) {}
            if (typeof applyLocalScoreResetKeepAttempts === 'function') {
                applyLocalScoreResetKeepAttempts(BEST_SCORE_RESET_EPOCH, BEST_SCORE_RESET_DONE_KEY);
            }
            checkAuthOnLoad();
            deletedBaseSetIds = new Set();
            let parsedSaved = null;
            let saved = localStorage.getItem(STORAGE_KEY);
            if(saved) {
                try { parsedSaved = JSON.parse(saved); } catch(e) {}
            }
            if(parsedSaved && Array.isArray(parsedSaved.deletedIds)) {
                parsedSaved.deletedIds.forEach(id => deletedBaseSetIds.add(id));
            }

            if (Object.keys(DEFAULT_SETS).length === 0) {
                try {
                    let cachedBank = JSON.parse(localStorage.getItem(REMOTE_BANK_CACHE_KEY) || 'null');
                    if (cachedBank && typeof cachedBank === 'object') DEFAULT_SETS = cachedBank;
                } catch(e) {}
            }

            appData = { sets: {} };
            for(let id in DEFAULT_SETS) {
                if(!deletedBaseSetIds.has(id)) {
                    appData.sets[id] = cloneSetObj(DEFAULT_SETS[id]);
                }
            }

            if(parsedSaved && parsedSaved.sets) {
                for(let id in parsedSaved.sets) {
                    let s = parsedSaved.sets[id];
                    if(!s || !s.rawText) continue;
                    // Chỉ nạp lại từ localStorage nếu là đề tự tạo/sửa hoặc bản lưu gọn _slim
                    if(parsedSaved._slim || !DEFAULT_SETS[id]) {
                        appData.sets[id] = cloneSetObj(s);
                        deletedBaseSetIds.delete(id);
                    }
                }
            }
            
            // Clean up retired sets
            ['set_su', 'set_gdqp', 'set_gddp', 'set_test_11a1'].forEach(function(oldId) {
                delete appData.sets[oldId];
            });

            // Chuẩn hóa tiêu đề phần: nếu có 2 dấu gạch chéo \\ thì chuyển về đúng chuẩn 1 dấu \
            for(let id in appData.sets) {
                if(appData.sets[id] && appData.sets[id].rawText) {
                    appData.sets[id].rawText = normalizeSectionSlashes(appData.sets[id].rawText);
                }
            }
            
            saveAppData();

            let pauseCb = document.getElementById('pause-bg-during-quiz');
            if(pauseCb) pauseCb.checked = (localStorage.getItem('azota_pause_bg_quiz') !== '0');
            if(typeof syncSplitViewState === 'function') syncSplitViewState();

            let savedTheme = localStorage.getItem('azota_theme_color');
            if(savedTheme) changeThemeColor(savedTheme, true);
            if(localStorage.getItem('azota_dark_mode') === '1') {
                document.body.classList.add('theme-dark');
            }
            let savedBg = localStorage.getItem('azota_bg_style') || 'default';
            let customBgColor = localStorage.getItem('azota_bg_custom_color');
            changeBackgroundStyle(savedBg, customBgColor);
            let savedFont = localStorage.getItem('azota_font_choice') || 'default';
            if (typeof changeFontFamily === 'function') changeFontFamily(savedFont, false);
            if (typeof initInteractiveBackground === 'function') initInteractiveBackground();

            localStorage.removeItem(DRAFT_KEY);
            setupImageInputs();
            setupScrollableToolbar();
            setupVisualEditorSync();
            renderSetsManager();
            try {
                if (sessionStorage.getItem('azota_quiz_was_active') === '1' && typeof getSavedSession === 'function' && getSavedSession()) {
                    resumeQuiz();
                    showToast('Đã tự động khôi phục bài thi đang làm dở.');
                }
            } catch(e) {}

            // Đăng ký Service Worker hỗ trợ bộ nhớ đệm ngoại tuyến (chỉ chạy trên HTTP/HTTPS)
            if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
                navigator.serviceWorker.register('./sw.js').catch(() => {});
            }

            // Tự động kiểm tra và đồng bộ kho đề mới nhất từ de_thi.json trên GitHub
            syncRemoteBank();

            // Kiểm tra thông báo cập nhật ứng dụng
            checkAppUpdateNotification();

            window.addEventListener('scroll', updateScrollNavButtons, { passive: true });
            window.addEventListener('resize', updateScrollNavButtons, { passive: true });
            initQuizLayoutSystem();
            updateScrollNavButtons();
        }

        function updateScrollNavButtons() {
            let btt = document.getElementById('bttBtn');
            let btb = document.getElementById('btbBtn');
            let st = window.scrollY || (document.documentElement ? document.documentElement.scrollTop : 0) || (document.body ? document.body.scrollTop : 0);
            let sh = Math.max(document.documentElement ? document.documentElement.scrollHeight : 0, document.body ? document.body.scrollHeight : 0);
            let ch = window.innerHeight || (document.documentElement ? document.documentElement.clientHeight : 0);
            if(btt) {
                btt.classList.toggle('show', st > 140);
            }
            if(btb) {
                let canScrollDown = (sh - (st + ch)) > 80;
                btb.classList.toggle('show', canScrollDown);
            }
        }

        function scrollToTopSmooth() {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            if (document.documentElement) document.documentElement.scrollTo({ top: 0, behavior: 'smooth' });
            if (document.body) document.body.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function scrollToBottomSmooth() {
            let maxY = Math.max(document.documentElement ? document.documentElement.scrollHeight : 0, document.body ? document.body.scrollHeight : 0);
            window.scrollTo({ top: maxY, behavior: 'smooth' });
            if (document.documentElement) document.documentElement.scrollTo({ top: maxY, behavior: 'smooth' });
            if (document.body) document.body.scrollTo({ top: maxY, behavior: 'smooth' });
        }

        function saveAppData() {
            try {
                let slimPayload = buildSlimAppData();
                localStorage.setItem(STORAGE_KEY, JSON.stringify(slimPayload));
                return true;
            } catch(e) {
                alert('Bộ nhớ trình duyệt đã đầy!');
                return false;
            }
        }

        // TỰ ĐỘNG ĐỒNG BỘ KHO ĐỀ TỪ DE_THI.JSON (Học sinh chỉ cần mở web là có đề mới)
        async function syncRemoteBank() {
            if (Object.keys(appData.sets).length === 0) {
                remoteBankSyncState = 'loading';
                renderSetsManager();
            }
            try {
                let res = await fetch('de_thi.json?v=' + Date.now());
                if(res.ok) {
                    let remoteData = await res.json();
                    let remoteSets = remoteData.sets || remoteData;
                    remoteBankSyncState = 'ready';
                    let wasEmpty = Object.keys(appData.sets).length === 0;
                    let updatedCount = 0;
                    let remoteVersion = remoteData.version != null ? String(remoteData.version) : '';
                    let editedSetIds = [];
                    try {
                        let lastRemoteVersion = localStorage.getItem('azota_last_remote_version') || '';
                        if (remoteVersion && remoteVersion !== lastRemoteVersion) {
                            localStorage.removeItem('azota_edited_base_sets');
                            localStorage.setItem('azota_last_remote_version', remoteVersion);
                        } else {
                            editedSetIds = JSON.parse(localStorage.getItem('azota_edited_base_sets') || '[]');
                        }
                    } catch(e) {}
                    for(let id in remoteSets) {
                        DEFAULT_SETS[id] = cloneSetObj(remoteSets[id]);
                        if(deletedBaseSetIds.has(id)) continue;
                        let remoteSet = cloneSetObj(remoteSets[id]);
                        if(remoteSet && remoteSet.rawText) remoteSet.rawText = normalizeSectionSlashes(remoteSet.rawText);
                        let localSet = appData.sets[id];
                        if(localSet && editedSetIds.includes(id)) continue;
                        // Nếu bộ đề chưa có trên máy học sinh, hoặc đã được cập nhật nội dung mới
                        if(!localSet || !areSetsEqual(localSet, remoteSet)) {
                            appData.sets[id] = remoteSet;
                            updatedCount++;
                        }
                    }
                    try { localStorage.setItem(REMOTE_BANK_CACHE_KEY, JSON.stringify(DEFAULT_SETS)); } catch(e) {}
                    // Tự động gỡ bỏ các bộ đề đã xóa khỏi kho chia sẻ
                    if(remoteData.removed && Array.isArray(remoteData.removed)) {
                        remoteData.removed.forEach(id => {
                            if(DEFAULT_SETS[id]) delete DEFAULT_SETS[id];
                            if(appData.sets[id]) {
                                delete appData.sets[id];
                                deletedBaseSetIds.add(id);
                                updatedCount++;
                            }
                        });
                    }
                    if(updatedCount > 0) {
                        saveAppData();
                        renderSetsManager();
                        try {
                            if (wasEmpty && sessionStorage.getItem('azota_quiz_was_active') === '1' && typeof getSavedSession === 'function' && getSavedSession()) {
                                resumeQuiz();
                            }
                        } catch(e) {}
                        if(!wasEmpty) showToast(updatedCount > 1 ? `Đã cập nhật ${updatedCount} bộ đề mới!` : "Đã cập nhật bộ đề mới!");
                    } else if (wasEmpty) {
                        renderSetsManager();
                    }
                    if(remoteData.scoreResetVersion && typeof applyLocalScoreResetKeepAttempts === 'function') {
                        if(applyLocalScoreResetKeepAttempts(String(remoteData.scoreResetVersion), SERVER_SCORE_RESET_KEY)) {
                            renderSetsManager();
                        }
                    }
                    if(remoteData.appUpdate && typeof remoteData.appUpdate === 'object' && remoteData.appUpdate.id) {
                        CURRENT_APP_UPDATE = Object.assign({}, CURRENT_APP_UPDATE, remoteData.appUpdate);
                        checkAppUpdateNotification();
                    }
                } else {
                    remoteBankSyncState = 'error';
                    if (Object.keys(appData.sets).length === 0) renderSetsManager();
                }
            } catch(e) {
                remoteBankSyncState = 'error';
                if (Object.keys(appData.sets).length === 0) renderSetsManager();
            }
        }

        function showToast(msg, type) {
            let t = document.getElementById('toast-notify');
            if(!t) return;
            let text = String(msg || '');
            let kind = type || (/vui lòng|không có quyền|không tìm thấy|lỗi|chưa hợp lệ|không thể/i.test(text) ? 'error' : 'success');
            let icon = kind === 'error'
                ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`
                : (kind === 'warning'
                    ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`
                    : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`);
            t.innerHTML = `${icon} <span>${escapeHtml(text)}</span>`;
            t.classList.add('show');
            clearTimeout(window.__toastTimer);
            window.__toastTimer = setTimeout(() => t.classList.remove('show'), 3800);
        }

        function exportSyncJSON() {
            let payload = {
                version: Date.now(),
                updatedAt: new Date().toLocaleString('vi-VN'),
                sets: appData.sets
            };
            let dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(payload, null, 2));
            let a = document.createElement('a');
            a.setAttribute("href", dataStr);
            a.setAttribute("download", "de_thi.json");
            a.click();
            showToast("Đã xuất file de_thi.json! Hãy lưu vào thư mục dự án và bấm Push.");
        }

        function escapeHtml(str) {
            return String(str).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
        }
        function getScopedStorageKey(baseKey) {
            try {
                let raw = localStorage.getItem('azota_user_profile');
                let u = raw ? JSON.parse(raw) : null;
                let name = (u && u.username) ? String(u.username).trim().toLowerCase().replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/gi, '_') : '';
                return name ? `${baseKey}__u_${name}` : baseKey;
            } catch(e) { return baseKey; }
        }
        function readScopedStorage(baseKey) {
            let scoped = getScopedStorageKey(baseKey);
            let val = localStorage.getItem(scoped);
            if (val !== null) return val;
            if (scoped !== baseKey) return null;
            return localStorage.getItem(baseKey);
        }
        function fmtNum(x) {
            return (Math.round(x * 100) / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
        }
        function fmtClock(totalSec) {
            totalSec = Math.max(0, Math.floor(totalSec));
            let h = Math.floor(totalSec / 3600), m = Math.floor((totalSec % 3600) / 60), sec = totalSec % 60;
            return (h > 0 ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
        }
        function hasMathFormulaInText(text, forceFormulaContext) {
            if(!text) return false;
            if(forceFormulaContext && /\$[^$\n]{1,120}\$/.test(text)) return true;
            return /\\\(|\\\[|\\begin\{|\\frac|\\sqrt|\\ce\{|\$\$[\s\S]+?\$\$|\$(?=\S)[^$\n]{1,100}[\\^_{}=+\-*/<>][^$\n]*\$/i.test(text);
        }

        let mathJaxScriptState = 'idle'; // 'idle' | 'loading' | 'ready'
        function latexToReadableHtml(tex) {
            let s = String(tex || '').trim();
            if(!s) return '';
            s = s.replace(/\\left|\\right/g, '');
            let guard = 0;
            while(s.includes('\\frac{') && guard++ < 8) {
                let idx = s.indexOf('\\frac{');
                let g1 = typeof readBraceGroup === 'function' ? readBraceGroup(s, idx + 5) : null;
                let g2 = g1 ? readBraceGroup(s, g1.end) : null;
                if(!g2) break;
                let n = g1.content.trim(), d = g2.content.trim();
                let nWrap = /[+\-\s]/.test(n) ? '(' + n + ')' : n;
                let dWrap = /[+\-\s]/.test(d) ? '(' + d + ')' : d;
                s = s.slice(0, idx) + nWrap + '/' + dWrap + s.slice(g2.end);
            }
            s = s.replace(/\\sqrt\[3\]\{([^{}]+)\}/g, '∛($1)')
                 .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
                 .replace(/\\vec\{([^{}]+)\}/g, '$1')
                 .replace(/\\text\{([^{}]+)\}/g, '$1')
                 .replace(/\\max\b/g, 'max').replace(/\\min\b/g, 'min')
                 .replace(/\\pi\b/g, 'π').replace(/\\omega\b/g, 'ω').replace(/\\alpha\b/g, 'α')
                 .replace(/\\varphi\b|\\phi\b/g, 'φ').replace(/\\Delta\b/g, 'Δ').replace(/\\lambda\b/g, 'λ')
                 .replace(/\\theta\b/g, 'θ').replace(/\\rho\b/g, 'ρ').replace(/\\mu\b/g, 'μ')
                 .replace(/\\eta\b/g, 'η').replace(/\\varepsilon\b|\\epsilon\b/g, 'ε')
                 .replace(/\\Phi\b/g, 'Φ').replace(/\\Omega\b/g, 'Ω')
                 .replace(/\\cdot\b/g, '·').replace(/\\times\b/g, '×').replace(/\\div\b/g, '÷')
                 .replace(/\\pm\b/g, '±').replace(/\\le\b/g, '≤').replace(/\\ge\b/g, '≥')
                 .replace(/\\ne\b/g, '≠').replace(/\\approx\b/g, '≈').replace(/\\to\b/g, '→')
                 .replace(/\\infty\b/g, '∞').replace(/\\sum\b/g, 'Σ').replace(/\\square\b/g, '□')
                 .replace(/\\lfloor/g, '⌊').replace(/\\rfloor/g, '⌋')
                 .replace(/\\lceil/g, '⌈').replace(/\\rceil/g, '⌉')
                 .replace(/\\(sin|cos|tan|cot|log|ln)\b/g, '$1');
            s = escapeHtml(s);
            s = s.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')
                 .replace(/\^([a-zA-Z0-9])/g, '<sup>$1</sup>')
                 .replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>')
                 .replace(/_([a-zA-Z0-9])/g, '<sub>$1</sub>');
            return s;
        }
        function applyOfflineMathFallback(scopeEl) {
            let root = scopeEl || document.getElementById('formula-screen') || document.body;
            if(!root) return;
            let banner = document.getElementById('fm-offline-math-banner');
            if(banner && root.closest && root.closest('#formula-screen')) banner.style.display = 'block';
            else if(banner && root.id === 'formula-screen') banner.style.display = 'block';
            let walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
            let nodes = [];
            while(walker.nextNode()) {
                let n = walker.currentNode;
                if(n.parentElement && /^(SCRIPT|STYLE|TEXTAREA|INPUT)$/.test(n.parentElement.tagName)) continue;
                if(n.nodeValue && n.nodeValue.includes('$')) nodes.push(n);
            }
            nodes.forEach(n => {
                let raw = n.nodeValue;
                let out = '', lastIdx = 0;
                const mathRe = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
                let mt;
                while((mt = mathRe.exec(raw)) !== null) {
                    if(mt.index > lastIdx) out += escapeHtml(raw.slice(lastIdx, mt.index));
                    let tex = mt[1] !== undefined ? mt[1] : mt[2];
                    out += `<span class="fm-offline-math">${latexToReadableHtml(tex)}</span>`;
                    lastIdx = mt.index + mt[0].length;
                }
                if(lastIdx > 0) {
                    out += escapeHtml(raw.slice(lastIdx));
                    let span = document.createElement('span');
                    span.innerHTML = out;
                    n.parentNode.replaceChild(span, n);
                }
            });
        }
        let pendingMathScopes = [];
        function typesetMath(scopeEl) {
            try {
                let sample = '';
                let isFmScope = !!(scopeEl && scopeEl.closest && (scopeEl.closest('#formula-screen') || scopeEl.closest('#fm-editor-modal')));
                if(scopeEl && scopeEl.textContent) {
                    sample = scopeEl.textContent;
                } else {
                    ['quiz-container', 'review-container', 'preview-content-container', 'flashcard-screen', 'formula-screen'].forEach(id => {
                        let el = document.getElementById(id);
                        if(el && el.textContent) sample += '\n' + el.textContent;
                    });
                }
                if(!hasMathFormulaInText(sample, isFmScope)) return Promise.resolve();

                if(window.MathJax && typeof MathJax.typesetPromise === 'function') {
                    mathJaxScriptState = 'ready';
                    let banner = document.getElementById('fm-offline-math-banner');
                    if(banner) banner.style.display = 'none';
                    return MathJax.typesetPromise(scopeEl ? [scopeEl] : undefined).catch(() => {});
                }
                if(mathJaxScriptState === 'failed' || (typeof navigator !== 'undefined' && navigator.onLine === false && mathJaxScriptState !== 'ready')) {
                    applyOfflineMathFallback(scopeEl);
                    return Promise.resolve();
                }
                if(scopeEl && !pendingMathScopes.includes(scopeEl)) pendingMathScopes.push(scopeEl);
                if(mathJaxScriptState === 'loading') return Promise.resolve();
                mathJaxScriptState = 'loading';
                let sc = document.createElement('script');
                sc.id = 'MathJax-script';
                sc.async = true;
                sc.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js';
                sc.onload = function() {
                    mathJaxScriptState = 'ready';
                    let banner = document.getElementById('fm-offline-math-banner');
                    if(banner) banner.style.display = 'none';
                    if(window.MathJax && MathJax.startup && MathJax.startup.promise) {
                        MathJax.startup.promise.then(() => {
                            if(typeof MathJax.typesetPromise === 'function') {
                                let scopes = pendingMathScopes.length ? pendingMathScopes.splice(0, pendingMathScopes.length) : undefined;
                                MathJax.typesetPromise(scopes).catch(() => {});
                            }
                        }).catch(() => {});
                    }
                };
                sc.onerror = function() {
                    mathJaxScriptState = 'failed';
                    let scopes = pendingMathScopes.splice(0, pendingMathScopes.length);
                    if(scopes.length) scopes.forEach(s => applyOfflineMathFallback(s));
                    else applyOfflineMathFallback(scopeEl);
                };
                document.head.appendChild(sc);
                return Promise.resolve();
            } catch(e) { return Promise.resolve(); }
        }

        function changeFontSize(delta) {
            currentFontSize = Math.max(0.8, Math.min(2.0, currentFontSize + delta));
            document.getElementById('quiz-container').style.fontSize = currentFontSize + 'rem';
        }

        function toggleBookmark(btn, qIndex) {
            btn.classList.toggle('active');
            updateNavGridProgress();
            saveSession();
        }

        function getImagesForSet(setId) {
            let sid = setId || currentActiveSetId;
            let st = (sid && appData.sets) ? appData.sets[sid] : null;
            return (st && st.images) ? st.images : {};
        }
        function getCurrentImages() {
            return getImagesForSet(currentActiveSetId);
        }
        function richText(str, customImages = null) {
            if(str === null || str === undefined) return '';
            let images = customImages || getCurrentImages();
            let safe = escapeHtml(String(str));
            safe = safe.replace(/&lt;(\/?(?:b|i|u|sup|sub))&gt;/gi, '<$1>');
            return safe.replace(/\[img:\s*([^\]]+?)\s*\]/gi, (m, nameRaw) => {
                let name = String(nameRaw || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
                let isAllowedDirect = /^(https?:\/\/|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i.test(name);
                let src = isAllowedDirect ? name : images[name];
                if(!src || !/^(https?:\/\/|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i.test(String(src))) {
                    return `<span style="color:#ef4444; font-size:12px; font-weight:700;">Thiếu ảnh "${escapeHtml(name)}"</span>`;
                }
                return `<img class="q-img" src="${escapeHtml(String(src))}" alt="${escapeHtml(/^data:/i.test(name) ? 'hình' : name)}">`;
            }).replace(/\n/g, '<br>');
        }
        function setupImageInputs() {
            let ta = document.getElementById('raw-questions-input');
            if(ta) {
                ta.addEventListener('paste', function(e) {
                    let files = [];
                    let items = (e.clipboardData && e.clipboardData.items) ? e.clipboardData.items : [];
                    for(let i = 0; i < items.length; i++) {
                        if(items[i].kind === 'file' && items[i].type.startsWith('image/')) { let f = items[i].getAsFile(); if(f) files.push(f); }
                    }
                    if(files.length) { e.preventDefault(); handleImageFiles(files); }
                });
                ta.addEventListener('dragover', function(e) { if(e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
                ta.addEventListener('drop', function(e) {
                    let files = [...(e.dataTransfer ? e.dataTransfer.files : [])].filter(f => f.type.startsWith('image/'));
                    if(files.length) { e.preventDefault(); handleImageFiles(files); }
                });
            }
            document.addEventListener('click', function(e) {
                let t = e.target;
                if(t && t.classList && t.classList.contains('q-img')) {
                    e.preventDefault(); e.stopPropagation();
                    let ov = document.createElement('div');
                    ov.className = 'img-lightbox';
                    let im = document.createElement('img'); im.src = t.src;
                    ov.appendChild(im);
                    ov.onclick = () => ov.remove();
                    document.body.appendChild(ov);
                }
            }, true);
        }

        function scrollStemToolbar(offset) {
            let tb = document.getElementById('stem-toolbar');
            if(tb) tb.scrollBy({ left: offset, behavior: 'smooth' });
        }

        function setupScrollableToolbar() {
            let toolbar = document.getElementById('stem-toolbar');
            if(!toolbar || toolbar.dataset.scrollInit === '1') return;
            toolbar.dataset.scrollInit = '1';

            // 1. Lăn chuột dọc -> Cuộn ngang thanh công cụ
            toolbar.addEventListener('wheel', (e) => {
                if(e.deltaY !== 0) {
                    e.preventDefault();
                    toolbar.scrollLeft += e.deltaY;
                }
            }, { passive: false });

            // 2. Kéo thả chuột để trượt (Mouse Drag-to-scroll)
            let isDown = false;
            let startX, scrollLeft, moved = false;

            toolbar.addEventListener('mousedown', (e) => {
                isDown = true;
                moved = false;
                toolbar.classList.add('grabbing');
                startX = e.pageX - toolbar.offsetLeft;
                scrollLeft = toolbar.scrollLeft;
            });

            window.addEventListener('mouseup', () => {
                if(isDown) {
                    isDown = false;
                    toolbar.classList.remove('grabbing');
                }
            });

            toolbar.addEventListener('mousemove', (e) => {
                if(!isDown) return;
                e.preventDefault();
                const x = e.pageX - toolbar.offsetLeft;
                const walk = (x - startX) * 1.5;
                if(Math.abs(walk) > 4) moved = true;
                toolbar.scrollLeft = scrollLeft - walk;
            });

            // Ngăn kích hoạt lệnh khi đang kéo trượt thanh
            toolbar.querySelectorAll('.stem-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    if(moved) {
                        e.preventDefault();
                        e.stopImmediatePropagation();
                    }
                }, true);
            });
        }
        function compressImage(file, maxSide = 1000) {
            return new Promise((resolve, reject) => {
                let reader = new FileReader();
                reader.onerror = reject;
                reader.onload = () => {
                    if(file.type === 'image/svg+xml' || file.type === 'image/gif') { resolve(reader.result); return; }
                    let img = new Image();
                    img.onerror = reject;
                    img.onload = () => {
                        let scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                        let w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
                        let canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
                        let ctx = canvas.getContext('2d');
                        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
                        ctx.drawImage(img, 0, 0, w, h);
                        let out = canvas.toDataURL('image/jpeg', 0.82);
                        if(file.type === 'image/png') {
                            let png = canvas.toDataURL('image/png');
                            if(png.length < 250000 || png.length < out.length) out = png;
                        }
                        resolve(out);
                    };
                    img.src = reader.result;
                };
                reader.readAsDataURL(file);
            });
        }
        function nextImageName(images) {
            let n = 1;
            while(images['hinh' + n]) n++;
            return 'hinh' + n;
        }
        async function handleImageFiles(files) {
            let st = appData.sets[currentActiveSetId];
            if(!st) return;
            if(!st.images) st.images = {};
            let added = [];
            for(const file of files) {
                if(!file.type || !file.type.startsWith('image/')) continue;
                try {
                    let dataUrl = await compressImage(file);
                    let name = nextImageName(st.images);
                    st.images[name] = dataUrl;
                    added.push(name);
                } catch(err) { alert('Không đọc được ảnh: ' + (file.name || '')); }
            }
            if(added.length === 0) return;
            if(!saveAppData()) { added.forEach(n => delete st.images[n]); renderImagePanel(); return; }
            markBaseSetEdited(currentActiveSetId);
            insertStemLine(added.map(n => `[img:${n}]`).join('\n'));
            renderImagePanel();
        }
        function insertStemLine(code) {
            let ta = document.getElementById('raw-questions-input');
            let start = ta.selectionStart, end = ta.selectionEnd, text = ta.value;
            let before = text.substring(0, start), after = text.substring(end);
            let pre = (before === '' || before.endsWith('\n')) ? '' : '\n';
            let post = (after === '' || after.startsWith('\n')) ? '' : '\n';
            ta.value = before + pre + code + post + after;
            ta.selectionStart = ta.selectionEnd = (before + pre + code).length + post.length;
            ta.focus();
            updateLivePreview();
        }
        function deleteSetImage(name) {
            let st = appData.sets[currentActiveSetId];
            if(!st || !st.images || !st.images[name]) return;
            let used = document.getElementById('raw-questions-input').value.includes(`[img:${name}]`);
            if(!confirm(used ? `Ảnh "${name}" đang dùng trong đề. Vẫn muốn xóa?` : `Xóa ảnh "${name}"?`)) return;
            delete st.images[name];
            markBaseSetEdited(currentActiveSetId);
            saveAppData();
            renderImagePanel();
            updateLivePreview();
        }
        function renderImagePanel() {
            let st = appData.sets[currentActiveSetId];
            let info = document.getElementById('image-panel-info');
            let list = document.getElementById('image-panel-list');
            if(!st || !info || !list) return;
            let imgs = st.images || {};
            let names = Object.keys(imgs);
            let bytes = names.reduce((a, n) => a + Math.round(imgs[n].length * 0.75), 0);
            let slimLen = 0;
            try { slimLen = JSON.stringify(buildSlimAppData()).length; } catch(e) {}
            let usedPct = Math.round(slimLen / 5000000 * 100);
            info.innerHTML = (names.length ? `${names.length} ảnh • ${Math.round(bytes / 1024)} KB • ` : '') +
                `<span style="${usedPct >= 70 ? 'color:#ef4444; font-weight:700;' : ''}">Bộ nhớ lưu cục bộ: ~${usedPct}%</span>`;
            list.innerHTML = names.length ? names.map(n => `
                <div class="img-chip">
                    <img class="img-chip-thumb" src="${imgs[n]}" alt="${escapeHtml(n)}">
                    <code>[img:${escapeHtml(n)}]</code>
                    <button class="stem-btn" onclick="insertStemLine('[img:${n}]')">Chèn</button>
                    <button class="stem-btn" onclick="deleteSetImage('${n}')">Xóa</button>
                </div>`).join('')
                : `<div style="font-size:12.5px; opacity:0.75;">Chưa có ảnh nào. Bạn có thể dán ảnh (Ctrl+V) hoặc kéo thả trực tiếp.</div>`;
        }

        function getScoring(st) {
            let sc = (st && st.scoring) || {};
            const num = (v, d) => (typeof v === 'number' && isFinite(v) && v >= 0) ? v : d;
            return { mcq: num(sc.mcq, DEFAULT_SCORING.mcq), tf: num(sc.tf, DEFAULT_SCORING.tf), sa: num(sc.sa, DEFAULT_SCORING.sa) };
        }
        function loadScoringInputs(st) {
            let sc = getScoring(st);
            document.getElementById('score-mcq').value = sc.mcq;
            document.getElementById('score-tf').value = sc.tf;
            document.getElementById('score-sa').value = sc.sa;
        }
        function saveScoringInputs() {
            let st = appData.sets[currentActiveSetId];
            if(!st) return;
            const read = (id, d) => { let v = parseFloat(String(document.getElementById(id).value).replace(',', '.')); return (isFinite(v) && v >= 0) ? v : d; };
            st.scoring = { mcq: read('score-mcq', DEFAULT_SCORING.mcq), tf: read('score-tf', DEFAULT_SCORING.tf), sa: read('score-sa', DEFAULT_SCORING.sa) };
        }

        function shadeColor(color, percent) {
            let num = parseInt(color.replace('#',''), 16),
                amt = Math.round(2.55 * percent),
                R = (num >> 16) + amt,
                G = (num >> 8 & 0x00FF) + amt,
                B = (num & 0x0000FF) + amt;
            return '#' + (0x1000000 + (R<255?R<1?0:R:255)*0x10000 + (G<255?G<1?0:G:255)*0x100 + (B<255?B<1?0:B:255)).toString(16).slice(1);
        }

function hexToRgba(hex, alpha) {
            let c = hex.replace('#', '');
            if(c.length === 3) c = c.split('').map(x => x + x).join('');
            let num = parseInt(c, 16);
            if(isNaN(num)) return `rgba(37, 99, 235, ${alpha})`;
            return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
        }

        function hexToRgb(hex) {
            let c = hex.replace('#', '');
            if(c.length === 3) c = c.split('').map(x => x + x).join('');
            let num = parseInt(c, 16);
            if(isNaN(num)) return '37, 99, 235';
            return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
        }

        function changeThemeColor(hex, silent = false) {
            if(!hex) return;
            hex = hex.trim();
            if(!hex.startsWith('#')) hex = '#' + hex;

            // Full base color được chọn: màu rực rỡ nguyên bản, KHÔNG bị pha tối sang đen
            document.documentElement.style.setProperty('--accent-color', hex);
            document.documentElement.style.setProperty('--accent-hover', hex);
            document.documentElement.style.setProperty('--accent-gradient', hex);
            document.documentElement.style.setProperty('--accent-light', hexToRgba(hex, 0.12));
            document.documentElement.style.setProperty('--accent-rgb', hexToRgb(hex));
            localStorage.setItem('azota_theme_color', hex);

            // Cập nhật trạng thái viền active cho chấm màu tương ứng
            document.querySelectorAll('.color-dot').forEach(dot => {
                let dotColor = dot.getAttribute('data-color');
                dot.classList.toggle('active', dotColor && dotColor.toLowerCase() === hex.toLowerCase());
            });

            // Đồng bộ màu vào ô input chọn màu tự do
            let customInput = document.getElementById('custom-color-picker');
            if(customInput) customInput.value = hex;
        }

        const BG_PRESETS = {
            default: 'radial-gradient(at 0% 0%, rgba(37, 99, 235, 0.08) 0px, transparent 50%), radial-gradient(at 100% 100%, rgba(16, 185, 129, 0.07) 0px, transparent 50%), #f8fafc',
            dotgrid: '#f8fafc',
            sunset: 'radial-gradient(circle at 15% 20%, rgba(251, 113, 133, 0.35) 0%, transparent 45%), radial-gradient(circle at 85% 80%, rgba(168, 85, 247, 0.35) 0%, transparent 45%), linear-gradient(135deg, #fff1f2 0%, #f5f3ff 100%)',
            ocean: 'radial-gradient(circle at 10% 10%, rgba(14, 165, 233, 0.35) 0%, transparent 45%), radial-gradient(circle at 90% 90%, rgba(20, 184, 166, 0.35) 0%, transparent 45%), linear-gradient(135deg, #f0fdfa 0%, #e0f2fe 100%)',
            aurora: 'radial-gradient(circle at 15% 15%, rgba(16, 185, 129, 0.35) 0%, transparent 45%), radial-gradient(circle at 85% 85%, rgba(99, 102, 241, 0.35) 0%, transparent 45%), linear-gradient(135deg, #ecfdf5 0%, #eef2ff 100%)',
            pastel: 'radial-gradient(circle at 20% 25%, rgba(251, 146, 60, 0.3) 0%, transparent 40%), radial-gradient(circle at 80% 75%, rgba(236, 72, 153, 0.3) 0%, transparent 40%), linear-gradient(135deg, #fffbeb 0%, #fdf2f8 100%)',
            galaxy: 'radial-gradient(circle at 20% 20%, rgba(99, 102, 241, 0.28) 0%, transparent 50%), radial-gradient(circle at 80% 80%, rgba(217, 70, 239, 0.25) 0%, transparent 50%), linear-gradient(135deg, #0e1026 0%, #17153a 100%)',
            mesh: 'radial-gradient(at 0% 0%, rgba(14, 165, 233, 0.12) 0px, transparent 50%), radial-gradient(at 100% 100%, rgba(99, 102, 241, 0.10) 0px, transparent 50%), #f8fafc',
            sakura: 'radial-gradient(circle at 15% 15%, rgba(251, 113, 133, 0.32) 0%, transparent 45%), radial-gradient(circle at 85% 85%, rgba(253, 164, 175, 0.35) 0%, transparent 45%), linear-gradient(135deg, #fff5f7 0%, #fdf2f8 100%)'
        };

        const BG_PRESETS_DARK = {
            default: 'radial-gradient(at 0% 0%, rgba(59, 130, 246, 0.12) 0px, transparent 55%), radial-gradient(at 100% 100%, rgba(16, 185, 129, 0.08) 0px, transparent 55%), #0b0f19',
            dotgrid: '#0b0f19',
            sunset: 'radial-gradient(circle at 15% 20%, rgba(225, 29, 72, 0.25) 0%, transparent 45%), radial-gradient(circle at 85% 80%, rgba(147, 51, 234, 0.28) 0%, transparent 45%), #0d0914',
            ocean: 'radial-gradient(circle at 10% 10%, rgba(2, 132, 199, 0.25) 0%, transparent 45%), radial-gradient(circle at 90% 90%, rgba(13, 148, 136, 0.25) 0%, transparent 45%), #05131f',
            aurora: 'radial-gradient(circle at 15% 15%, rgba(16, 185, 129, 0.25) 0%, transparent 45%), radial-gradient(circle at 85% 85%, rgba(79, 70, 229, 0.25) 0%, transparent 45%), #091319',
            pastel: 'radial-gradient(circle at 20% 25%, rgba(234, 88, 12, 0.22) 0%, transparent 40%), radial-gradient(circle at 80% 75%, rgba(219, 39, 119, 0.22) 0%, transparent 40%), #160d13',
            galaxy: 'radial-gradient(circle at 25% 25%, rgba(99, 102, 241, 0.35) 0%, transparent 55%), radial-gradient(circle at 75% 75%, rgba(217, 70, 239, 0.30) 0%, transparent 55%), #05060f',
            mesh: 'radial-gradient(at 0% 0%, rgba(14, 165, 233, 0.15) 0px, transparent 50%), radial-gradient(at 100% 100%, rgba(99, 102, 241, 0.12) 0px, transparent 50%), #090d16',
            sakura: 'radial-gradient(circle at 20% 20%, rgba(244, 63, 94, 0.25) 0%, transparent 45%), radial-gradient(circle at 80% 80%, rgba(168, 85, 247, 0.22) 0%, transparent 45%), #140910'
        };

        function changeBackgroundStyle(styleKey, customColor = null) {
            let isDark = document.body.classList.contains('theme-dark');
            let bgVal = '';

            if(styleKey === 'custom' && customColor) {
                bgVal = isDark 
                    ? `radial-gradient(circle at 50% 50%, rgba(255,255,255,0.05) 0%, transparent 70%), ${customColor}`
                    : `radial-gradient(circle at 50% 50%, rgba(255,255,255,0.4) 0%, transparent 70%), ${customColor}`;
                localStorage.setItem('azota_bg_custom_color', customColor);
            } else {
                let presets = isDark ? BG_PRESETS_DARK : BG_PRESETS;
                bgVal = presets[styleKey] || presets['default'];
            }

            document.documentElement.style.setProperty('--user-bg', bgVal);
            let bgLayer = document.getElementById('app-bg-layer');
            if(bgLayer) bgLayer.style.background = bgVal;
            else document.body.style.background = bgVal;
            localStorage.setItem('azota_bg_style', styleKey);
            if (window.bgFX) window.bgFX.setMode(styleKey);

            document.querySelectorAll('.bg-preset-btn').forEach(btn => {
                btn.classList.toggle('active', btn.getAttribute('data-bg') === styleKey);
            });
            let customInput = document.getElementById('custom-bg-picker');
            if(customInput && customColor) customInput.value = customColor;
        }

        function cycleBackgroundStyle() {
            let keys = ['default', 'dotgrid', 'sunset', 'ocean', 'aurora', 'pastel', 'galaxy', 'mesh', 'sakura'];
            let current = localStorage.getItem('azota_bg_style') || 'default';
            let nextIdx = (keys.indexOf(current) + 1) % keys.length;
            changeBackgroundStyle(keys[nextIdx]);
        }

        /* ================= CẤU HÌNH & CHUYỂN ĐỔI PHÔNG CHỮ HỆ THỐNG ================= */
        const FONT_MAP = {
            'default': {
                name: 'Nunito',
                css: '"Nunito", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
            },
            'times': {
                name: 'Times New Roman',
                css: '"Times New Roman", Times, "Be Vietnam Pro", Georgia, serif'
            },
            'bvp': {
                name: 'Be Vietnam Pro',
                css: '"Be Vietnam Pro", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
            },
            'inter': {
                name: 'Inter',
                css: '"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
            },
            'roboto': {
                name: 'Roboto',
                css: '"Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif'
            },
            'arial': {
                name: 'Arial',
                css: 'Arial, Helvetica, "Segoe UI", sans-serif'
            }
        };

        function changeFontFamily(fontKey, showToastMsg = true) {
            if (!FONT_MAP[fontKey]) fontKey = 'default';
            if (typeof window.__ensureGoogleFont === 'function') window.__ensureGoogleFont(fontKey);
            const fontInfo = FONT_MAP[fontKey];
            document.documentElement.style.setProperty('--font-main', fontInfo.css);
            if (document.body) document.body.style.fontFamily = fontInfo.css;
            localStorage.setItem('azota_font_choice', fontKey);

            document.querySelectorAll('.font-dropdown-item').forEach(el => {
                el.classList.toggle('active', el.getAttribute('data-font') === fontKey);
            });
            document.querySelectorAll('.font-preset-btn').forEach(btn => {
                btn.classList.toggle('active', btn.getAttribute('data-font') === fontKey);
            });

            const menu = document.getElementById('font-dropdown-menu');
            if (menu) menu.classList.remove('show');

            if (showToastMsg && typeof showToast === 'function') {
                showToast(`Đã chuyển sang phông: ${fontInfo.name}`);
            }
        }

        function toggleFontDropdown(e) {
            if (e) e.stopPropagation();
            const menu = document.getElementById('font-dropdown-menu');
            if (menu) menu.classList.toggle('show');
        }

        document.addEventListener('click', function(e) {
            const wrap = document.querySelector('.font-picker-wrap');
            const menu = document.getElementById('font-dropdown-menu');
            if (menu && menu.classList.contains('show')) {
                if (!wrap || !wrap.contains(e.target)) {
                    menu.classList.remove('show');
                }
            }
        });

        function toggleTheme() {
            document.body.classList.toggle('theme-dark');
            localStorage.setItem('azota_dark_mode', document.body.classList.contains('theme-dark') ? '1' : '0');
            let savedBg = localStorage.getItem('azota_bg_style') || 'default';
            let customColor = localStorage.getItem('azota_bg_custom_color');
            changeBackgroundStyle(savedBg, customColor);
        }

        /* ================= INTERACTIVE DYNAMIC BACKGROUND FX (ULTRA SMOOTH & ROBUST) ================= */
