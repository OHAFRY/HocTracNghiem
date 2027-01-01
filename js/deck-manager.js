        function toggleFocusMode(forceState) {
            let next = (typeof forceState === 'boolean') ? forceState : !document.body.classList.contains('focus-mode');
            document.body.classList.toggle('focus-mode', next);
            document.body.classList.toggle('quiz-focus-submittable', !!(next && quizActive));
            clearFocusAdvanceTimer();
            if(next) {
                if(typeof closeMobileQuizPanels === 'function') closeMobileQuizPanels(false);
                if(typeof toggleMobilePassageSheet === 'function') toggleMobilePassageSheet(false);
            } else if(quizActive) {
                document.body.classList.add('quiz-screen-mobile');
                if(typeof syncMobilePassageFab === 'function') syncMobilePassageFab();
            }
            let qBtn = document.getElementById('quiz-focus-mode-btn');
            if(qBtn) qBtn.classList.toggle('active', next);
            if(typeof window.bgFX === 'object' && window.bgFX && typeof window.bgFX.setExamPause === 'function') {
                window.bgFX.setExamPause(next || quizActive);
            }
            setTimeout(updateScrollNavButtons, 50);
            if(next) showToast('Đã bật chế độ Tập trung. Bấm nút ✕ góc phải trên hoặc phím Esc để thoát.');
        }

        function togglePreviewMode() {
            isPreviewActive = !isPreviewActive;
            let setupContainer = document.getElementById('setup-screen');
            let btn = document.getElementById('preview-toggle-btn');

            if(isPreviewActive) {
                setupContainer.classList.add('split-mode');
                btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> Xem trước: Bật`;
                btn.className = 'btn btn-pass';
                updateLivePreview();
            } else {
                setupContainer.classList.remove('split-mode');
                btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> Xem trước: Tắt`;
                btn.className = 'btn btn-outline';
            }
        }

        function getQuestionsFromVisualEditor(statsOut) {
            let container = document.getElementById('visual-questions-container');
            if(!container) return [];
            let nodes = container.querySelectorAll('.visual-q-card, .visual-section-card');
            let questions = [];
            let curTitle = null, curPassage = null, secId = 0, missingSA = 0;

            nodes.forEach(card => {
                if(card.classList.contains('visual-section-card')) {
                    let secInput = card.querySelector('.v-sec-title');
                    let passInput = card.querySelector('.v-sec-passage');
                    let t = secInput ? secInput.value.trim() : '';
                    let p = passInput ? passInput.value.trim() : '';
                    if(t || p) { secId++; curTitle = t || null; curPassage = p || null; }
                    return;
                }

                let isTF = card.getAttribute('data-tf') === '1';
                let isSA = card.getAttribute('data-sa') === '1';
                let titleArea = card.querySelector('.v-q-title');
                let title = titleArea ? titleArea.value.trim() : '';
                let expInput = card.querySelector('.v-q-explain');
                let explanation = expInput ? expInput.value.trim() : '';
                let transInput = card.querySelector('.v-q-trans');
                let translation = transInput ? transInput.value.trim() : '';

                if(isSA) {
                    let saInput = card.querySelector('.v-sa-answer');
                    let answers = saInput ? saInput.value.split('|').map(x => x.trim()).filter(Boolean) : [];
                    if(title && answers.length === 0) missingSA++;
                    if(title || answers.length) {
                        questions.push({ title: title, options: [], isTrueFalse: false, isShortAnswer: true, answers: answers, explanation: explanation, translation: translation, section: secId, sectionTitle: curTitle, sectionPassage: curPassage });
                    }
                    return;
                }

                let rows = card.querySelectorAll('.visual-ans-row');
                let options = [];
                rows.forEach((row, rIdx) => {
                    let ansInput = row.querySelector('.v-ans-text');
                    let ansText = ansInput ? ansInput.value.trim() : '';
                    let ansTrans = ansInput ? (ansInput.getAttribute('data-trans') || '').trim() : '';
                    if(isTF) {
                        if(!ansText) return;
                        let check = row.querySelector('.v-tf-check');
                        let isChecked = check ? check.checked : false;
                        let letter = String.fromCharCode(97 + options.length);
                        options.push({ text: `${letter}) ${ansText}`, correct: isChecked, trans: ansTrans });
                    } else {
                        let radio = row.querySelector('input[type="radio"]');
                        let isChecked = radio ? radio.checked : false;
                        let letter = String.fromCharCode(65 + rIdx);
                        options.push({ text: `${letter}. ${ansText}`, correct: isChecked, trans: ansTrans });
                    }
                });

                if(title || options.some(o => o.text.trim())) {
                    questions.push({ title: title, options: options, isTrueFalse: isTF, isShortAnswer: false, explanation: explanation, translation: translation, section: secId, sectionTitle: curTitle, sectionPassage: curPassage });
                }
            });
            if(statsOut && typeof statsOut === 'object') statsOut.missingSA = missingSA;
            return questions;
        }

        function updateLivePreview() {
            if(!isPreviewActive) return;
            let questions = [];
            let paneVisual = document.getElementById('editor-visual-pane');
            let isVisualActive = paneVisual && paneVisual.style.display !== 'none';

            if(isVisualActive) {
                questions = getQuestionsFromVisualEditor();
                // Đồng bộ ngầm vào textarea để dữ liệu luôn sẵn sàng
                let rawEl = document.getElementById('raw-questions-input');
                if(rawEl && questions.length > 0) {
                    rawEl.value = questionsToRawText(questions);
                }
            } else {
                let rawText = document.getElementById('raw-questions-input').value;
                questions = parseRawData(rawText);
            }

            let container = document.getElementById('preview-content-container');
            if(!container) return;
            if(questions.length === 0) {
                container.innerHTML = `<div style="text-align:center; padding: 30px; opacity: 0.6; font-size: 13.5px;">Chưa có câu hỏi hợp lệ để xem trước. Hãy nhập đề bên trên!</div>`;
                return;
            }
            let html = "";
            questions.forEach((q, qIndex) => {
                if(hasNewSectionOrPassage(questions, qIndex)) html += sectionHeadingHtml(q);
                let badge = q.isTrueFalse ? '(Đúng/Sai)' : (q.isShortAnswer ? '(Trả lời ngắn)' : '');
                html += `<div class="question-box">
                    <div class="question-title">Câu ${getQuestionDisplayNum(questions, qIndex)}. ${richText(q.title)} ${badge ? `<span style="color:var(--accent-color); font-size:12px;">${badge}</span>` : ''}</div>`;
                if(q.isShortAnswer) {
                    html += `<div class="sa-key">Đáp án chấp nhận: ${(q.answers || []).map(a => `<code>${escapeHtml(a)}</code>`).join(' hoặc ')}</div>`;
                } else if(q.isTrueFalse) {
                    html += `<div class="tf-container"><div class="tf-header-row"><div class="tf-header-text"></div><div class="tf-header-col">Ý chọn</div></div>`;
                    q.options.forEach((opt, oIdx) => {
                        let cleanText = opt.text.replace(/^[a-ea-e][\.\)]\s*/i, '');
                        let letter = String.fromCharCode(97 + oIdx);
                        html += `<div class="tf-item-row">
                            <div class="tf-item-text"><b>${letter}.</b> ${richText(cleanText)}</div>
                            <div class="tf-box-choice" style="width:auto; padding-right:10px; font-weight:bold; color:${opt.correct ? '#10b981' : '#ef4444'};">${opt.correct ? 'Đúng' : 'Sai'}</div>
                        </div>`;
                    });
                    html += `</div>`;
                } else {
                    q.options.forEach((opt, oIdx) => {
                        let cleanText = opt.text.replace(/^[A-Da-d][\.\)]\s*/, '');
                        let letter = String.fromCharCode(65 + oIdx);
                        html += `<div class="option-item" style="${opt.correct ? 'border-color: #10b981; background: rgba(16,185,129,0.08); font-weight:600;' : ''}">
                            <span style="width:18px;">${opt.correct ? '✓' : '○'}</span>
                            <div style="margin-left:8px;"><b>${letter}.</b> ${richText(cleanText)}</div>
                        </div>`;
                    });
                }
                html += `</div>`;
            });
            container.innerHTML = html;
            let sInp = document.getElementById('preview-q-search');
            if(sInp && sInp.value.trim()) filterPreviewQuestions(sInp.value);
            else {
                let cntEl = document.getElementById('preview-q-search-count');
                if(cntEl) cntEl.innerText = `${questions.length} câu`;
            }
            typesetMath();
        }

        function filterPreviewQuestions(query) {
            let container = document.getElementById('preview-content-container');
            let cntEl = document.getElementById('preview-q-search-count');
            if(!container) return;
            let qNorm = normalizeViText(query || '');
            let boxes = container.querySelectorAll('.question-box');
            let shown = 0;
            boxes.forEach(b => {
                let txt = normalizeViText(b.innerText || b.textContent || '');
                let ok = !qNorm || txt.includes(qNorm);
                b.style.display = ok ? '' : 'none';
                if(ok) shown++;
            });
            if(cntEl) cntEl.innerText = qNorm ? `${shown}/${boxes.length} câu` : `${boxes.length} câu`;
        }

        function insertStemCode(code) {
            let textarea = document.getElementById('raw-questions-input');
            let start = textarea.selectionStart;
            let end = textarea.selectionEnd;
            let text = textarea.value;
            textarea.value = text.substring(0, start) + code + text.substring(end);
            textarea.selectionStart = textarea.selectionEnd = start + code.length;
            textarea.focus();
            updateLivePreview();
        }

        const BEST_SCORES_KEY = 'azota_best_scores_v1';
        let currentDeckCategory = 'all';

        function normalizeViText(str) {
            return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().trim();
        }

        function getBestScoresMap() {
            try {
                let raw = localStorage.getItem(BEST_SCORES_KEY);
                let obj = raw ? JSON.parse(raw) : {};
                return (obj && typeof obj === 'object') ? obj : {};
            } catch(e) { return {}; }
        }

        function applyLocalScoreResetKeepAttempts(resetTag, storageKey) {
            if (!resetTag || !storageKey) return false;
            try {
                if (localStorage.getItem(storageKey) === resetTag) return false;
                let raw = localStorage.getItem(BEST_SCORES_KEY);
                if (raw) {
                    let map = JSON.parse(raw);
                    if (map && typeof map === 'object') {
                        Object.keys(map).forEach(function(setId) {
                            let rec = map[setId];
                            if (rec && typeof rec === 'object') {
                                map[setId] = {
                                    best: null,
                                    last: null,
                                    attempts: Number(rec.attempts) || 0,
                                    updatedAt: rec.updatedAt || Date.now(),
                                    resetAt: Date.now()
                                };
                            }
                        });
                        localStorage.setItem(BEST_SCORES_KEY, JSON.stringify(map));
                    }
                }
                localStorage.setItem(storageKey, resetTag);
                return true;
            } catch(e) { return false; }
        }

        function recordSetBestScore(setId, score10) {
            if(!setId || !isFinite(score10)) return;
            try {
                let map = getBestScoresMap();
                let prev = map[setId] || { best: null, attempts: 0 };
                let rounded = Math.round(score10 * 100) / 100;
                let hasPrevBest = (prev.best !== null && prev.best !== undefined && isFinite(prev.best) && (Number(prev.attempts) || 0) > 0);
                map[setId] = {
                    best: hasPrevBest ? Math.max(prev.best, rounded) : rounded,
                    last: rounded,
                    attempts: (Number(prev.attempts) || 0) + 1,
                    updatedAt: Date.now()
                };
                localStorage.setItem(BEST_SCORES_KEY, JSON.stringify(map));
            } catch(e) {}
        }

        let quizInstantMode = false;
        let instantCheckedMap = {};
        let lastWeakConfig = null;

        function fnvHashStr(str) {
            let h = 2166136261;
            let s = String(str || '');
            for(let i = 0; i < s.length; i++) {
                h ^= s.charCodeAt(i);
                h = Math.imul(h, 16777619);
            }
            return (h >>> 0).toString(36);
        }

        function getQuestionFingerprint(q, fallbackSetId) {
            if(q && q.qFingerprint) return q.qFingerprint;
            if(!q) return '';
            let srcSet = q.srcSetId || fallbackSetId || currentActiveSetId || 'custom';
            let normT = normalizeViText(String(q.title || '').replace(/\[img:[^\]]*\]/gi, ' ').replace(/\s+/g, ' ').trim()).slice(0, 120);
            let ansSig = '';
            if(q.isShortAnswer) {
                ansSig = (q.answers || []).map(a => normalizeViText(a)).sort().join('|');
            } else if(Array.isArray(q.options)) {
                ansSig = q.options.map(o => normalizeViText(String((o && o.text) || '').replace(/^[*]?[A-Ea-e][\.\)]\s*/i, ''))).sort().join('|').slice(0, 120);
            }
            return `${srcSet}::${fnvHashStr(normT + '||' + ansSig)}`;
        }

        function getQuestionTipsMap() {
            try {
                let raw = localStorage.getItem(QUESTION_TIPS_KEY);
                let obj = raw ? JSON.parse(raw) : {};
                return (obj && typeof obj === 'object') ? obj : {};
            } catch(e) { return {}; }
        }

        function saveQuestionTipsMap(map) {
            try { localStorage.setItem(QUESTION_TIPS_KEY, JSON.stringify(map || {})); } catch(e) {}
        }

        function getQuestionTip(q, fallbackSetId) {
            let fp = getQuestionFingerprint(q, fallbackSetId);
            if(!fp) return '';
            let map = getQuestionTipsMap();
            let rec = map[fp];
            return (rec && rec.tip) ? String(rec.tip) : '';
        }

        function setQuestionTip(q, tipText, fallbackSetId) {
            let fp = getQuestionFingerprint(q, fallbackSetId);
            if(!fp) return '';
            let map = getQuestionTipsMap();
            let clean = String(tipText || '').trim();
            if(!clean) {
                delete map[fp];
            } else {
                map[fp] = { tip: clean.slice(0, 600), updatedAt: Date.now() };
            }
            saveQuestionTipsMap(map);
            return clean;
        }

        function refreshQuizTipDisplay(qIndex) {
            let q = activeQuizQuestions[qIndex];
            if(!q) return;
            let tip = getQuestionTip(q);
            let btn = document.getElementById(`q_tip_btn_${qIndex}`);
            let banner = document.getElementById(`q_tip_banner_${qIndex}`);
            let inp = document.getElementById(`q_tip_input_${qIndex}`);
            if(btn) btn.classList.toggle('has-tip', !!tip);
            if(inp && document.activeElement !== inp) inp.value = tip;
            if(banner) {
                if(!tip) {
                    banner.style.display = 'none';
                    banner.innerHTML = '';
                } else {
                    let isDirectMode = (quizInstantMode || lastQuizOrigin === 'weak' || quizMode === 'retry');
                    if(isDirectMode) {
                        banner.innerHTML = `<div><b>Ghi nhớ cố định:</b> ${escapeHtml(tip)}</div><button type="button" class="pop-pen-mini-btn" onclick="toggleQuestionTipDrawer(${qIndex}, true)">Sửa</button>`;
                        banner.style.display = 'flex';
                    } else {
                        banner.innerHTML = `<div style="display:flex; align-items:center; justify-content:space-between; width:100%; gap:8px; flex-wrap:wrap;"><span><b>Ghi nhớ cố định:</b> đã lưu cho câu này</span><button type="button" class="pop-pen-mini-btn" onclick="revealQuizSavedTip(${qIndex})">Hiển thị ghi nhớ</button></div>`;
                        banner.style.display = 'flex';
                    }
                }
            }
        }

        function revealQuizSavedTip(qIndex) {
            let q = activeQuizQuestions[qIndex];
            if(!q) return;
            let tip = getQuestionTip(q);
            let banner = document.getElementById(`q_tip_banner_${qIndex}`);
            if(banner && tip) {
                banner.innerHTML = `<div><b>Ghi nhớ cố định:</b> ${escapeHtml(tip)}</div><button type="button" class="pop-pen-mini-btn" onclick="toggleQuestionTipDrawer(${qIndex}, true)">Sửa</button>`;
            }
        }

        function toggleQuestionTipDrawer(qIndex, forceState) {
            let dr = document.getElementById(`q_tip_drawer_${qIndex}`);
            if(!dr) return;
            let show = (typeof forceState === 'boolean') ? forceState : (dr.style.display === 'none');
            dr.style.display = show ? 'block' : 'none';
            if(show) {
                let q = activeQuizQuestions[qIndex];
                let inp = document.getElementById(`q_tip_input_${qIndex}`);
                if(inp && q) {
                    inp.value = getQuestionTip(q);
                    inp.focus();
                }
            }
        }

        function saveQuestionTipFromQuiz(qIndex) {
            let q = activeQuizQuestions[qIndex];
            let inp = document.getElementById(`q_tip_input_${qIndex}`);
            if(!q || !inp) return;
            let saved = setQuestionTip(q, inp.value);
            refreshQuizTipDisplay(qIndex);
            toggleQuestionTipDrawer(qIndex, false);
            showToast(saved ? 'Đã lưu ghi nhớ cố định cho câu hỏi này.' : 'Đã xóa ghi nhớ cố định của câu hỏi.');
        }

        function clearQuestionTipFromQuiz(qIndex) {
            let q = activeQuizQuestions[qIndex];
            let inp = document.getElementById(`q_tip_input_${qIndex}`);
            if(inp) inp.value = '';
            if(q) setQuestionTip(q, '');
            refreshQuizTipDisplay(qIndex);
            toggleQuestionTipDrawer(qIndex, false);
        }

        function saveQuestionTipFromReview(qIndex) {
            let q = activeQuizQuestions[qIndex];
            let inp = document.getElementById(`rev_tip_input_${qIndex}`);
            if(!q || !inp) return;
            let saved = setQuestionTip(q, inp.value);
            let statusEl = document.getElementById(`rev_tip_status_${qIndex}`);
            if(statusEl) statusEl.innerText = saved ? 'Đã lưu cố định' : 'Đã xóa ghi nhớ';
            showToast(saved ? 'Đã lưu ghi nhớ cố định cho các lần ôn sau.' : 'Đã xóa ghi nhớ của câu hỏi.');
        }

        function getSetHistoryMap() {
            try {
                let raw = localStorage.getItem(SET_HISTORY_KEY);
                let obj = raw ? JSON.parse(raw) : {};
                return (obj && typeof obj === 'object') ? obj : {};
            } catch(e) { return {}; }
        }

        function recordSetHistoryAttempt(setId, record) {
            if(!setId || !record) return { prev: null, history: [] };
            try {
                let map = getSetHistoryMap();
                let arr = Array.isArray(map[setId]) ? map[setId].slice() : [];
                let prev = arr.length > 0 ? arr[arr.length - 1] : null;
                arr.push(record);
                if(arr.length > 15) arr = arr.slice(arr.length - 15);
                map[setId] = arr;
                localStorage.setItem(SET_HISTORY_KEY, JSON.stringify(map));
                return { prev: prev, history: arr };
            } catch(e) { return { prev: null, history: [] }; }
        }

        function buildWeakSectionQuestions(secKeys) {
            if(!currentActiveSetId || !appData.sets[currentActiveSetId]) return [];
            let s = appData.sets[currentActiveSetId];
            let rawQs = parseRawData(normalizeSectionSlashes(s.rawText || ''));
            let targetSet = new Set((secKeys || []).map(String));
            let filtered = rawQs.map((q, i) => ({ ...q, origQIndex: i, srcSetId: currentActiveSetId, srcSetName: s.name }))
                .filter(q => targetSet.has(String(q.section !== undefined ? q.section : 0)));
            return filtered.map(q => buildActiveQuestion(q, true));
        }

        function startWeakSectionPractice() {
            if(!lastWeakConfig) return;
            let built = [];
            if(lastWeakConfig.origin === 'single' && lastWeakConfig.setId && appData.sets[lastWeakConfig.setId]) {
                currentActiveSetId = lastWeakConfig.setId;
                built = buildWeakSectionQuestions(lastWeakConfig.secKeys);
            } else if(Array.isArray(lastWeakConfig.questionsSnapshot)) {
                currentActiveSetId = lastWeakConfig.setId || null;
                built = lastWeakConfig.questionsSnapshot.map(q => buildActiveQuestion(q, true));
            }
            if(!built.length) return showToast('Không tìm thấy câu hỏi thuộc phần cần luyện tập.');

            lastQuizOrigin = 'weak';
            quizMode = 'weak';
            quizInstantMode = !!lastWeakConfig.instantMode;
            instantCheckedMap = {};
            activeQuizQuestions = built;
            quizActive = true;
            quizStartedAt = Date.now();

            let hdr = document.getElementById('quiz-header-title');
            if(hdr) hdr.innerText = `Luyện phần kiến thức yếu: ${lastWeakConfig.label || 'Tổng hợp'}`;

            resetQuizAnnotations(true);
            applyQuizBgPause(true);
            renderQuizUI();
            startTimer(0);
            saveSession();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function renderResultDiagnosis(opts) {
            let box = document.getElementById('result-diagnosis-box');
            if(!box) return;
            let { isSingleFull, setId, score10, prevRecord, historyArr, secStats, srcStats } = opts;

            let secRows = [];
            if(lastQuizOrigin === 'mixed' && srcStats && Object.keys(srcStats).length > 0) {
                secRows = Object.keys(srcStats).map(k => {
                    let item = srcStats[k];
                    let pct = item.total > 0 ? Math.round((item.ok / item.total) * 100) : 0;
                    return {
                        key: String(k),
                        label: shortenSetBadgeName(item.name || k),
                        detail: `${item.ok}/${item.total} câu (${pct}%)`,
                        pct: pct,
                        isMixedSet: true
                    };
                });
            } else if(secStats) {
                secRows = Object.keys(secStats).filter(k => secStats[k] && secStats[k].title && secStats[k].max > 0).map(k => {
                    let x = secStats[k];
                    let pct = Math.round((x.earned / x.max) * 100);
                    let cleanTitle = formatSectionDisplayTitle(String(x.title).replace(/\[img:[^\]]*\]/gi, '').trim());
                    return {
                        key: String(k),
                        label: cleanTitle,
                        detail: `${fmtNum(x.earned)}/${fmtNum(x.max)}đ (${pct}%)`,
                        pct: pct,
                        isMixedSet: false
                    };
                });
            }

            let deltaHtml = '';
            let trailHtml = '';
            if(isSingleFull) {
                if(prevRecord && typeof prevRecord.score10 === 'number') {
                    let diff = Math.round((score10 - prevRecord.score10) * 100) / 100;
                    if(diff > 0) {
                        deltaHtml = `<span class="diag-delta-badge is-up">Tăng +${fmtNum(diff)} điểm so với lần trước (${fmtNum(prevRecord.score10)} → ${fmtNum(score10)})</span>`;
                    } else if(diff < 0) {
                        deltaHtml = `<span class="diag-delta-badge is-down">Giảm -${fmtNum(Math.abs(diff))} điểm so với lần trước (${fmtNum(prevRecord.score10)} → ${fmtNum(score10)})</span>`;
                    } else {
                        deltaHtml = `<span class="diag-delta-badge is-flat">Giữ nguyên mức điểm ${fmtNum(score10)} so với lần làm trước</span>`;
                    }
                } else {
                    deltaHtml = `<span class="diag-delta-badge is-flat">Lần làm bài đầu tiên được ghi nhận cho bộ đề này</span>`;
                }
                if(Array.isArray(historyArr) && historyArr.length > 1) {
                    let recentScores = historyArr.slice(-6).map(h => fmtNum(h.score10)).join(' → ');
                    trailHtml = `<div style="font-size:12px; color:var(--text-muted); margin-top:4px;">Lịch sử điểm gần nhất: <b>${recentScores}</b></div>`;
                }
            }

            let barsHtml = '';
            if(secRows.length >= 2) {
                barsHtml = '<div class="diag-sec-grid">' + secRows.map(r => {
                    let barColor = r.pct >= 80 ? '#10b981' : (r.pct >= 50 ? '#f59e0b' : '#ef4444');
                    return `<div class="diag-sec-row">
                        <div class="diag-sec-meta">
                            <span>${escapeHtml(r.label)}</span>
                            <span style="color:${barColor};">${escapeHtml(r.detail)}</span>
                        </div>
                        <div class="diag-progress-track"><div class="diag-progress-fill" style="width:${Math.max(4, Math.min(100, r.pct))}%; background:${barColor};"></div></div>
                    </div>`;
                }).join('') + '</div>';
            }

            let weakCalloutHtml = '';
            let improvable = secRows.filter(r => r.pct < 100).sort((a, b) => a.pct - b.pct);
            if(secRows.length >= 2 && improvable.length > 0) {
                let minPct = improvable[0].pct;
                let weakItems = improvable.filter(r => r.pct <= Math.min(75, minPct + 10)).slice(0, 2);
                if(weakItems.length === 0) weakItems = [improvable[0]];
                let weakKeys = weakItems.map(w => w.key);
                let weakLabel = weakItems.map(w => w.label).join(' & ');

                if(lastQuizOrigin === 'mixed') {
                    let snapQs = activeQuizQuestions.filter(q => weakKeys.indexOf(String(q.srcSetId)) !== -1);
                    lastWeakConfig = { origin: 'mixed', setId: null, secKeys: weakKeys, label: weakLabel, instantMode: true, questionsSnapshot: snapQs };
                } else {
                    let snapQs = activeQuizQuestions.filter(q => weakKeys.indexOf(String(q.section !== undefined ? q.section : 0)) !== -1);
                    lastWeakConfig = { origin: isSingleFull ? 'single' : 'custom', setId: setId, secKeys: weakKeys, label: weakLabel, instantMode: true, questionsSnapshot: snapQs };
                }

                weakCalloutHtml = `<div class="diag-weak-callout">
                    <div>
                        <div style="font-weight:800; color:var(--text-color);">Phần cần cải thiện nhất: ${escapeHtml(weakLabel)} (${minPct}%)</div>
                        <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">Hệ thống đề xuất ôn tập riêng phần này ở chế độ chấm đáp án tức thì.</div>
                    </div>
                    <button type="button" class="btn btn-warning" style="padding:8px 14px; min-height:36px; font-size:12.5px;" onclick="startWeakSectionPractice()">Luyện riêng phần yếu nhất</button>
                </div>`;
            } else {
                lastWeakConfig = null;
            }

            if(!deltaHtml && !barsHtml && !weakCalloutHtml) {
                box.style.display = 'none';
                box.innerHTML = '';
                return;
            }

            box.innerHTML = `
                <div class="diag-summary-header">
                    <div>
                        <h3 style="margin:0; font-size:1.05rem; font-weight:800; color:var(--text-color);">Phân tích kết quả & Tiến độ</h3>
                        ${trailHtml}
                    </div>
                    ${deltaHtml}
                </div>
                ${barsHtml}
                ${weakCalloutHtml}`;
            box.style.display = 'block';
        }

        function getSetSubjectCategory(s) {
            if(s && s.type === 'formula') return 'science';
            let n = normalizeViText(s && s.name ? s.name : '');
            if(/\b(anh|english)\b/.test(n)) return 'english';
            if(/\b(toan|ly|vat ly|vat li|hoa|sinh|tin|khtn|steam|stem)\b/.test(n)) return 'science';
            return 'social';
        }

        const PINNED_SETS_KEY = 'azota_pinned_sets_v1';
        let currentDeckTerm = 'all';

        function getPinnedSetIds() {
            try {
                let arr = JSON.parse(localStorage.getItem(PINNED_SETS_KEY) || '[]');
                return new Set(Array.isArray(arr) ? arr : []);
            } catch(e) { return new Set(); }
        }
        function togglePinSet(id) {
            if(typeof appData !== 'undefined' && appData && appData.sets && appData.sets[id] && appData.sets[id].type === 'formula') {
                showToast('Mục công thức luôn được ghim ở đầu trang.');
                return;
            }
            let pinned = getPinnedSetIds();
            if(pinned.has(id)) {
                pinned.delete(id);
                showToast('Đã bỏ ghim bộ đề.');
            } else {
                pinned.add(id);
                showToast('Đã ghim bộ đề lên đầu trang.');
            }
            try { localStorage.setItem(PINNED_SETS_KEY, JSON.stringify(Array.from(pinned))); } catch(e) {}
            renderSetsManager();
        }
        function getSetTermCategory(s) {
            let n = normalizeViText(s && s.name ? s.name : '');
            if(/\bck\s*1\b/.test(n)) return 'ck1';
            if(/\bgk\s*1\b/.test(n)) return 'gk1';
            return 'other';
        }
        function setDeckTermFilter(term, btn) {
            currentDeckTerm = term || 'all';
            document.querySelectorAll('#deck-term-bar .deck-filter-chip').forEach(el => {
                el.classList.toggle('active', el.getAttribute('data-term') === currentDeckTerm);
            });
            filterDeckList();
        }

        function setDeckCategoryFilter(cat, btn) {
            currentDeckCategory = cat || 'all';
            document.querySelectorAll('#deck-filter-bar .deck-filter-chip').forEach(el => {
                el.classList.toggle('active', el.getAttribute('data-cat') === currentDeckCategory);
            });
            filterDeckList();
        }
        function toggleMobileDeckFilters(forceState) {
            let wrap = document.getElementById('deck-filters-collapsible');
            let btn = document.getElementById('mobile-filter-toggle-btn');
            if(!wrap) return;
            let next = (typeof forceState === 'boolean') ? forceState : !wrap.classList.contains('is-open');
            wrap.classList.toggle('is-open', next);
            if(btn) btn.classList.toggle('active', next);
        }
        function toggleDeckOverflowMenu(id, ev) {
            if(ev) ev.stopPropagation();
            let target = document.getElementById('deck_menu_' + id);
            let willOpen = target && !target.classList.contains('is-open');
            document.querySelectorAll('.deck-overflow-menu.is-open').forEach(m => m.classList.remove('is-open'));
            document.querySelectorAll('.deck-card.has-menu-open').forEach(c => c.classList.remove('has-menu-open'));
            if(target && willOpen) {
                target.classList.add('is-open');
                let card = target.closest('.deck-card');
                if(card) card.classList.add('has-menu-open');
            }
        }
        if(!window.__deckMenuCloseBound) {
            window.__deckMenuCloseBound = true;
            document.addEventListener('click', function() {
                document.querySelectorAll('.deck-overflow-menu.is-open').forEach(m => m.classList.remove('is-open'));
                document.querySelectorAll('.deck-card.has-menu-open').forEach(c => c.classList.remove('has-menu-open'));
            });
        }

        function getSetSortTimestamp(setId, setObj, fallbackIdx = 0) {
            if(setObj && typeof setObj.createdAt === 'number' && !isNaN(setObj.createdAt)) {
                return setObj.createdAt;
            }
            let m = String(setId || '').match(/(\d{10,})/);
            if(m) return Number(m[1]);
            let mAny = String(setId || '').match(/(\d+)/);
            if(mAny) return Number(mAny[1]);
            return fallbackIdx;
        }

        function canCurrentUserViewSet(setObj) {
            if(!setObj || !Array.isArray(setObj.allowedUsers) || setObj.allowedUsers.length === 0) return true;
            try { if(sessionStorage.getItem('admin_site_unlock') === 'true') return true; } catch(e) {}
            let u = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
            let uname = u && u.username ? String(u.username).trim().toLowerCase() : '';
            if(!uname) return false;
            if(uname === 'admin') return true;
            return setObj.allowedUsers.some(a => String(a || '').trim().toLowerCase() === uname);
        }

        function getSortedSetKeys(setsMap) {
            if(!setsMap || typeof setsMap !== 'object') return [];
            let pinned = getPinnedSetIds();
            return Object.keys(setsMap)
                .filter(id => canCurrentUserViewSet(setsMap[id]))
                .map((id, idx) => {
                    let s = setsMap[id];
                    let isFormula = !!(s && s.type === 'formula');
                    return { id, idx, isFormula: isFormula ? 1 : 0, pinned: (isFormula || pinned.has(id)) ? 1 : 0, ts: getSetSortTimestamp(id, s, idx) };
                })
                .sort((a, b) => (b.isFormula !== a.isFormula) ? (b.isFormula - a.isFormula) : ((b.pinned !== a.pinned) ? (b.pinned - a.pinned) : ((b.ts !== a.ts) ? (b.ts - a.ts) : (b.idx - a.idx))))
                .map(item => item.id);
        }

        function renderSetsManager() {
            let container = document.getElementById('sets-list-container');
            if(!container) return;
            renderResumeBanner();
            let keys = getSortedSetKeys(appData.sets);

            // Cập nhật thống kê nhanh trên hero banner
            let totalQ = 0;
            keys.forEach(id => {
                let s = appData.sets[id];
                if(!s || !s.rawText) return;
                let isFormulaSet = s.type === 'formula';
                let c = isFormulaSet
                    ? (s.rawText.match(/^==\s+/gm) || []).length
                    : (s.rawText.match(/(?:\}\{|><|\[\])?Câu\s+\d+[\.:]/gi) || []).length;
                totalQ += c;
            });
            let statSetsEl = document.getElementById('stat-total-sets');
            let statQEl = document.getElementById('stat-total-questions');
            if(statSetsEl) statSetsEl.innerText = keys.length;
            if(statQEl) statQEl.innerText = totalQ;
            
            if(keys.length === 0) {
                container.innerHTML = remoteBankSyncState === 'loading'
                    ? `<p style="opacity:0.75; text-align:center; padding: 24px 0;">Đang tải kho đề ôn tập...</p>`
                    : (remoteBankSyncState === 'error'
                        ? `<div style="text-align:center; padding:22px 0;"><p style="color:#ef4444; font-weight:700; margin-bottom:10px;">Không thể tải kho đề. Vui lòng kiểm tra kết nối mạng.</p><button type="button" class="btn" onclick="syncRemoteBank()">Tải lại kho đề</button></div>`
                        : `<p style="opacity:0.6; text-align:center; padding: 24px 0;">Chưa có bộ đề nào! Bấm <b>Thêm đề mới</b> để tạo đề ôn tập.</p>`);
                return;
            }

            let bestMap = getBestScoresMap();
            Array.from(selectedMixedSetIds).forEach(sid => {
                if(!appData.sets[sid]) selectedMixedSetIds.delete(sid);
            });
            let listHtml = '';

            let pinnedSetIds = getPinnedSetIds();
            keys.forEach(id => {
                let s = appData.sets[id];
                if(!s) return;
                let isFormulaSet = s.type === 'formula';
                let count = isFormulaSet
                    ? (s.rawText.match(/^==\s+/gm) || []).length
                    : (s.rawText.match(/(?:\}\{|><|\[\])?Câu\s+\d+[\.:]/gi) || []).length;
                let nameLower = (s.name || '').toLowerCase();
                let category = getSetSubjectCategory(s);
                let termCat = getSetTermCategory(s);
                let isPinned = isFormulaSet || pinnedSetIds.has(id);
                let searchMeta = normalizeViText(s.name || '');
                let isSelected = selectedMixedSetIds.has(id);
                
                // Tự động phân loại icon & màu sắc theo môn học
                let iconSvg = '';
                let iconBg = 'rgba(37, 99, 235, 0.12)';
                let iconColor = '#2563eb';
                if(isFormulaSet) {
                    iconSvg = `<span style="font-size:21px; font-weight:900; line-height:1;">∑</span>`;
                    iconBg = 'rgba(14, 165, 233, 0.14)';
                    iconColor = '#0ea5e9';
                } else if(nameLower.includes('sử') || nameLower.includes('lich su')) {
                    iconSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
                    iconBg = 'rgba(234, 88, 12, 0.12)';
                    iconColor = '#ea580c';
                } else if(nameLower.includes('gdqp') || nameLower.includes('quốc phòng') || nameLower.includes('quoc phong')) {
                    iconSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`;
                    iconBg = 'rgba(16, 185, 129, 0.12)';
                    iconColor = '#10b981';
                } else if(nameLower.includes('hđtn') || nameLower.includes('hdtn') || nameLower.includes('trải nghiệm') || nameLower.includes('trai nghiem')) {
                    iconSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
                    iconBg = 'rgba(147, 51, 234, 0.12)';
                    iconColor = '#9333ea';
                } else if(nameLower.includes('anh') || nameLower.includes('english')) {
                    iconSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`;
                    iconBg = 'rgba(14, 165, 233, 0.12)';
                    iconColor = '#0ea5e9';
                } else if(nameLower.includes('tin') || nameLower.includes('it') || nameLower.includes('computer')) {
                    iconSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`;
                    iconBg = 'rgba(6, 182, 212, 0.12)';
                    iconColor = '#06b6d4';
                } else if(nameLower.includes('sinh') || nameLower.includes('bio')) {
                    iconSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`;
                    iconBg = 'rgba(16, 185, 129, 0.12)';
                    iconColor = '#10b981';
                } else if(nameLower.includes('hóa') || nameLower.includes('hoa') || nameLower.includes('chem')) {
                    iconSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M10 2v7.31L4.69 19.34A2 2 0 0 0 6.42 22h11.16a2 2 0 0 0 1.73-2.66L14 9.31V2h-4z"/><line x1="8.5" y1="2" x2="15.5" y2="2"/><line x1="7" y1="16" x2="17" y2="16"/></svg>`;
                    iconBg = 'rgba(217, 119, 6, 0.12)';
                    iconColor = '#d97706';
                } else {
                    iconSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>`;
                    iconBg = 'rgba(37, 99, 235, 0.12)';
                    iconColor = '#2563eb';
                }

                let chapCount = isFormulaSet ? Math.max(1, (s.rawText.match(/^\\\s+/gm) || []).length) : 0;
                let timeText = isFormulaSet ? `${chapCount} chương · 4 chế độ học` : (s.timeLimit > 0 ? `${Math.round(s.timeLimit / 60)} phút` : 'Tự do');
                let scoreRec = bestMap[id];
                let scoreBadgeHtml = '';
                if (scoreRec && (Number(scoreRec.attempts) || 0) > 0) {
                    if (scoreRec.best !== null && scoreRec.best !== undefined && isFinite(scoreRec.best)) {
                        scoreBadgeHtml = `<span class="deck-pill deck-pill-best">Cao nhất: ${fmtNum(scoreRec.best)}đ (${scoreRec.attempts} lần)</span>`;
                    } else {
                        scoreBadgeHtml = `<span class="deck-pill deck-pill-best">Đã làm: ${scoreRec.attempts} lần</span>`;
                    }
                }

                listHtml += `
                    <div class="deck-card${isSelected ? ' is-multi-selected' : ''}${isPinned ? ' is-pinned' : ''}" data-set-id="${escapeHtml(id)}" data-is-formula="${isFormulaSet ? '1' : '0'}" data-qcount="${count}" data-name="${escapeHtml(nameLower)}" data-search="${escapeHtml(searchMeta)}" data-category="${category}" data-term="${termCat}" data-pinned="${isPinned ? '1' : '0'}">
                        <div class="deck-card-main">
                            ${isFormulaSet ? '' : `<label class="deck-select-check" onclick="event.stopPropagation()" title="Tích chọn để trộn kiểm tra nhiều bộ đề cùng lúc">
                                <input type="checkbox" data-set-id="${escapeHtml(id)}" ${isSelected ? 'checked' : ''} onchange="toggleDeckMultiSelect('${escapeHtml(id)}', this.checked)">
                                <span class="deck-check-box">✓</span>
                            </label>`}
                            <div class="deck-subject-icon" style="background:${iconBg}; color:${iconColor};">
                                ${iconSvg}
                            </div>
                            <div class="deck-info">
                                <div class="deck-title">${escapeHtml(s.name)}</div>
                                <div class="deck-badges-row">
                                    <span class="deck-pill">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path></svg>
                                        ${count} ${isFormulaSet ? 'công thức' : 'câu hỏi'}
                                    </span>
                                    ${isFormulaSet ? '<span class="deck-pill" style="color:#0ea5e9; border-color:rgba(14,165,233,0.45); background:rgba(14,165,233,0.12); font-weight:700;">Công thức</span>' : ''}
                                    <span class="deck-pill">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                                        ${timeText}
                                    </span>
                                    ${scoreBadgeHtml}
                                    ${isPinned ? '<span class="deck-pill" style="color:#d97706; border-color:rgba(245,158,11,0.45); background:rgba(245,158,11,0.12); font-weight:700;">Đã ghim</span>' : ''}
                                    ${(Array.isArray(s.allowedUsers) && s.allowedUsers.length > 0) ? '<span class="deck-pill" style="color:#7c3aed; border-color:rgba(124,58,237,0.45); background:rgba(124,58,237,0.12); font-weight:700;">🔒 Riêng tư</span>' : ''}
                                </div>
                            </div>
                        </div>
                        <div class="deck-actions-group">
                            <button class="btn btn-pass deck-act-btn" onclick="startFlashcardMode('${id}')" title="${isFormulaSet ? 'Mở thẳng tab Thẻ ghi nhớ công thức' : 'Ôn tập bằng thẻ ghi nhớ'}">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                                ${isFormulaSet ? 'Thẻ ghi nhớ nhanh' : 'Flashcard'}
                            </button>
                            <button class="btn deck-act-btn" onclick="openSet('${id}')" title="${isFormulaSet ? 'Mở sổ tay công thức & 4 chế độ luyện tập' : 'Làm bài thi trắc nghiệm'}">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                                ${isFormulaSet ? 'Mở Sổ tay & Luyện tập' : 'Vào Học / Thi'}
                            </button>
                            <div class="deck-more-actions">
                                <button class="icon-btn-sm deck-pin-btn${isPinned ? ' is-pinned' : ''}" onclick="togglePinSet('${id}')" title="${isFormulaSet ? 'Mục công thức luôn được ghim ở đầu' : (isPinned ? 'Bỏ ghim bộ đề' : 'Ghim bộ đề lên đầu')}" style="${isPinned ? 'color:#d97706; border-color:rgba(245,158,11,0.5); background:rgba(245,158,11,0.12);' : ''}">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="${isPinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>
                                </button>
                                <div class="deck-overflow-wrap">
                                    <button type="button" class="icon-btn-sm deck-overflow-btn" onclick="toggleDeckOverflowMenu('${id}', event)" title="Thêm thao tác">⋯</button>
                                    <div class="deck-overflow-menu" id="deck_menu_${escapeHtml(id)}" onclick="event.stopPropagation()">
                                        ${isFormulaSet ? '' : `<button type="button" class="deck-overflow-item" onclick="toggleDeckOverflowMenu('${id}'); exportSetToDoc('${id}')">
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                            <span>Xuất file Word (.doc)</span>
                                        </button>`}
                                        <button type="button" class="deck-overflow-item" onclick="toggleDeckOverflowMenu('${id}'); exportSingleSetById('${id}')">
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
                                            <span>Tải file JSON</span>
                                        </button>
                                        <button type="button" class="deck-overflow-item is-danger" onclick="toggleDeckOverflowMenu('${id}'); deleteSet('${id}')">
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                            <span>Xóa bộ đề</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            });
            listHtml += `<div id="deck-empty-filter" class="deck-empty-filter" style="display:none;">Không tìm thấy bộ đề phù hợp.</div>`;
            container.innerHTML = listHtml;
            filterDeckList();
            updateMultiSelectBar();
        }

        function countQuestionsInSetObj(s) {
            if(!s || !s.rawText) return 0;
            return parseRawData(normalizeSectionSlashes(s.rawText || '')).length;
        }

        function toggleDeckMultiSelect(setId, checked) {
            if(!setId || !appData.sets[setId] || appData.sets[setId].type === 'formula') return;
            if(checked === undefined) checked = !selectedMixedSetIds.has(setId);
            if(checked) selectedMixedSetIds.add(setId);
            else selectedMixedSetIds.delete(setId);
            let card = document.querySelector(`#sets-list-container .deck-card[data-set-id="${CSS.escape(setId)}"]`);
            if(card) {
                card.classList.toggle('is-multi-selected', !!checked);
                let cb = card.querySelector('.deck-select-check input[type="checkbox"]');
                if(cb && cb.checked !== !!checked) cb.checked = !!checked;
            }
            updateMultiSelectBar();
        }

        function toggleSelectVisibleDecks() {
            let visibleCards = Array.from(document.querySelectorAll('#sets-list-container .deck-card:not([data-is-formula="1"])')).filter(c => c.style.display !== 'none');
            if(!visibleCards.length) return;
            let visibleIds = visibleCards.map(c => c.getAttribute('data-set-id')).filter(id => id && appData.sets[id] && appData.sets[id].type !== 'formula');
            let allChecked = visibleIds.every(id => selectedMixedSetIds.has(id));
            visibleIds.forEach(id => {
                if(allChecked) selectedMixedSetIds.delete(id);
                else selectedMixedSetIds.add(id);
            });
            visibleCards.forEach(c => {
                let sid = c.getAttribute('data-set-id');
                let on = selectedMixedSetIds.has(sid);
                c.classList.toggle('is-multi-selected', on);
                let cb = c.querySelector('.deck-select-check input[type="checkbox"]');
                if(cb) cb.checked = on;
            });
            updateMultiSelectBar();
        }

        function clearMixedSelection() {
            selectedMixedSetIds.clear();
            document.querySelectorAll('#sets-list-container .deck-card').forEach(c => {
                c.classList.remove('is-multi-selected');
                let cb = c.querySelector('.deck-select-check input[type="checkbox"]');
                if(cb) cb.checked = false;
            });
            updateMultiSelectBar();
        }

        function updateMultiSelectBar() {
            let bar = document.getElementById('multi-select-bar');
            let info = document.getElementById('multi-select-info');
            let clearBtn = document.getElementById('multi-clear-btn');
            let startBtn = document.getElementById('multi-start-btn');
            let startLbl = document.getElementById('multi-start-label');
            let selAllBtn = document.getElementById('multi-select-all-btn');
            if(!bar || !info) return;

            let validIds = Array.from(selectedMixedSetIds).filter(id => appData.sets[id] && appData.sets[id].type !== 'formula');
            let totalQ = 0;
            validIds.forEach(id => { totalQ += countQuestionsInSetObj(appData.sets[id]); });

            let visibleIds = Array.from(document.querySelectorAll('#sets-list-container .deck-card:not([data-is-formula="1"])'))
                .filter(c => c.style.display !== 'none')
                .map(c => c.getAttribute('data-set-id'))
                .filter(id => id && appData.sets[id] && appData.sets[id].type !== 'formula');
            if(selAllBtn) {
                let allVis = visibleIds.length > 0 && visibleIds.every(id => selectedMixedSetIds.has(id));
                selAllBtn.innerText = allVis ? 'Bỏ chọn đang hiện' : 'Chọn tất cả đang hiện';
            }

            if(validIds.length === 0) {
                bar.classList.remove('has-selection');
                info.innerHTML = '💡 Tích chọn <b>2 bộ đề trở lên</b> để trộn đề kiểm tra chung một lượt';
                if(clearBtn) clearBtn.style.display = 'none';
                if(startBtn) startBtn.style.display = 'none';
            } else {
                bar.classList.add('has-selection');
                let namesPreview = validIds.slice(0, 3).map(id => `<b>${escapeHtml(appData.sets[id].name)}</b>`).join(' + ');
                if(validIds.length > 3) namesPreview += ` + ${validIds.length - 3} đề nữa`;
                info.innerHTML = validIds.length === 1
                    ? `Đã chọn 1 đề (${namesPreview}) • <b>Chọn thêm ít nhất 1 đề nữa</b> để trộn`
                    : `Đã chọn <b>${validIds.length} bộ đề</b> (${namesPreview}) • Tổng <b>${totalQ} câu</b>`;
                if(clearBtn) clearBtn.style.display = 'inline-flex';
                if(startBtn) {
                    startBtn.style.display = 'inline-flex';
                    if(startLbl) startLbl.innerText = validIds.length >= 2 ? `Kiểm tra trộn đề (${totalQ} câu)` : 'Chọn thêm 1 đề nữa';
                }
            }
        }

        function refreshMixedModalCounts() {
            let validIds = Array.from(selectedMixedSetIds).filter(id => appData.sets[id]);
            let totalQ = 0, hasPassage = false, tagsHtml = '';
            validIds.forEach(id => {
                let s = appData.sets[id];
                let qs = parseRawData(normalizeSectionSlashes(s.rawText || '')).filter(q => {
                    if(mixedModalTypeFilter === 'mcq') return !q.isTrueFalse && !q.isShortAnswer;
                    if(mixedModalTypeFilter === 'tf') return !!q.isTrueFalse;
                    if(mixedModalTypeFilter === 'sa') return !!q.isShortAnswer;
                    return true;
                });
                totalQ += qs.length;
                if(qs.some(q => q.sectionPassage && q.sectionPassage.trim())) hasPassage = true;
                tagsHtml += `<span class="mixed-set-tag">${escapeHtml(s.name)} (${qs.length} câu)</span>`;
            });
            let tagsBox = document.getElementById('mixed-selected-tags');
            let sumEl = document.getElementById('mixed-total-summary');
            let passageHint = document.getElementById('mixed-passage-count-hint');
            let customInp = document.getElementById('mixed-custom-count');
            let confirmBtn = document.getElementById('mixed-start-confirm-btn');
            if(tagsBox) tagsBox.innerHTML = tagsHtml;
            if(sumEl) sumEl.innerText = `${validIds.length} bộ • ${totalQ} câu`;
            if(passageHint) passageHint.style.display = hasPassage ? 'block' : 'none';
            if(customInp) { customInp.max = totalQ; if(mixedModalSelectedCount > totalQ) { mixedModalSelectedCount = 0; customInp.value = ''; } }
            document.querySelectorAll('#mixed-count-presets .mixed-count-chip').forEach(b => {
                let c = parseInt(b.getAttribute('data-count'), 10) || 0;
                b.disabled = (c > 0 && c > totalQ);
                b.style.opacity = b.disabled ? '0.45' : '';
                b.classList.toggle('active', c === mixedModalSelectedCount);
            });
            if(confirmBtn) { confirmBtn.disabled = totalQ === 0; confirmBtn.style.opacity = totalQ === 0 ? '0.5' : ''; confirmBtn.innerText = totalQ === 0 ? 'Không có câu phù hợp' : 'Bắt đầu làm bài ngay'; }
            return totalQ;
        }
        function openMixedQuizConfigModal() {
            if(!requireAuth()) return;
            let validIds = Array.from(selectedMixedSetIds).filter(id => appData.sets[id]);
            if(validIds.length < 2) { showToast('Hãy tích chọn ít nhất 2 bộ đề để trộn kiểm tra cùng lúc!'); return; }
            let modal = document.getElementById('mixed-quiz-modal');
            if(!modal) return;
            let totalSetMins = 0;
            validIds.forEach(id => { let s = appData.sets[id]; if(s.timeLimit > 0) totalSetMins += Math.round(s.timeLimit / 60); });
            mixedModalTypeFilter = 'all';
            mixedModalSelectedCount = 0;
            document.querySelectorAll('#mixed-type-presets .mixed-count-chip').forEach(el => {
                el.classList.toggle('active', el.getAttribute('data-qtype') === 'all');
            });
            let customInp = document.getElementById('mixed-custom-count');
            if(customInp) customInp.value = '';
            let totalQ = refreshMixedModalCounts();
            if(totalQ === 0) { alert('Các bộ đề đã chọn chưa có câu hỏi hợp lệ!'); return; }
            let minsInp = document.getElementById('mixed-timer-mins');
            let unlimCb = document.getElementById('mixed-unlimited-time');
            if(unlimCb) unlimCb.checked = false;
            if(minsInp) {
                minsInp.disabled = false;
                minsInp.value = totalSetMins > 0 ? Math.min(180, totalSetMins) : Math.max(15, Math.min(90, Math.round(totalQ * 1.0)));
            }
            modal.style.display = 'flex';
        }

        function closeMixedQuizConfigModal() {
            let modal = document.getElementById('mixed-quiz-modal');
            if(modal) modal.style.display = 'none';
        }

        function selectMixedCountPreset(count, btn) {
            mixedModalSelectedCount = count || 0;
            let customInp = document.getElementById('mixed-custom-count');
            if(customInp) customInp.value = count > 0 ? String(count) : '';
            document.querySelectorAll('#mixed-count-presets .mixed-count-chip').forEach(b => {
                b.classList.toggle('active', (parseInt(b.getAttribute('data-count'), 10) || 0) === mixedModalSelectedCount);
            });
        }
        let mixedModalTypeFilter = 'all';
        function selectMixedTypePreset(qType, btn) {
            mixedModalTypeFilter = qType || 'all';
            document.querySelectorAll('#mixed-type-presets .mixed-count-chip').forEach(el => {
                el.classList.toggle('active', el.getAttribute('data-qtype') === mixedModalTypeFilter);
            });
            refreshMixedModalCounts();
        }

        function onMixedCustomCountInput(val) {
            let n = parseInt(val, 10);
            mixedModalSelectedCount = (!isNaN(n) && n > 0) ? n : 0;
            document.querySelectorAll('#mixed-count-presets .mixed-count-chip').forEach(b => {
                let c = parseInt(b.getAttribute('data-count'), 10) || 0;
                b.classList.toggle('active', c === mixedModalSelectedCount);
            });
        }

        function shortenSetBadgeName(name) {
            let s = String(name || '').trim();
            if(s.length <= 18) return s;
            return s.replace(/^Tiếng Anh\s+/i, 'Anh ').slice(0, 18) + (s.length > 18 ? '…' : '');
        }

        function buildMixedQuizQuestions(cfg) {
            let setIds = (cfg && Array.isArray(cfg.setIds)) ? cfg.setIds.filter(id => appData.sets[id] && appData.sets[id].type !== 'formula') : [];
            let targetCount = (cfg && cfg.targetCount > 0) ? cfg.targetCount : 0;
            let qTypeFilter = (cfg && cfg.qTypeFilter) ? cfg.qTypeFilter : 'all';
            let smartMix = (cfg && cfg.smartMix !== undefined) ? !!cfg.smartMix : true;
            let shuffleA = (cfg && cfg.shuffleA !== undefined) ? !!cfg.shuffleA : true;

            let perSetUnits = [];
            let totalAvailable = 0;

            setIds.forEach(sid => {
                let s = appData.sets[sid];
                let rawQs = parseRawData(normalizeSectionSlashes(s.rawText || ''));
                if(qTypeFilter !== 'all') {
                    rawQs = rawQs.filter(q => {
                        if(qTypeFilter === 'mcq') return !q.isTrueFalse && !q.isShortAnswer;
                        if(qTypeFilter === 'tf') return !!q.isTrueFalse;
                        if(qTypeFilter === 'sa') return !!q.isShortAnswer;
                        return true;
                    });
                }
                let sc = getScoring(s);
                let units = [];
                let passageGroupMap = {};

                rawQs.forEach((q, idx) => {
                    let qItem = Object.assign({}, JSON.parse(JSON.stringify(q)), {
                        origQIndex: idx,
                        srcSetId: sid,
                        srcSetName: s.name || 'Bộ đề',
                        srcOrigNum: idx + 1,
                        srcScoring: sc,
                        mixedSequential: true
                    });
                    if(qItem.sectionPassage && qItem.sectionPassage.trim()) {
                        let pKey = `${sid}::${qItem.section}`;
                        if(!passageGroupMap[pKey]) {
                            passageGroupMap[pKey] = {
                                unitType: 'passage',
                                srcSetId: sid,
                                srcSetName: s.name || 'Bộ đề',
                                sectionTitle: qItem.sectionTitle || '',
                                sectionPassage: qItem.sectionPassage,
                                items: []
                            };
                            units.push(passageGroupMap[pKey]);
                        }
                        passageGroupMap[pKey].items.push(qItem);
                    } else {
                        units.push({
                            unitType: 'single',
                            srcSetId: sid,
                            srcSetName: s.name || 'Bộ đề',
                            sectionTitle: qItem.sectionTitle || '',
                            items: [qItem]
                        });
                    }
                });

                totalAvailable += rawQs.length;
                if(units.length) perSetUnits.push(units);
            });

            if(totalAvailable === 0) return [];

            // Xáo trộn cụm bên trong từng bộ đề trước khi chọn mẫu cân bằng
            perSetUnits = perSetUnits.map(units => smartMix ? shuffleArray(units) : units.slice());

            let chosenUnits = [];
            if(targetCount <= 0 || targetCount >= totalAvailable) {
                if(smartMix) {
                    perSetUnits.forEach(uList => chosenUnits.push(...uList));
                    chosenUnits = shuffleArray(chosenUnits);
                } else {
                    perSetUnits.forEach(uList => chosenUnits.push(...uList));
                }
            } else if(smartMix) {
                // Bốc cân bằng luân phiên giữa các bộ đề đã chọn
                let cursors = perSetUnits.map(() => 0);
                let pickedCount = 0;
                let guard = 0;
                while(pickedCount < targetCount && guard < 10000) {
                    guard++;
                    let progressed = false;
                    for(let si = 0; si < perSetUnits.length && pickedCount < targetCount; si++) {
                        let uList = perSetUnits[si];
                        if(cursors[si] >= uList.length) continue;
                        // Nếu sắp đủ targetCount, ưu tiên chọn đơn vị nhỏ còn lại để sát targetCount nhất
                        let candIdx = cursors[si];
                        if(pickedCount > 0 && uList[candIdx].items.length > (targetCount - pickedCount)) {
                            let smallerIdx = -1;
                            for(let k = candIdx; k < uList.length; k++) {
                                if(uList[k].items.length <= (targetCount - pickedCount)) { smallerIdx = k; break; }
                            }
                            if(smallerIdx !== -1) {
                                let tmp = uList[candIdx]; uList[candIdx] = uList[smallerIdx]; uList[smallerIdx] = tmp;
                            }
                        }
                        let unit = uList[cursors[si]++];
                        chosenUnits.push(unit);
                        pickedCount += unit.items.length;
                        progressed = true;
                    }
                    if(!progressed) break;
                }
                chosenUnits = shuffleArray(chosenUnits);
            } else {
                // Nối tiếp theo từng bộ đề (giới hạn tổng không vượt targetCount)
                let totalGot = 0;
                perSetUnits.forEach((uList) => {
                    if(totalGot >= targetCount) return;
                    let setTotal = uList.reduce((acc, u) => acc + u.items.length, 0);
                    let quota = Math.max(1, Math.round(targetCount * (setTotal / totalAvailable)));
                    let got = 0;
                    for(let i = 0; i < uList.length && got < quota && totalGot < targetCount; i++) {
                        chosenUnits.push(uList[i]);
                        got += uList[i].items.length;
                        totalGot += uList[i].items.length;
                    }
                });
            }

            let hasAnyPassage = chosenUnits.some(u => u.unitType === 'passage');
            let flatQuestions = [];

            if(!hasAnyPassage) {
                chosenUnits.forEach(u => {
                    u.items.forEach(q => {
                        q.section = 0;
                        q.sectionTitle = null;
                        q.sectionPassage = null;
                        q.sectionShortLabel = null;
                        flatQuestions.push(buildActiveQuestion(q, shuffleA));
                    });
                });
                return flatQuestions;
            }

            let nextSecId = 1;
            let standaloneSecId = null;

            chosenUnits.forEach(u => {
                if(u.unitType === 'single') {
                    if(standaloneSecId === null) standaloneSecId = nextSecId++;
                    u.items.forEach(q => {
                        q.section = standaloneSecId;
                        q.sectionTitle = 'Câu hỏi trắc nghiệm tổng hợp';
                        q.sectionShortLabel = 'Câu rời';
                        q.sectionPassage = null;
                        flatQuestions.push(buildActiveQuestion(q, shuffleA));
                    });
                } else {
                    standaloneSecId = null;
                    let secId = nextSecId++;
                    let pItems = u.items.slice();
                    let isCloze = (u.sectionTitle && /cloze|điền từ|numbered blanks|chỗ trống/i.test(u.sectionTitle))
                        || (u.sectionPassage && /\(\d+\)\s*_{2,}/.test(u.sectionPassage))
                        || pItems.some(it => /\bblank\s*\(\d+\)|chỗ\s*trống\s*\(\d+\)/i.test(it.title || ''));
                    if(smartMix && !isCloze && pItems.length > 1) {
                        pItems = shuffleArray(pItems);
                    }
                    let shortSet = shortenSetBadgeName(u.srcSetName);
                    let mRange = String(u.sectionTitle || '').match(/^\s*\[\s*(\d+\s*-\s*\d+)\s*\]/);
                    let partTag = mRange ? mRange[1].replace(/\s+/g, '') : `Đọc hiểu`;
                    let shortLbl = `${shortSet} • ${partTag}`;
                    let dispSecTitle = `[${u.srcSetName}] ${formatSectionDisplayTitle(u.sectionTitle || 'Bài đọc hiểu')}`;

                    pItems.forEach(q => {
                        q.section = secId;
                        q.sectionTitle = dispSecTitle;
                        q.sectionShortLabel = shortLbl;
                        q.sectionPassage = u.sectionPassage;
                        flatQuestions.push(buildActiveQuestion(q, shuffleA));
                    });
                }
            });

            return flatQuestions;
        }

        function startMixedQuizFromModal() {
            let validIds = Array.from(selectedMixedSetIds).filter(id => appData.sets[id]);
            if(validIds.length < 2) return alert('Vui lòng tích chọn ít nhất 2 bộ đề!');
            let customVal = parseInt((document.getElementById('mixed-custom-count') || {}).value, 10);
            let targetCount = (!isNaN(customVal) && customVal > 0) ? customVal : (mixedModalSelectedCount || 0);
            let unlim = !!(document.getElementById('mixed-unlimited-time') || {}).checked;
            let mins = parseInt((document.getElementById('mixed-timer-mins') || {}).value, 10) || 45;
            let smartMix = !!(document.getElementById('mixed-smart-shuffle') || {}).checked;
            let shuffleA = !!(document.getElementById('mixed-shuffle-ans') || {}).checked;
            let instantMode = !!(document.getElementById('mixed-instant-check') || {}).checked;

            let cfg = {
                setIds: validIds,
                targetCount: targetCount,
                qTypeFilter: mixedModalTypeFilter || 'all',
                timeLimit: unlim ? 0 : (Math.max(1, mins) * 60),
                smartMix: smartMix,
                shuffleA: shuffleA,
                instantMode: instantMode
            };
            closeMixedQuizConfigModal();
            startMixedQuiz(cfg);
        }

        function startMixedQuiz(cfg) {
            if(!requireAuth()) return;
            let built = buildMixedQuizQuestions(cfg);
            if(!built.length) return alert('Không có câu hỏi hợp lệ trong các bộ đề đã chọn!');

            let validNames = (cfg.setIds || []).filter(id => appData.sets[id]).map(id => appData.sets[id].name);
            let mixedTitle = validNames.length <= 2
                ? `Trộn đề: ${validNames.join(' + ')}`
                : `Trộn ${validNames.length} bộ đề (${validNames.slice(0, 2).join(', ')}...)`;

            currentActiveSetId = null;
            lastQuizOrigin = 'mixed';
            lastMixedConfig = JSON.parse(JSON.stringify(cfg));
            quizInstantMode = !!(cfg && cfg.instantMode);
            instantCheckedMap = {};
            activeQuizQuestions = built;

            quizMode = 'mixed';
            quizActive = true;
            quizStartedAt = Date.now();

            let hdr = document.getElementById('quiz-header-title');
            if(hdr) hdr.innerText = mixedTitle + (quizInstantMode ? ' · Luyện tập tức thì' : '');

            resetQuizAnnotations(true);
            applyQuizBgPause(true);
            renderQuizUI();
            if(window.XboxGamepad && typeof window.XboxGamepad.shouldAutoOneQ === 'function' && window.XboxGamepad.shouldAutoOneQ()) {
                toggleFocusOneQuestionMode(true);
            }
            startTimer(cfg.timeLimit || 0);
            saveSession();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function restartCurrentQuiz() {
            if(lastQuizOrigin === 'mixed' && lastMixedConfig) {
                startMixedQuiz(lastMixedConfig);
            } else if(lastQuizOrigin === 'weak' && lastWeakConfig) {
                startWeakSectionPractice();
            } else {
                startQuiz();
            }
        }

        function filterDeckList(query) {
            let inp = document.getElementById('deck-search-input');
            let rawQ = (query !== undefined && query !== null) ? query : (inp ? inp.value : '');
            let q = normalizeViText(rawQ);
            let cards = document.querySelectorAll('#sets-list-container .deck-card');
            let visibleCount = 0;
            cards.forEach(c => {
                let nameRaw = c.getAttribute('data-name') || '';
                let searchNorm = c.getAttribute('data-search') || '';
                let cat = c.getAttribute('data-category') || 'social';
                let term = c.getAttribute('data-term') || 'other';
                let pinnedFlag = c.getAttribute('data-pinned') === '1';
                let matchText = !q || searchNorm.includes(q) || nameRaw.includes(String(rawQ || '').toLowerCase().trim());
                let matchCat = (currentDeckCategory === 'all') || (cat === currentDeckCategory);
                let matchTerm = (currentDeckTerm === 'all')
                    || (currentDeckTerm === 'pinned' ? pinnedFlag : (term === currentDeckTerm));
                if(matchText && matchCat && matchTerm) {
                    c.style.display = 'flex';
                    visibleCount++;
                } else {
                    c.style.display = 'none';
                }
            });
            let emptyEl = document.getElementById('deck-empty-filter');
            if(emptyEl) emptyEl.style.display = (cards.length > 0 && visibleCount === 0) ? 'block' : 'none';
            if(typeof updateMultiSelectBar === 'function') updateMultiSelectBar();
        }

        function toggleNewSetForm() {
            if (!requireAuth()) return;
            let box = document.getElementById('new-set-form-box');
            if(!box) return;
            let isHidden = box.style.display === 'none';
            box.style.display = isHidden ? 'block' : 'none';
            if(isHidden) {
                let inp = document.getElementById('new-set-name');
                if(inp) inp.focus();
            }
        }

        function createNewQuestionSet() {
            if (!requireAuth()) return;
            let name = document.getElementById('new-set-name').value.trim();
            if(!name) { showToast("Vui lòng nhập tên bộ đề!", 'error'); return; }
            let typeSel = document.getElementById('new-set-type');
            let isFormula = typeSel && typeSel.value === 'formula';
            let now = Date.now();
            while(appData.sets['set_' + now]) now++;
            let id = 'set_' + now;
            if(isFormula) {
                appData.sets[id] = {
                    id: id,
                    name: name,
                    type: 'formula',
                    createdAt: now,
                    timeLimit: 0,
                    rawText: "\\ Chương 1\n== Định luật II Newton\n$$F = m \\cdot a$$\nĐV: F: hợp lực (N); m: khối lượng (kg); a: gia tốc (m/s²)\nSR: $$m = \\frac{F}{a}$$ | $$a = \\frac{F}{m}$$\nGT: Gia tốc luôn cùng hướng với hợp lực."
                };
            } else {
                appData.sets[id] = {
                    id: id,
                    name: name,
                    createdAt: now,
                    timeLimit: 600,
                    rawText: "}{Câu 1. Ví dụ câu hỏi Đúng/Sai:\n*a) Ý này đúng\nb) Ý này sai\n\n[]Câu 2. Ví dụ câu trả lời ngắn (đáp án là số):\nĐA: 2,5"
                };
            }
            saveAppData();
            document.getElementById('new-set-name').value = '';
            renderSetsManager();
            if(isFormula) {
                openFormulaDemo(id, 'sheet');
                if(typeof showToast === 'function') showToast('Đã tạo bộ công thức kèm 1 ví dụ mẫu — bấm Sửa hoặc + Thêm công thức để thêm công thức của bạn.');
            }
        }

        function askAppConfirm(msg, onYes) {
            if (window.XboxGamepad && window.XboxGamepad.isConnected()) {
                window.XboxGamepad.openConfirm(msg, onYes);
                return;
            }
            if (confirm(msg)) onYes();
        }

        function deleteSet(id) {
            if(Object.keys(appData.sets).length <= 1) return alert("Phải giữ lại ít nhất 1 bộ đề!");
            askAppConfirm("Bạn có chắc muốn xóa bộ đề này?", () => {
                delete appData.sets[id];
                if(DEFAULT_SETS[id]) deletedBaseSetIds.add(id);
                saveAppData();
                renderSetsManager();
            });
        }

