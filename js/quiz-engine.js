        const SHUFFLE_HISTORY_KEY = 'azota_last_shuffle_sig_v1';
        function secureRandomFloat() {
            try {
                if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
                    let buf = new Uint32Array(1);
                    window.crypto.getRandomValues(buf);
                    return buf[0] / 4294967296;
                }
            } catch(e) {}
            return Math.random();
        }
        function shuffleArray(arr) {
            let a = arr.slice();
            for(let i = a.length - 1; i > 0; i--) {
                let j = Math.floor(secureRandomFloat() * (i + 1));
                [a[i], a[j]] = [a[j], a[i]];
            }
            return a;
        }
        function loadShuffleHistory(setKey) {
            try {
                let all = JSON.parse(sessionStorage.getItem(SHUFFLE_HISTORY_KEY) || '{}');
                return (all && all[setKey]) ? all[setKey] : null;
            } catch(e) { return null; }
        }
        function saveShuffleHistory(setKey, data) {
            try {
                let all = JSON.parse(sessionStorage.getItem(SHUFFLE_HISTORY_KEY) || '{}');
                all[setKey] = data;
                sessionStorage.setItem(SHUFFLE_HISTORY_KEY, JSON.stringify(all));
            } catch(e) {}
        }
        function shuffleArrayAntiRepeat(arr, getKeyFn, prevKeys) {
            if (!Array.isArray(arr) || arr.length <= 1) return arr.slice();
            let prevSig = (Array.isArray(prevKeys) && prevKeys.length) ? prevKeys.join('|') : '';
            let best = shuffleArray(arr);
            if (!prevSig) return best;
            for (let attempt = 0; attempt < 6; attempt++) {
                let curKeys = best.slice(0, prevKeys.length).map(getKeyFn).join('|');
                if (curKeys !== prevSig) return best;
                best = shuffleArray(arr);
            }
            return best;
        }

        function getMajorPartKey(title) {
            if(!title) return 'default';
            let mSecPart = title.match(/^\s*SECTION\s+([A-Z])\s*[–\-:\.]\s*Part\s+(\d+)/i);
            if(mSecPart) return `SEC_${mSecPart[1].toUpperCase()}_P${mSecPart[2]}`;
            let mSec = title.match(/^\s*SECTION\s+([A-Z])\b/i);
            if(mSec) return `SEC_${mSec[1].toUpperCase()}`;
            let m = title.match(/^\s*(?:Phần\s+([0-9IVXLCDM]+)|([IVXLCDM]+)[\.:\s]|Part\s+([0-9IVXLCDM]+))/i);
            if(m) return (m[1] || m[2] || m[3] || '').toUpperCase();
            return title.trim();
        }

        function shuffleWithinSections(list, crossPartShuffle = false) {
            // Nhóm câu hỏi theo từng Section (tiểu mục/bài đọc)
            let sections = [], secMap = {};
            list.forEach(q => {
                let k = q.section !== undefined ? q.section : 0;
                if(!(k in secMap)) {
                    secMap[k] = sections.length;
                    sections.push({ sectionId: k, sectionTitle: q.sectionTitle, sectionPassage: q.sectionPassage, questions: [] });
                }
                sections[secMap[k]].questions.push(q);
            });

            let curSet = (currentActiveSetId && appData.sets) ? appData.sets[currentActiveSetId] : null;
            let histKey = currentActiveSetId || 'single_default';
            let prevHist = loadShuffleHistory(histKey);
            let isRangedEnglishTest = !!(curSet && (curSet.shuffleParts || curSet.shuffleAllQuestions))
                || sections.some(s => s.sectionTitle && /^\s*\[\s*\d+\s*-\s*\d+\s*\]/.test(s.sectionTitle));

            if(isRangedEnglishTest || crossPartShuffle) {
                // Đảo ngẫu nhiên thứ tự TẤT CẢ CÁC PHẦN (mỗi phần vẫn giữ nguyên đoạn văn ghim cố định ở đầu phần đó)
                let shuffledSecs = shuffleArrayAntiRepeat(
                    sections,
                    s => String(s.sectionId),
                    prevHist && prevHist.secOrder ? prevHist.secOrder : null
                );
                let result = [];
                shuffledSecs.forEach((sec, sIdx) => {
                    let qs = sec.questions;
                    if(qs.length > 1) {
                        let prevFirst = (sIdx === 0 && prevHist && prevHist.firstQs) ? prevHist.firstQs : null;
                        qs = shuffleArrayAntiRepeat(qs, q => String(q.origQIndex), prevFirst);
                    }
                    result.push(...qs);
                });
                return result;
            }

            // Nhóm các Section vào từng Phần Lớn (Major Parts: Phần I, II, III, SECTION B Part 2, SECTION C...)
            let majorParts = [], majorMap = {};
            sections.forEach(sec => {
                let key = getMajorPartKey(sec.sectionTitle);
                if(!(key in majorMap)) {
                    majorMap[key] = majorParts.length;
                    majorParts.push({ partKey: key, sections: [] });
                }
                majorParts[majorMap[key]].sections.push(sec);
            });

            let result = [];
            majorParts.forEach((mp, mpIdx) => {
                let partSecs = shuffleArrayAntiRepeat(
                    mp.sections,
                    s => String(s.sectionId),
                    (mpIdx === 0 && prevHist && prevHist.secOrder) ? prevHist.secOrder : null
                );
                partSecs.forEach((sec, sIdx) => {
                    let qs = sec.questions;
                    if(qs.length > 1) {
                        let prevFirst = (mpIdx === 0 && sIdx === 0 && prevHist && prevHist.firstQs) ? prevHist.firstQs : null;
                        qs = shuffleArrayAntiRepeat(qs, q => String(q.origQIndex), prevFirst);
                    }
                    result.push(...qs);
                });
            });

            return result;
        }

        function renderVisualSection(title, passage = '') {
            let container = document.getElementById('visual-questions-container');
            if(container.querySelector('p')) container.innerHTML = '';
            let card = document.createElement('div');
            card.className = 'visual-section-card';
            let hasP = !!(passage && String(passage).trim());
            card.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px;">
                    <div><b>Tiêu đề phần</b> <span style="font-size:11px; opacity:0.7;">(đảo câu chỉ trong phần này)</span></div>
                    <div style="display:flex; gap:6px;">
                        <button type="button" class="btn btn-outline" style="padding:4px 8px; font-size:11px; min-height:28px;" onclick="let p=this.closest('.visual-section-card').querySelector('.v-sec-passage'); p.style.display=p.style.display==='none'?'block':'none';">+ Đoạn văn</button>
                        <button class="btn btn-fail" style="padding: 4px 8px; font-size: 11px; min-height: 28px;" onclick="this.closest('.visual-section-card').remove(); updateLivePreview();">Xóa</button>
                    </div>
                </div>
                <input type="text" class="v-sec-title" placeholder="VD: I. Trắc nghiệm nhiều lựa chọn" value="${escapeHtml(title || '')}" style="margin-bottom:${hasP ? '8px' : '0'};">
                <textarea class="v-sec-passage" rows="3" placeholder="Đoạn văn đọc hiểu / đề bài chung của phần..." style="display:${hasP ? 'block' : 'none'}; height:auto; min-height:70px; font-family:inherit; margin-bottom:0;">${escapeHtml(passage || '')}</textarea>`;
            container.appendChild(card);
        }

        function syncTextToVisual() {
            let rawText = document.getElementById('raw-questions-input').value;
            let questions = parseRawData(rawText);
            let container = document.getElementById('visual-questions-container');
            container.innerHTML = '';

            if(questions.length === 0) {
                container.innerHTML = `<p style="opacity:0.6; text-align:center;">Chưa có câu hỏi nào hợp lệ!</p>`;
                return;
            }

            questions.forEach((q, qIdx) => {
                if(isNewSection(questions, qIdx) || (qIdx === 0 && q.sectionPassage)) renderVisualSection(q.sectionTitle, q.sectionPassage || '');
                renderSingleVisualQuestion(qIdx, q.title, q.options, q.isTrueFalse, q.isShortAnswer ? q.answers : null, getQuestionDisplayNum(questions, qIdx), q.explanation || '', q.translation || '');
            });
        }

        function renderSingleVisualQuestion(qIdx, qTitle = "", options = [], isTrueFalse = false, saAnswers = null, displayNum = null, explanation = '', translation = '') {
            let container = document.getElementById('visual-questions-container');
            if(container.querySelector('p')) container.innerHTML = '';
            let isSA = Array.isArray(saAnswers);

            let card = document.createElement('div');
            card.className = 'visual-q-card';
            card.setAttribute('data-q-index', qIdx);
            card.setAttribute('data-tf', isTrueFalse ? '1' : '0');
            card.setAttribute('data-sa', isSA ? '1' : '0');

            let badge = isTrueFalse ? ' <span class="v-tf-badge">Đúng/Sai</span>' : (isSA ? ' <span class="v-tf-badge">Trả lời ngắn</span>' : '');
            let html = `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                    <div><b>Câu ${displayNum != null ? displayNum : (qIdx + 1)}</b>${badge}</div>
                    <button class="btn btn-fail" style="padding: 4px 8px; font-size: 11px; min-height: 28px;" onclick="deleteVisualQuestion(this)">Xóa</button>
                </div>
                <textarea class="v-q-title" rows="2" placeholder="Nội dung câu hỏi..." style="height:auto; min-height:64px; font-family:inherit; margin-bottom:10px;">${escapeHtml(qTitle)}</textarea>
            `;

            if(isSA) {
                html += `
                    <div style="font-size: 12px; opacity: 0.7; margin-bottom: 6px;">Đáp án đúng (ngăn cách bằng <b>|</b>):</div>
                    <input type="text" class="v-sa-answer" placeholder="VD: 2,5 | 5/2" value="${escapeHtml(saAnswers.join(' | '))}">
                    <input type="text" class="v-q-trans" placeholder="Dịch nghĩa câu hỏi (tùy chọn - tương ứng DỊCH:)" value="${escapeHtml(translation || '')}" style="margin-top:8px; font-size:12.5px;">
                    <input type="text" class="v-q-explain" placeholder="Giải thích đáp án (tùy chọn - tương ứng GT:)" value="${escapeHtml(explanation || '')}" style="margin-top:8px; font-size:12.5px;">
                `;
                card.innerHTML = html;
                container.appendChild(card);
                return;
            }

            let defaultOpts = options.length > 0 ? options : (isTrueFalse ? [
                { text: "", correct: false }, { text: "", correct: false }, { text: "", correct: false }, { text: "", correct: false }
            ] : [
                { text: "", correct: true }, { text: "", correct: false }, { text: "", correct: false }, { text: "", correct: false }
            ]);

            html += `<div style="font-size: 12px; opacity: 0.7; margin-bottom: 6px;">${isTrueFalse ? 'Tích ô các ý ĐÚNG (không tích = SAI):' : 'Tích chọn đáp án đúng:'}</div>`;

            defaultOpts.forEach((opt, oIdx) => {
                let letter = isTrueFalse ? String.fromCharCode(97 + oIdx) : String.fromCharCode(65 + oIdx);
                let checkedAttr = opt.correct ? "checked" : "";
                let cleanOpt = opt.text.replace(/^[A-Da-d][\.\)]\s*/, '').replace(/^[a-ea-e][\.\)]\s*/, '');
                let tickInput = isTrueFalse
                    ? `<input type="checkbox" class="v-tf-check" title="Tích nếu ý ĐÚNG" ${checkedAttr}>`
                    : `<input type="radio" name="v_correct_${qIdx}" value="${oIdx}" ${checkedAttr}>`;
                html += `
                    <div class="visual-ans-row">
                        ${tickInput}
                        <b>${letter}.</b>
                        <input type="text" class="v-ans-text" data-trans="${escapeHtml(opt.trans || '')}" placeholder="${isTrueFalse ? 'Ý' : 'Đáp án'} ${letter}..." value="${escapeHtml(cleanOpt)}">
                    </div>
                `;
            });
            html += `<input type="text" class="v-q-trans" placeholder="Dịch nghĩa câu hỏi (tùy chọn - tương ứng DỊCH:)" value="${escapeHtml(translation || '')}" style="margin-top:8px; font-size:12.5px;">`;
            html += `<input type="text" class="v-q-explain" placeholder="Giải thích đáp án (tùy chọn - tương ứng GT:)" value="${escapeHtml(explanation || '')}" style="margin-top:8px; font-size:12.5px;">`;
            card.innerHTML = html;
            container.appendChild(card);
        }

        function addNewVisualQuestion(kind) {
            kind = (kind === true) ? 'tf' : (kind || 'mcq');
            if(kind === 'sec') { renderVisualSection(''); updateLivePreview(); return; }
            let container = document.getElementById('visual-questions-container');
            if(container.querySelector('p')) container.innerHTML = '';
            let qIdx = container.querySelectorAll('.visual-q-card').length;
            renderSingleVisualQuestion(qIdx, "", [], kind === 'tf', kind === 'sa' ? [] : null);
            updateLivePreview();
        }

        function deleteVisualQuestion(btn) {
            btn.closest('.visual-q-card').remove();
            let cards = document.querySelectorAll('.visual-q-card');
            cards.forEach((card, idx) => {
                card.setAttribute('data-q-index', idx);
                let nodes = document.querySelectorAll('#visual-questions-container > .visual-q-card, #visual-questions-container > .visual-section-card'); let hasSec = Array.from(nodes).some(n => n.classList.contains('visual-section-card')); let secIdx = 0; nodes.forEach(n => { if(n.classList.contains('visual-section-card')) secIdx = 0; else if(n.classList.contains('visual-q-card')) { secIdx++; if(n === card) { card.querySelector('b').innerText = 'Câu ' + (hasSec ? secIdx : (idx + 1)); } } })
                card.querySelectorAll('input[type="radio"]').forEach(r => r.setAttribute('name', `v_correct_${idx}`));
            });
            updateLivePreview();
        }

        function syncVisualToText() {
            let st = {};
            let questions = getQuestionsFromVisualEditor(st);
            document.getElementById('raw-questions-input').value = questionsToRawText(questions);
            alert(st.missingSA > 0 ? `Đã đồng bộ sang văn bản!\nCó ${st.missingSA} câu trả lời ngắn chưa nhập đáp án.` : "Đã đồng bộ sang văn bản!");
            updateLivePreview();
        }

        function saveFromVisualEditor() {
            syncVisualToText();
            saveFromTextEditor();
        }

        function isPinnedLastOptionText(txt) {
            let clean = String(txt || '').replace(/^[*]?[A-Ea-e][\.\)]\s*/, '').trim();
            return /^(?:tất cả\s+(?:các\s+)?(?:đáp án|phương án|ý|câu|nhận định)\s*(?:trên|đều)|cả\s+[a-d]\s*(?:,|và)\s*[a-d]|không có\s+(?:đáp án|phương án)\s+nào|all of the above|none of the above)/i.test(clean);
        }

        function buildActiveQuestion(q, shuffleOptions, prevAnsPosMap) {
            let opts = (q.options || []).map((opt, idx) => ({ ...opt, origIndex: opt.origIndex !== undefined ? opt.origIndex : idx }));
            let srcSetId = q.srcSetId || currentActiveSetId || null;
            let srcSetObj = (srcSetId && appData.sets) ? appData.sets[srcSetId] : null;
            let fp = q.qFingerprint || getQuestionFingerprint({ title: q.title, options: opts, isTrueFalse: !!q.isTrueFalse, isShortAnswer: !!q.isShortAnswer, answers: q.answers || [] }, srcSetId);
            if(shuffleOptions && !q.isShortAnswer && opts.length > 1) {
                if(q.isTrueFalse) {
                    let prevOrder = (prevAnsPosMap && prevAnsPosMap[fp]) ? String(prevAnsPosMap[fp]) : '';
                    let shuffled = shuffleArray(opts);
                    if(prevOrder) {
                        for(let t = 0; t < 6; t++) {
                            if(shuffled.map(o => o.origIndex).join(',') !== prevOrder) break;
                            shuffled = shuffleArray(opts);
                        }
                    }
                    opts = shuffled;
                } else {
                    let pinned = [], movable = [];
                    opts.forEach(o => {
                        if(isPinnedLastOptionText(o.text)) pinned.push(o);
                        else movable.push(o);
                    });
                    if(movable.length > 1) {
                        let prevCorrIdx = (prevAnsPosMap && prevAnsPosMap[fp] !== undefined) ? prevAnsPosMap[fp] : -1;
                        let cand = shuffleArray(movable).concat(pinned);
                        if(prevCorrIdx >= 0) {
                            for(let t = 0; t < 6; t++) {
                                let newCorr = cand.findIndex(o => !!o.correct);
                                if(newCorr !== prevCorrIdx) break;
                                cand = shuffleArray(movable).concat(pinned);
                            }
                        }
                        opts = cand;
                    }
                }
            }
            let builtObj = {
                title: q.title, options: opts, isTrueFalse: !!q.isTrueFalse, isShortAnswer: !!q.isShortAnswer,
                answers: q.answers || [], explanation: q.explanation || '', translation: q.translation || '', origQIndex: q.origQIndex,
                section: q.section || 0, sectionTitle: q.sectionTitle || null,
                sectionShortLabel: q.sectionShortLabel || null, sectionPassage: q.sectionPassage || null,
                srcSetId: srcSetId, srcSetName: q.srcSetName || (srcSetObj ? srcSetObj.name : null),
                srcOrigNum: q.srcOrigNum || (q.origQIndex !== undefined ? q.origQIndex + 1 : null),
                srcScoring: q.srcScoring || null,
                mixedSequential: !!q.mixedSequential,
                qFingerprint: fp
            };
            return builtObj;
        }

        function togglePauseBgPreference(checked) {
            try { localStorage.setItem('azota_pause_bg_quiz', checked ? '1' : '0'); } catch(e) {}
        }

        function applyQuizBgPause(isExamActive) {
            let pref = true;
            try { pref = (localStorage.getItem('azota_pause_bg_quiz') !== '0'); } catch(e) {}
            if(window.bgFX && typeof window.bgFX.setExamPause === 'function') {
                window.bgFX.setExamPause(!!(isExamActive && pref));
            }
        }

        const LAYOUT_PREFS_KEY = 'azota_layout_prefs_v1';
        const DEFAULT_LAYOUT_PREFS = {
            passageFont: 100,
            questionFont: 100,
            optionFont: 100,
            navBtnSize: 38,
            sidebarW: 290,
            splitPassageW: 45,
            splitPaneH: 74
        };
        let quizLayoutPrefs = Object.assign({}, DEFAULT_LAYOUT_PREFS);

        function loadQuizLayoutPrefs() {
            try {
                let raw = localStorage.getItem(LAYOUT_PREFS_KEY);
                if (raw) {
                    let parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === 'object') {
                        Object.keys(DEFAULT_LAYOUT_PREFS).forEach(k => {
                            let v = Number(parsed[k]);
                            if (!isNaN(v)) quizLayoutPrefs[k] = v;
                        });
                    }
                }
            } catch(e) {}
            clampAllQuizLayoutPrefs();
            applyQuizLayoutPrefs();
        }

        function clampPrefValue(key, val) {
            let v = Number(val);
            if (isNaN(v)) return DEFAULT_LAYOUT_PREFS[key];
            if (key === 'passageFont' || key === 'questionFont' || key === 'optionFont') return Math.max(80, Math.min(150, Math.round(v)));
            if (key === 'navBtnSize') return Math.max(30, Math.min(50, Math.round(v)));
            if (key === 'sidebarW') return Math.max(215, Math.min(430, Math.round(v)));
            if (key === 'splitPassageW') return Math.max(24, Math.min(70, Math.round(v)));
            if (key === 'splitPaneH') return Math.max(52, Math.min(86, Math.round(v)));
            return v;
        }

        function clampAllQuizLayoutPrefs() {
            Object.keys(DEFAULT_LAYOUT_PREFS).forEach(k => {
                quizLayoutPrefs[k] = clampPrefValue(k, quizLayoutPrefs[k]);
            });
        }

        function saveQuizLayoutPrefs() {
            try { localStorage.setItem(LAYOUT_PREFS_KEY, JSON.stringify(quizLayoutPrefs)); } catch(e) {}
        }

        function applyQuizLayoutPrefs() {
            let scr = document.getElementById('quiz-screen');
            if (scr) {
                scr.style.setProperty('--passage-font-scale', (quizLayoutPrefs.passageFont / 100).toFixed(2));
                scr.style.setProperty('--question-font-scale', (quizLayoutPrefs.questionFont / 100).toFixed(2));
                scr.style.setProperty('--option-font-scale', (quizLayoutPrefs.optionFont / 100).toFixed(2));
                scr.style.setProperty('--nav-btn-size', quizLayoutPrefs.navBtnSize + 'px');
                scr.style.setProperty('--quiz-sidebar-w', quizLayoutPrefs.sidebarW + 'px');
                scr.style.setProperty('--split-passage-w', quizLayoutPrefs.splitPassageW + '%');
                scr.style.setProperty('--split-pane-h', String(quizLayoutPrefs.splitPaneH));
            }
            const syncSlider = (idVal, idRange, val, suffix) => {
                let vEl = document.getElementById(idVal);
                let rEl = document.getElementById(idRange);
                if (vEl) vEl.innerText = String(val) + suffix;
                if (rEl && String(rEl.value) !== String(val)) rEl.value = String(val);
            };
            syncSlider('tune-val-pfont', 'tune-range-pfont', quizLayoutPrefs.passageFont, '%');
            syncSlider('tune-val-qfont', 'tune-range-qfont', quizLayoutPrefs.questionFont, '%');
            syncSlider('tune-val-ofont', 'tune-range-ofont', quizLayoutPrefs.optionFont, '%');
            syncSlider('tune-val-navbtn', 'tune-range-navbtn', quizLayoutPrefs.navBtnSize, 'px');
            syncSlider('tune-val-sidebar', 'tune-range-sidebar', quizLayoutPrefs.sidebarW, 'px');
            syncSlider('tune-val-splitw', 'tune-range-splitw', quizLayoutPrefs.splitPassageW, '%');
            syncSlider('tune-val-splith', 'tune-range-splith', quizLayoutPrefs.splitPaneH, '%');
        }

        function setQuizLayoutPref(key, val) {
            if (!(key in DEFAULT_LAYOUT_PREFS)) return;
            quizLayoutPrefs[key] = clampPrefValue(key, val);
            applyQuizLayoutPrefs();
            saveQuizLayoutPrefs();
        }

        function resetQuizLayoutPrefs() {
            quizLayoutPrefs = Object.assign({}, DEFAULT_LAYOUT_PREFS);
            applyQuizLayoutPrefs();
            saveQuizLayoutPrefs();
            showToast('Đã khôi phục kích thước khung & chữ mặc định.');
        }

        function toggleLayoutTunePopover(e, forceShow) {
            if (e) e.stopPropagation();
            let pop = document.getElementById('layout-tune-popover');
            let btn = document.getElementById('layout-tune-btn');
            if (!pop) return;
            let show = (typeof forceShow === 'boolean') ? forceShow : (pop.style.display === 'none' || !pop.style.display);
            if (show) {
                let isDesktop = window.innerWidth >= 900;
                let isSplitDesktop = window.innerWidth >= 960 && document.getElementById('quiz-screen') && document.getElementById('quiz-screen').classList.contains('split-view-active');
                let rSide = document.getElementById('tune-row-sidebar');
                let rW = document.getElementById('tune-row-splitw');
                let rH = document.getElementById('tune-row-splith');
                if (rSide) rSide.style.display = isDesktop ? 'flex' : 'none';
                if (rW) rW.style.display = isSplitDesktop ? 'flex' : 'none';
                if (rH) rH.style.display = isSplitDesktop ? 'flex' : 'none';
                applyQuizLayoutPrefs();
            }
            pop.style.display = show ? 'block' : 'none';
            if (btn) btn.classList.toggle('active', show);
        }

        function initQuizLayoutSystem() {
            loadQuizLayoutPrefs();
            if (window.__quizResizersBound) return;
            window.__quizResizersBound = true;

            let dragState = null;

            function onDragStart(type, handleEl, clientX, e) {
                if (e) e.preventDefault();
                dragState = { type: type, handleEl: handleEl };
                if (handleEl) handleEl.classList.add('is-dragging');
                document.body.style.userSelect = 'none';
                document.body.style.cursor = 'col-resize';
            }

            function onDragMove(clientX) {
                if (!dragState) return;
                if (dragState.type === 'split') {
                    let bodyEl = dragState.handleEl ? dragState.handleEl.closest('.quiz-sec-split-body') : null;
                    if (!bodyEl) return;
                    let rect = bodyEl.getBoundingClientRect();
                    if (rect.width <= 0) return;
                    let pct = ((clientX - rect.left) / rect.width) * 100;
                    setQuizLayoutPref('splitPassageW', pct);
                } else if (dragState.type === 'sidebar') {
                    let wrap = document.querySelector('#quiz-screen .quiz-layout-wrapper');
                    if (!wrap) return;
                    let rect = wrap.getBoundingClientRect();
                    let maxAllowed = Math.min(430, Math.floor(rect.width * 0.46));
                    let rawW = rect.right - clientX - 9;
                    let clampedW = Math.max(215, Math.min(maxAllowed, Math.round(rawW)));
                    setQuizLayoutPref('sidebarW', clampedW);
                }
            }

            function onDragEnd() {
                if (!dragState) return;
                if (dragState.handleEl) dragState.handleEl.classList.remove('is-dragging');
                dragState = null;
                document.body.style.userSelect = '';
                document.body.style.cursor = '';
            }

            document.addEventListener('pointerdown', (e) => {
                let splitHandle = e.target && e.target.closest ? e.target.closest('.quiz-split-resizer') : null;
                if (splitHandle) {
                    onDragStart('split', splitHandle, e.clientX, e);
                    return;
                }
                let sideHandle = e.target && e.target.closest ? e.target.closest('#quiz-sidebar-resizer') : null;
                if (sideHandle) {
                    onDragStart('sidebar', sideHandle, e.clientX, e);
                    return;
                }
                if (e.target && e.target.closest && !e.target.closest('#layout-tune-popover') && !e.target.closest('#layout-tune-btn')) {
                    toggleLayoutTunePopover(null, false);
                }
            });

            document.addEventListener('pointermove', (e) => {
                if (dragState) onDragMove(e.clientX);
            });
            document.addEventListener('pointerup', onDragEnd);
            document.addEventListener('pointercancel', onDragEnd);
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') toggleLayoutTunePopover(null, false);
            });
        }

        function syncSplitViewState() {
            let enabled = false;
            try { enabled = (localStorage.getItem('azota_quiz_split_view') === '1'); } catch(e) {}
            let scr = document.getElementById('quiz-screen');
            if(scr) scr.classList.toggle('split-view-active', enabled);
            let btn = document.getElementById('split-view-toggle-btn');
            if(btn) {
                btn.classList.toggle('active', enabled);
                let sp = btn.querySelector('span');
                if(sp) sp.innerText = enabled ? 'Hiển thị theo chiều dọc' : 'Chia đôi màn hình';
            }
            applyQuizLayoutPrefs();
            setTimeout(updateScrollNavButtons, 60);
        }

        function toggleQuizSplitView() {
            let next = true;
            try { next = (localStorage.getItem('azota_quiz_split_view') !== '1'); } catch(e) {}
            try { localStorage.setItem('azota_quiz_split_view', next ? '1' : '0'); } catch(e) {}
            syncSplitViewState();
        }

        let activeQuizFocusIdx = 0;
        let quizFocusObserver = null;
        let currentNavGridFilter = 'all';

        function disconnectQuizFocusObserver() {
            if(quizFocusObserver) {
                quizFocusObserver.disconnect();
                quizFocusObserver = null;
            }
        }

        function clearFocusAdvanceTimer() {
            if(window.__focusAdvanceTimer) { clearTimeout(window.__focusAdvanceTimer); window.__focusAdvanceTimer = null; }
        }
        function clearFocusScrollSettleTimer() {
            if(window.__focusScrollSettleTimer) { clearTimeout(window.__focusScrollSettleTimer); window.__focusScrollSettleTimer = null; }
        }
        function hideSelectionPopovers() {
            if(typeof closeHlNotePopover === 'function') closeHlNotePopover();
            let tp = document.getElementById('translate-quick-popover');
            if(tp) tp.style.display = 'none';
        }
        let focusOneQuestionMode = false;
        function syncFocusOneQuestionUI() {
            let scr = document.getElementById('quiz-screen');
            if(!scr) return;
            scr.classList.toggle('focus-one-q-mode', !!focusOneQuestionMode);
            let btn = document.getElementById('focus-one-q-btn');
            let lbl = document.getElementById('focus-one-q-label');
            if(btn) btn.classList.toggle('active', !!focusOneQuestionMode);
            if(lbl) lbl.innerText = focusOneQuestionMode ? 'Cuộn dài' : 'Từng câu';
            document.querySelectorAll('#quiz-container .question-box.is-focus-visible').forEach(b => b.classList.remove('is-focus-visible'));
            if(focusOneQuestionMode && activeQuizQuestions.length > 0) {
                let cur = document.getElementById('q_box_' + activeQuizFocusIdx);
                if(cur) cur.classList.add('is-focus-visible');
                let cnt = document.getElementById('focus-one-q-counter');
                if(cnt) cnt.innerText = `Câu ${activeQuizFocusIdx + 1} / ${activeQuizQuestions.length}`;
                let atLast = activeQuizFocusIdx >= activeQuizQuestions.length - 1;
                let nb = document.getElementById('focus-one-q-next-btn');
                let sb = document.getElementById('focus-one-q-submit-btn');
                if(nb) nb.style.display = atLast ? 'none' : '';
                if(sb) sb.style.display = atLast ? 'inline-flex' : 'none';
            }
        }
        function toggleFocusOneQuestionMode(forceState) {
            clearFocusAdvanceTimer();
            focusOneQuestionMode = (typeof forceState === 'boolean') ? forceState : !focusOneQuestionMode;
            syncFocusOneQuestionUI();
            if(focusOneQuestionMode && activeQuizQuestions.length > 0) {
                requestAnimationFrame(() => focusAndScrollQuizQuestion(activeQuizFocusIdx));
            }
        }
        function stepFocusOneQuestion(delta) {
            clearFocusAdvanceTimer();
            if(!activeQuizQuestions || !activeQuizQuestions.length) return;
            let nextIdx = Math.max(0, Math.min(activeQuizQuestions.length - 1, activeQuizFocusIdx + delta));
            focusAndScrollQuizQuestion(nextIdx);
            if(window.XboxGamepad && window.XboxGamepad.isActive()) window.XboxGamepad.focusQuestion(nextIdx);
        }
        let quizPartTabsOpen = false;
        let quizMarkerBarOpen = false;

        function isQuizPartTabsOpen() {
            return !!quizPartTabsOpen;
        }

        function syncQuizTopBarToggles(hasMultiSecs) {
            let tabsBar = document.getElementById('quiz-part-tabs');
            let tabsBtn = document.getElementById('quiz-part-tabs-toggle-btn');
            if(tabsBtn) {
                if(hasMultiSecs !== undefined) tabsBtn.style.display = hasMultiSecs ? 'inline-flex' : 'none';
                tabsBtn.classList.toggle('active', !!quizPartTabsOpen);
            }
            if(tabsBar && hasMultiSecs !== false) {
                let hasTabs = tabsBar.children && tabsBar.children.length > 0;
                tabsBar.style.display = (hasTabs && quizPartTabsOpen) ? 'flex' : 'none';
            }
            let markerBar = document.getElementById('quiz-marker-bar');
            let markerBtn = document.getElementById('quiz-marker-toggle-btn');
            if(markerBar) {
                markerBar.style.display = quizMarkerBarOpen ? '' : 'none';
                document.body.classList.toggle('mobile-marker-open', !!quizMarkerBarOpen);
            }
            if(markerBtn) markerBtn.classList.toggle('active', !!quizMarkerBarOpen);
        }

        function toggleQuizPartTabs(forceState) {
            quizPartTabsOpen = (typeof forceState === 'boolean') ? forceState : !quizPartTabsOpen;
            syncQuizTopBarToggles();
        }

        function toggleQuizMarkerBar(forceState) {
            quizMarkerBarOpen = (typeof forceState === 'boolean') ? forceState : !quizMarkerBarOpen;
            syncQuizTopBarToggles();
            if(!quizMarkerBarOpen) {
                let drawer = document.getElementById('marker-live-drawer');
                if(drawer) drawer.style.display = 'none';
            }
        }

        function toggleDesktopSidebar(forceCollapse) {
            let scr = document.getElementById('quiz-screen');
            let lbl = document.getElementById('desktop-sidebar-toggle-label');
            if(!scr) return;
            let next = (typeof forceCollapse === 'boolean') ? forceCollapse : !scr.classList.contains('sidebar-collapsed');
            scr.classList.toggle('sidebar-collapsed', next);
            if(lbl) lbl.innerText = next ? 'Hiện bảng câu' : 'Ẩn bảng câu';
        }
        function syncMobilePassageFab() {
            let fab = document.getElementById('mobile-passage-fab');
            if(!fab) return;
            let q = activeQuizQuestions && activeQuizQuestions[activeQuizFocusIdx];
            let hasPass = !!(q && q.sectionPassage && q.sectionPassage.trim());
            fab.classList.toggle('is-available', hasPass);
            if(!hasPass) toggleMobilePassageSheet(false);
        }
        function toggleMobilePassageSheet(forceState) {
            let sheet = document.getElementById('mobile-passage-sheet');
            let body = document.getElementById('mobile-passage-sheet-body');
            if(!sheet) return;
            let next = (typeof forceState === 'boolean') ? forceState : !sheet.classList.contains('is-open');
            if(next) {
                let q = activeQuizQuestions && activeQuizQuestions[activeQuizFocusIdx];
                if(!q || !q.sectionPassage) return;
                if(body) {
                    let sKey = q.section !== undefined ? q.section : 0;
                    body.setAttribute('data-hl-zone', `sec:${sKey}:passage`);
                    body.innerHTML = richText(q.sectionPassage, getImagesForSet(q.srcSetId));
                    renderZoneHighlights(body, `sec:${sKey}:passage`);
                }
                if(typeof toggleMobileNavDrawer === 'function') toggleMobileNavDrawer(false);
                if(typeof toggleMobileMarkerBar === 'function') toggleMobileMarkerBar(false);
            }
            sheet.classList.toggle('is-open', next);
            document.body.classList.toggle('mobile-passage-open', next);
        }
        function jumpToNextUnanswered() {
            if(!activeQuizQuestions || !activeQuizQuestions.length) return;
            let total = activeQuizQuestions.length;
            let start = (activeQuizFocusIdx + 1) % total;
            for(let offset = 0; offset < total; offset++) {
                let i = (start + offset) % total;
                let nb = document.getElementById('nav_btn_' + i);
                if(nb && !nb.classList.contains('answered')) {
                    focusAndScrollQuizQuestion(i);
                    return;
                }
            }
            showToast('Bạn đã hoàn thành tất cả các câu hỏi!');
        }
        function requestSubmitQuiz() {
            let modal = document.getElementById('smart-submit-modal');
            let summary = document.getElementById('smart-submit-summary');
            let jumpBtn = document.getElementById('smart-submit-jump-btn');
            if(!modal || !summary) { submitQuiz(); return; }
            let missingNums = [];
            let markedNums = [];
            activeQuizQuestions.forEach((q, idx) => {
                let nb = document.getElementById('nav_btn_' + idx);
                let disp = getQuestionDisplayNum(activeQuizQuestions, idx);
                if(nb && !nb.classList.contains('answered')) missingNums.push(disp);
                if(nb && nb.classList.contains('bookmarked')) markedNums.push(disp);
            });
            let total = activeQuizQuestions.length;
            let done = total - missingNums.length;
            let lines = [`<div>Đã hoàn thành: <b>${done}/${total} câu</b>.</div>`];
            if(missingNums.length > 0) {
                let preview = missingNums.slice(0, 12).join(', ') + (missingNums.length > 12 ? ', ...' : '');
                lines.push(`<div style="margin-top:6px; color:#d97706;"><b>Còn ${missingNums.length} câu chưa làm:</b> ${preview}</div>`);
            } else {
                lines.push(`<div style="margin-top:6px; color:#10b981; font-weight:700;">Bạn đã trả lời đầy đủ tất cả các câu hỏi.</div>`);
            }
            if(markedNums.length > 0) {
                let mPreview = markedNums.slice(0, 12).join(', ') + (markedNums.length > 12 ? ', ...' : '');
                lines.push(`<div style="margin-top:6px; color:var(--text-muted);"><b>Câu đang đánh dấu sao (☆):</b> ${mPreview}</div>`);
            }
            summary.innerHTML = lines.join('');
            if(jumpBtn) jumpBtn.style.display = missingNums.length > 0 ? 'inline-flex' : 'none';
            if(missingNums.length > 0 && window.XboxGamepad && window.XboxGamepad.isConnected()) window.XboxGamepad.vibrateWarning();
            modal.style.display = 'flex';
        }
        function closeSmartSubmitModal() {
            let modal = document.getElementById('smart-submit-modal');
            if(modal) modal.style.display = 'none';
        }

        let programmaticScrollLockUntil = 0;

        function scrollNavBtnIntoGridView(btn) {
            if(!btn) return;
            let grid = document.getElementById('question-nav-grid');
            if(!grid || grid.scrollHeight <= grid.clientHeight) return;
            let bRect = btn.getBoundingClientRect();
            let gRect = grid.getBoundingClientRect();
            if(bRect.top < gRect.top) {
                grid.scrollTop -= (gRect.top - bRect.top + 6);
            } else if(bRect.bottom > gRect.bottom) {
                grid.scrollTop += (bRect.bottom - gRect.bottom + 6);
            }
        }

        function setCurrentFocusQuestion(idx) {
            if(!activeQuizQuestions || !activeQuizQuestions.length) return;
            idx = Math.max(0, Math.min(activeQuizQuestions.length - 1, idx));
            activeQuizFocusIdx = idx;
            document.querySelectorAll('#question-nav-grid .nav-btn.is-current').forEach(b => b.classList.remove('is-current'));
            let curBtn = document.getElementById('nav_btn_' + idx);
            if(curBtn) {
                curBtn.classList.add('is-current');
                scrollNavBtnIntoGridView(curBtn);
            }
            document.querySelectorAll('#quiz-container .question-box.is-active-focus').forEach(b => b.classList.remove('is-active-focus'));
            let curBox = document.getElementById('q_box_' + idx);
            if(curBox) curBox.classList.add('is-active-focus');
            if(focusOneQuestionMode) syncFocusOneQuestionUI();
            syncMobilePassageFab();
        }

        function getFocusOneUsableInsets() {
            let isMobile = window.innerWidth < 900;
            let topInset = isMobile ? 10 : 14;
            let bottomInset = isMobile ? 14 : 18;
            if(isMobile && document.body.classList.contains('quiz-screen-mobile')) bottomInset = 76;
            let gpBar = document.getElementById('gp-context-bar');
            if(gpBar && gpBar.offsetParent !== null && getComputedStyle(gpBar).display !== 'none') {
                bottomInset = Math.max(bottomInset, Math.round(gpBar.getBoundingClientRect().height) + 10);
            }
            return { topInset, bottomInset };
        }

        function computeFocusOneScrollDest(targetBox) {
            if(!targetBox) return null;
            let scrollY = window.scrollY || window.pageYOffset || 0;
            let boxRect = targetBox.getBoundingClientRect();
            let navBar = document.getElementById('focus-one-q-nav');
            let navRect = (navBar && navBar.offsetParent !== null) ? navBar.getBoundingClientRect() : null;
            let boxTop = boxRect.top + scrollY;
            let boxH = boxRect.height;
            let fullBottom = (navRect ? Math.max(boxRect.bottom, navRect.bottom) : boxRect.bottom) + scrollY;
            let fullH = fullBottom - boxTop;
            let vh = window.innerHeight || 720;
            let { topInset, bottomInset } = getFocusOneUsableInsets();
            let usableH = Math.max(180, vh - topInset - bottomInset);
            if(fullH <= usableH) {
                return Math.max(0, Math.round(boxTop - (topInset + (usableH - fullH) / 2)));
            }
            if(boxH <= usableH) {
                return Math.max(0, Math.round(boxTop - (topInset + (usableH - boxH) / 2)));
            }
            return Math.max(0, Math.round(boxTop - topInset));
        }

        function scrollQuizBoxIntoView(targetBox, behavior, centerCard) {
            if(!targetBox) return null;
            let qCol = targetBox.closest('.quiz-sec-questions-col');
            if(qCol && qCol.scrollHeight > qCol.clientHeight + 4 && getComputedStyle(qCol).overflowY !== 'visible') {
                let cRect = qCol.getBoundingClientRect();
                let tRect = targetBox.getBoundingClientRect();
                let offset = ((focusOneQuestionMode || centerCard) && tRect.height <= cRect.height - 24)
                    ? Math.round((cRect.height - tRect.height) / 2)
                    : 12;
                let dest = Math.max(0, Math.round(qCol.scrollTop + (tRect.top - cRect.top) - offset));
                qCol.scrollTo({ top: dest, behavior: behavior || 'smooth' });
                return { mode: 'col', el: qCol, dest };
            }
            let destY;
            if(focusOneQuestionMode) {
                destY = computeFocusOneScrollDest(targetBox);
            } else if(centerCard) {
                let scrollY = window.scrollY || window.pageYOffset || 0;
                let boxRect = targetBox.getBoundingClientRect();
                let vh = window.innerHeight || 720;
                let topOffset = (window.innerWidth < 900) ? 18 : 28;
                let pad = (boxRect.height < vh - topOffset * 2) ? Math.round((vh - boxRect.height) / 2) : topOffset;
                destY = Math.max(0, Math.round(boxRect.top + scrollY - pad));
            } else {
                let scrollY = window.scrollY || window.pageYOffset || 0;
                let boxRect = targetBox.getBoundingClientRect();
                let topOffset = (window.innerWidth < 900) ? 18 : 28;
                destY = Math.max(0, Math.round(boxRect.top + scrollY - topOffset));
            }
            try {
                window.scrollTo({ top: destY, behavior: behavior || 'smooth' });
            } catch(e) {
                window.scrollTo(0, destY);
            }
            return { mode: 'win', dest: destY };
        }

        function focusAndScrollQuizQuestion(idx, opts) {
            clearFocusAdvanceTimer();
            clearFocusScrollSettleTimer();
            hideSelectionPopovers();
            let gpKp = document.getElementById('gp-sa-keypad');
            if(gpKp && gpKp.style.display !== 'none' && window.XboxGamepad && typeof window.XboxGamepad.closeSaKeypad === 'function') {
                window.XboxGamepad.closeSaKeypad(false, { skipFocusTarget: true });
            }
            if(!activeQuizQuestions || !activeQuizQuestions.length) return;
            idx = Math.max(0, Math.min(activeQuizQuestions.length - 1, idx));
            let q = activeQuizQuestions[idx];
            if(!q) return;
            programmaticScrollLockUntil = Date.now() + 900;
            let qSec = q.section !== undefined ? String(q.section) : '0';
            if(typeof activeQuizSectionTab !== 'undefined' && activeQuizSectionTab !== 'all' && activeQuizSectionTab !== qSec) {
                switchQuizSectionTab(qSec, false);
            }
            setCurrentFocusQuestion(idx);
            if(typeof toggleMobileNavDrawer === 'function' && window.innerWidth < 900) toggleMobileNavDrawer(false);
            let targetBox = document.getElementById(`q_box_${idx}`);
            if(targetBox) {
                let firstScroll = scrollQuizBoxIntoView(targetBox, 'smooth', !!(opts && opts.center));
                if(focusOneQuestionMode && firstScroll) {
                    window.__focusScrollSettleTimer = setTimeout(() => {
                        window.__focusScrollSettleTimer = null;
                        if(!focusOneQuestionMode || activeQuizFocusIdx !== idx) return;
                        let boxNow = document.getElementById(`q_box_${idx}`);
                        if(!boxNow) return;
                        if(firstScroll.mode === 'col') {
                            let cRect = firstScroll.el.getBoundingClientRect();
                            let tRect = boxNow.getBoundingClientRect();
                            let offset = (tRect.height <= cRect.height - 24) ? Math.round((cRect.height - tRect.height) / 2) : 12;
                            let nextDest = Math.max(0, Math.round(firstScroll.el.scrollTop + (tRect.top - cRect.top) - offset));
                            if(Math.abs(nextDest - firstScroll.dest) > 12) {
                                firstScroll.el.scrollTo({ top: nextDest, behavior: 'smooth' });
                            }
                        } else {
                            let nextDestY = computeFocusOneScrollDest(boxNow);
                            if(nextDestY !== null && Math.abs(nextDestY - firstScroll.dest) > 12) {
                                try { window.scrollTo({ top: nextDestY, behavior: 'smooth' }); } catch(e) { window.scrollTo(0, nextDestY); }
                            }
                        }
                    }, 180);
                }
            }
        }

        function setupQuizFocusObserver() {
            disconnectQuizFocusObserver();
            let container = document.getElementById('quiz-container');
            if(!container) return;
            container.onclick = function(e) {
                let box = e.target && e.target.closest ? e.target.closest('.question-box') : null;
                if(box && box.dataset && box.dataset.index !== undefined) {
                    setCurrentFocusQuestion(parseInt(box.dataset.index, 10) || 0);
                }
            };
            container.onfocusin = function(e) {
                let box = e.target && e.target.closest ? e.target.closest('.question-box') : null;
                if(box && box.dataset && box.dataset.index !== undefined) {
                    setCurrentFocusQuestion(parseInt(box.dataset.index, 10) || 0);
                }
            };
            if(typeof IntersectionObserver !== 'undefined') {
                quizFocusObserver = new IntersectionObserver((entries) => {
                    if(Date.now() < programmaticScrollLockUntil) return;
                    let best = null;
                    entries.forEach(en => {
                        if(en.isIntersecting && (!best || en.intersectionRatio > best.intersectionRatio)) {
                            best = en;
                        }
                    });
                    if(best && best.target && best.target.dataset.index !== undefined) {
                        setCurrentFocusQuestion(parseInt(best.target.dataset.index, 10) || 0);
                    }
                }, { threshold: [0.35, 0.7], rootMargin: '-10% 0px -35% 0px' });
                container.querySelectorAll('.question-box').forEach(box => quizFocusObserver.observe(box));
            }
            setCurrentFocusQuestion(0);
        }

        function stepQuizSectionTab(delta, wrapAround) {
            let tabs = Array.from(document.querySelectorAll('#quiz-part-tabs .quiz-part-tab')).filter(t => t.getAttribute('data-sec-idx') !== 'all');
            if(tabs.length <= 1) return false;
            let ci = tabs.findIndex(t => t.classList.contains('active'));
            let baseIdx = ci;
            if(baseIdx < 0) {
                let curQ = activeQuizQuestions && activeQuizQuestions[activeQuizFocusIdx];
                let curSec = curQ ? String(curQ.section !== undefined ? curQ.section : 0) : '';
                let found = tabs.findIndex(t => t.getAttribute('data-sec-idx') === curSec);
                baseIdx = found >= 0 ? found : 0;
            }
            let ni = wrapAround ? ((baseIdx + delta + tabs.length) % tabs.length) : Math.max(0, Math.min(tabs.length - 1, baseIdx + delta));
            if(ci < 0 || ni !== ci) { switchQuizSectionTab(tabs[ni].getAttribute('data-sec-idx'), true); return true; }
            return false;
        }
        if(!window.__quizKbdShortcutsBound) {
            window.__quizKbdShortcutsBound = true;
            document.addEventListener('keydown', function(e) {
                if(!quizActive) return;
                let quizScreen = document.getElementById('quiz-screen');
                if(!quizScreen || quizScreen.style.display === 'none') return;
                if(e.ctrlKey || e.metaKey || e.altKey) return;

                let ae = document.activeElement;
                if(ae) {
                    let tag = ae.tagName;
                    let inpType = (tag === 'INPUT' && ae.type) ? ae.type.toLowerCase() : '';
                    if(tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable || (tag === 'INPUT' && inpType !== 'radio' && inpType !== 'checkbox' && inpType !== 'button')) {
                        return;
                    }
                }

                let key = e.key;
                let modalIds = ['auth-modal', 'leaderboard-modal', 'admin-dashboard-modal', 'app-update-modal', 'mixed-quiz-modal', 'smart-submit-modal'];
                for(let i = 0; i < modalIds.length; i++) {
                    let m = document.getElementById(modalIds[i]);
                    if(m && m.style.display && m.style.display !== 'none') {
                        if(key === 'Escape') {
                            if(modalIds[i] === 'smart-submit-modal' && typeof closeSmartSubmitModal === 'function') { e.preventDefault(); closeSmartSubmitModal(); }
                            else if(modalIds[i] === 'mixed-quiz-modal' && typeof closeMixedQuizConfigModal === 'function') { e.preventDefault(); closeMixedQuizConfigModal(); }
                            else if(modalIds[i] === 'leaderboard-modal' && typeof closeLeaderboardModal === 'function') { e.preventDefault(); closeLeaderboardModal(); }
                            else if(modalIds[i] === 'app-update-modal' && typeof closeAppUpdateModal === 'function') { e.preventDefault(); closeAppUpdateModal(true); }
                        }
                        return;
                    }
                }
                let transWidget = document.getElementById('trans-floating-widget');
                if(transWidget && !transWidget.classList.contains('hidden') && !transWidget.classList.contains('minimized')) return;

                if(key === 'Escape') {
                    let ps = document.getElementById('mobile-passage-sheet');
                    if(ps && ps.classList.contains('is-open')) { e.preventDefault(); toggleMobilePassageSheet(false); return; }
                    if(document.body.classList.contains('focus-mode')) { e.preventDefault(); toggleFocusMode(false); return; }
                }
                if((e.shiftKey && (key === 'b' || key === 'B')) || (!e.shiftKey && (key === 'm' || key === 'M'))) {
                    let bBtn = document.querySelector(`#q_box_${activeQuizFocusIdx} .bookmark-btn`);
                    if(bBtn) {
                        e.preventDefault();
                        toggleBookmark(bBtn, activeQuizFocusIdx);
                    }
                    return;
                }
                if(e.shiftKey) return;

                if(key === 'n' || key === 'N') {
                    e.preventDefault();
                    if(typeof toggleQuestionNoteDrawer === 'function') toggleQuestionNoteDrawer(activeQuizFocusIdx);
                    return;
                }
                if(key === '[' || key === ']') {
                    if(stepQuizSectionTab(key === ']' ? 1 : -1, true)) e.preventDefault();
                    return;
                }
                if(key === 'ArrowRight') {
                    e.preventDefault();
                    focusAndScrollQuizQuestion(activeQuizFocusIdx + 1);
                    return;
                }
                if(key === 'ArrowLeft') {
                    e.preventDefault();
                    focusAndScrollQuizQuestion(activeQuizFocusIdx - 1);
                    return;
                }

                let curQ = activeQuizQuestions && activeQuizQuestions[activeQuizFocusIdx];
                if(curQ && curQ.isTrueFalse && (key === 'a' || key === 'A' || key === 'b' || key === 'B')) {
                    let box = document.getElementById('q_box_' + activeQuizFocusIdx);
                    if(box) {
                        let rows = Array.from(box.querySelectorAll('.tf-item-row'));
                        let targetRow = rows.find(r => !r.querySelector('input[type="radio"]:checked')) || rows[rows.length - 1];
                        if(targetRow) {
                            let val = (key === 'a' || key === 'A') ? 'true' : 'false';
                            let rad = targetRow.querySelector(`input[type="radio"][value="${val}"]`);
                            if(rad && !rad.disabled) {
                                e.preventDefault();
                                rad.checked = true;
                                rad.dispatchEvent(new Event('change', { bubbles: true }));
                                rows.forEach(r => r.classList.remove('gp-focus'));
                                let nextRow = rows[rows.indexOf(targetRow) + 1];
                                if(nextRow) nextRow.classList.add('gp-focus');
                            }
                        }
                    }
                    return;
                }

                let optMap = { '1': 0, '2': 1, '3': 2, '4': 3, 'a': 0, 'A': 0, 'b': 1, 'B': 1, 'c': 2, 'C': 2, 'd': 3, 'D': 3 };
                if(key in optMap) {
                    let rad = document.querySelector(`input[name="question_${activeQuizFocusIdx}"][value="${optMap[key]}"]`);
                    if(rad && !rad.disabled) {
                        e.preventDefault();
                        rad.checked = true;
                        rad.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                }
            });
        }

        function setNavGridFilter(mode, btn) {
            currentNavGridFilter = mode || 'all';
            document.querySelectorAll('#nav-filter-bar .nav-filter-btn').forEach(el => {
                el.classList.toggle('active', el.getAttribute('data-filter') === currentNavGridFilter);
            });
            applyNavGridFilterToDom();
        }

        function applyNavGridFilterToDom() {
            let grid = document.getElementById('question-nav-grid');
            if(!grid) return;
            let visibleCount = 0;
            let children = Array.from(grid.children);
            let currentLabel = null;
            let labelHasVisible = false;

            children.forEach(node => {
                if(node.classList.contains('nav-section-label')) {
                    if(currentLabel) currentLabel.style.display = labelHasVisible ? '' : 'none';
                    currentLabel = node;
                    labelHasVisible = false;
                } else if(node.classList.contains('nav-btn')) {
                    let show = true;
                    if(currentNavGridFilter === 'unanswered') show = !node.classList.contains('answered');
                    else if(currentNavGridFilter === 'bookmarked') show = node.classList.contains('bookmarked');
                    node.style.display = show ? 'flex' : 'none';
                    if(show) { visibleCount++; labelHasVisible = true; }
                }
            });
            if(currentLabel) currentLabel.style.display = labelHasVisible ? '' : 'none';

            let emptyEl = document.getElementById('nav-grid-empty');
            if(emptyEl) emptyEl.style.display = (visibleCount === 0 && activeQuizQuestions.length > 0) ? 'block' : 'none';
        }

        let quizSubsetTotal = 0;
        let quizSubsetSelected = new Set();
        let quizSubsetSecMap = {};
        const QUIZ_SUBSET_PREFS_KEY = 'azota_quiz_subset_prefs';
        const QUIZ_SETUP_OPTS_KEY = 'azota_quiz_setup_opts';

        function saveQuizSubsetPrefs() {
            if(!currentActiveSetId || quizSubsetTotal <= 0) return;
            try {
                let all = JSON.parse(localStorage.getItem(QUIZ_SUBSET_PREFS_KEY) || '{}');
                if(quizSubsetSelected.size === quizSubsetTotal) {
                    delete all[currentActiveSetId];
                } else {
                    all[currentActiveSetId] = {
                        total: quizSubsetTotal,
                        selected: Array.from(quizSubsetSelected).sort((a, b) => a - b)
                    };
                }
                localStorage.setItem(QUIZ_SUBSET_PREFS_KEY, JSON.stringify(all));
            } catch(e) {}
        }

        function loadQuizSubsetPrefs(setId, total) {
            if(!setId || total <= 0) return null;
            try {
                let all = JSON.parse(localStorage.getItem(QUIZ_SUBSET_PREFS_KEY) || '{}');
                let entry = all[setId];
                if(!entry || !Array.isArray(entry.selected)) return null;
                let valid = new Set();
                entry.selected.forEach(i => {
                    let n = parseInt(i, 10);
                    if(Number.isInteger(n) && n >= 0 && n < total) valid.add(n);
                });
                return valid;
            } catch(e) { return null; }
        }

        function bindAndRestoreQuizSetupOpts() {
            const ids = ['shuffle-q', 'shuffle-cross-parts', 'shuffle-a', 'instant-check-mode'];
            try {
                let saved = JSON.parse(localStorage.getItem(QUIZ_SETUP_OPTS_KEY) || 'null');
                if(saved && typeof saved === 'object') {
                    ids.forEach(id => {
                        let el = document.getElementById(id);
                        if(el && typeof saved[id] === 'boolean') el.checked = saved[id];
                    });
                }
            } catch(e) {}
            if(window.__quizSetupOptsBound) return;
            window.__quizSetupOptsBound = true;
            ids.forEach(id => {
                let el = document.getElementById(id);
                if(!el) return;
                el.addEventListener('change', () => {
                    try {
                        let cur = {};
                        ids.forEach(k => {
                            let c = document.getElementById(k);
                            if(c) cur[k] = !!c.checked;
                        });
                        localStorage.setItem(QUIZ_SETUP_OPTS_KEY, JSON.stringify(cur));
                    } catch(e) {}
                });
            });
        }

        function toggleSetupEditorPanel(forceOpen) {
            let panel = document.getElementById('setup-editor-collapsible');
            let lbl = document.getElementById('toggle-setup-editor-label');
            let btn = document.getElementById('toggle-setup-editor-btn');
            if(!panel) return;
            let open = (typeof forceOpen === 'boolean') ? forceOpen : (panel.style.display === 'none');
            panel.style.display = open ? 'block' : 'none';
            if(lbl) lbl.innerText = open ? 'Ẩn khung chỉnh sửa đề' : 'Chỉnh sửa nội dung đề';
            if(btn) btn.classList.toggle('active', open);
            if(open) {
                if(typeof setupScrollableToolbar === 'function') setupScrollableToolbar();
                if(typeof updateLivePreview === 'function') updateLivePreview();
            }
        }

        function toggleQuizSubsetBody(forceOpen) {
            let body = document.getElementById('quiz-subset-body');
            let btn = document.getElementById('quiz-subset-toggle-btn');
            if(!body) return;
            let open = (typeof forceOpen === 'boolean') ? forceOpen : (body.style.display === 'none');
            body.style.display = open ? 'block' : 'none';
            if(btn) btn.innerText = open ? 'Thu gọn' : 'Chọn câu / phần';
            if(open && quizSubsetTotal === 0) renderQuizSubsetPicker(true);
        }

        function renderQuizSubsetPicker(resetAll) {
            bindAndRestoreQuizSetupOpts();
            let rawInput = document.getElementById('raw-questions-input');
            let rawQuestions = rawInput ? parseRawData(rawInput.value || '') : [];
            quizSubsetTotal = rawQuestions.length;
            quizSubsetSecMap = {};
            let secOrder = [];
            rawQuestions.forEach((q, idx) => {
                let sk = String(q.section !== undefined ? q.section : 0);
                if(!quizSubsetSecMap[sk]) {
                    quizSubsetSecMap[sk] = { title: q.sectionTitle || `Phần ${secOrder.length + 1}`, indices: [] };
                    secOrder.push(sk);
                }
                quizSubsetSecMap[sk].indices.push(idx);
            });
            if(resetAll) {
                let savedSubset = loadQuizSubsetPrefs(currentActiveSetId, quizSubsetTotal);
                quizSubsetSelected = savedSubset !== null ? savedSubset : new Set(rawQuestions.map((_, i) => i));
                let rangeInp = document.getElementById('quiz-subset-range-input');
                if(rangeInp) rangeInp.value = '';
                let body = document.getElementById('quiz-subset-body');
                let btn = document.getElementById('quiz-subset-toggle-btn');
                if(body) body.style.display = 'none';
                if(btn) btn.innerText = 'Chọn câu / phần';
            } else {
                let valid = new Set();
                quizSubsetSelected.forEach(i => { if(i >= 0 && i < quizSubsetTotal) valid.add(i); });
                quizSubsetSelected = valid;
            }

            let secWrap = document.getElementById('quiz-subset-sections-wrap');
            let secList = document.getElementById('quiz-subset-sections-list');
            if(secWrap && secList) {
                if(secOrder.length > 1) {
                    secWrap.style.display = 'block';
                    secList.innerHTML = secOrder.map((sk, sIdx) => {
                        let info = quizSubsetSecMap[sk];
                        let cleanName = String(info.title || `Phần ${sIdx + 1}`).replace(/^\s*\[\s*\d+\s*-\s*\d+\s*\]\s*/, '');
                        if(cleanName.length > 42) cleanName = cleanName.slice(0, 40) + '…';
                        return `<label class="quiz-subset-sec-chip" title="${escapeHtml(info.title)}">
                            <input type="checkbox" data-subset-sec="${escapeHtml(sk)}" onchange="toggleQuizSubsetSection('${escapeHtml(sk)}', this.checked)" checked>
                            <span>${escapeHtml(cleanName)} <b>(${info.indices.length})</b></span>
                        </label>`;
                    }).join('');
                } else {
                    secWrap.style.display = 'none';
                    secList.innerHTML = '';
                }
            }

            let chipsBox = document.getElementById('quiz-subset-q-chips');
            if(chipsBox) {
                chipsBox.innerHTML = rawQuestions.map((_, i) =>
                    `<button type="button" class="quiz-subset-q-chip" data-subset-q="${i}" onclick="toggleQuizSubsetQuestion(${i})">${i + 1}</button>`
                ).join('');
            }
            syncQuizSubsetUI();
        }

        function syncQuizSubsetUI() {
            let sum = document.getElementById('quiz-subset-summary');
            if(sum) {
                if(quizSubsetTotal === 0) sum.innerText = 'Chưa có câu nào';
                else if(quizSubsetSelected.size === quizSubsetTotal) sum.innerText = `Tất cả (${quizSubsetTotal}/${quizSubsetTotal} câu)`;
                else sum.innerText = `Luyện riêng: ${quizSubsetSelected.size}/${quizSubsetTotal} câu`;
            }
            document.querySelectorAll('#quiz-subset-q-chips .quiz-subset-q-chip').forEach(btn => {
                let idx = parseInt(btn.getAttribute('data-subset-q'), 10);
                btn.classList.toggle('is-selected', quizSubsetSelected.has(idx));
            });
            document.querySelectorAll('#quiz-subset-sections-list input[data-subset-sec]').forEach(cb => {
                let sk = cb.getAttribute('data-subset-sec');
                let info = quizSubsetSecMap[sk];
                if(!info) return;
                let picked = info.indices.filter(i => quizSubsetSelected.has(i)).length;
                cb.checked = picked === info.indices.length && picked > 0;
                cb.indeterminate = picked > 0 && picked < info.indices.length;
            });
        }

        function toggleQuizSubsetSection(secKey, checked) {
            let info = quizSubsetSecMap[secKey];
            if(!info) return;
            info.indices.forEach(i => {
                if(checked) quizSubsetSelected.add(i);
                else quizSubsetSelected.delete(i);
            });
            saveQuizSubsetPrefs();
            syncQuizSubsetUI();
        }

        function toggleQuizSubsetQuestion(idx) {
            if(quizSubsetSelected.has(idx)) quizSubsetSelected.delete(idx);
            else quizSubsetSelected.add(idx);
            saveQuizSubsetPrefs();
            syncQuizSubsetUI();
        }

        function selectAllQuizSubset(all) {
            quizSubsetSelected.clear();
            if(all) {
                for(let i = 0; i < quizSubsetTotal; i++) quizSubsetSelected.add(i);
            }
            saveQuizSubsetPrefs();
            syncQuizSubsetUI();
        }

        function applyQuizSubsetRangeInput() {
            let inp = document.getElementById('quiz-subset-range-input');
            let txt = (inp ? inp.value : '').trim();
            if(!txt) { selectAllQuizSubset(true); return; }
            let nextSet = new Set();
            txt.split(/[,;.\s]+/).filter(Boolean).forEach(tok => {
                let m = tok.match(/^(\d+)\s*[-–]\s*(\d+)$/);
                if(m) {
                    let a = Math.max(1, parseInt(m[1], 10));
                    let b = Math.min(quizSubsetTotal, parseInt(m[2], 10));
                    if(a > b) { let tmp = a; a = b; b = tmp; }
                    for(let n = a; n <= b; n++) nextSet.add(n - 1);
                } else if(/^\d+$/.test(tok)) {
                    let n = parseInt(tok, 10);
                    if(n >= 1 && n <= quizSubsetTotal) nextSet.add(n - 1);
                }
            });
            if(nextSet.size === 0) {
                showToast('Không nhận diện được số câu hợp lệ (VD: 1-20, 25).', 'error');
                return;
            }
            quizSubsetSelected = nextSet;
            saveQuizSubsetPrefs();
            syncQuizSubsetUI();
            showToast(`Đã chọn ${nextSet.size}/${quizSubsetTotal} câu để luyện riêng.`);
        }

        function startQuiz() {
            if (!requireAuth()) return;
            let paneVisual = document.getElementById('editor-visual-pane');
            if(paneVisual && paneVisual.style.display !== 'none') {
                let vQuestions = getQuestionsFromVisualEditor();
                if(vQuestions.length > 0) {
                    document.getElementById('raw-questions-input').value = questionsToRawText(vQuestions);
                }
            }
            let rawText = document.getElementById('raw-questions-input').value;
            let currentSet = appData.sets[currentActiveSetId];
            currentSet.rawText = rawText;

            let unlim = document.getElementById('unlimited-time').checked;
            if(unlim) {
                currentSet.timeLimit = 0;
            } else {
                let h = parseInt(document.getElementById('timer-hours').value) || 0;
                let m = parseInt(document.getElementById('timer-mins').value) || 0;
                let sec = parseInt(document.getElementById('timer-secs').value) || 0;
                currentSet.timeLimit = h * 3600 + m * 60 + sec;
            }
            saveScoringInputs();
            if(DEFAULT_SETS[currentActiveSetId] && !areSetsEqual(currentSet, DEFAULT_SETS[currentActiveSetId])) {
                markBaseSetEdited(currentActiveSetId);
            }
            saveAppData();

            let rawQuestions = parseRawData(rawText);
            if(rawQuestions.length === 0) {
                alert("Không nhận diện được câu hỏi nào!");
                return;
            }

            let isSubsetPractice = false;
            let selectedRawQuestions = rawQuestions;
            if(quizSubsetTotal === rawQuestions.length && quizSubsetSelected.size < rawQuestions.length) {
                if(quizSubsetSelected.size === 0) {
                    showToast("Vui lòng chọn ít nhất 1 phần hoặc 1 câu hỏi để luyện tập!", "error");
                    return;
                }
                isSubsetPractice = true;
                selectedRawQuestions = rawQuestions.filter((_, i) => quizSubsetSelected.has(i));
            }

            let shuffleQ = document.getElementById('shuffle-q').checked;
            let shuffleCrossParts = !!(document.getElementById('shuffle-cross-parts') || {}).checked;
            let shuffleA = document.getElementById('shuffle-a').checked;
            quizInstantMode = !!(document.getElementById('instant-check-mode') || {}).checked;
            instantCheckedMap = {};

            let histKey = currentActiveSetId || 'single_default';
            let prevHist = loadShuffleHistory(histKey);
            let cloned = JSON.parse(JSON.stringify(selectedRawQuestions)).map((q, i) => ({ ...q, origQIndex: i, srcSetId: currentActiveSetId, srcSetName: currentSet.name }));
            if(shuffleQ) cloned = shuffleWithinSections(cloned, shuffleCrossParts);

            activeQuizQuestions = cloned.map(q => buildActiveQuestion(q, shuffleA, prevHist ? prevHist.ansPos : null));
            // Lưu dấu vết thứ tự vừa phát sinh để lượt sau tránh lặp lại
            let secSeen = [], ansPos = {};
            activeQuizQuestions.forEach(q => {
                let sk = String(q.section !== undefined ? q.section : 0);
                if(secSeen.indexOf(sk) === -1) secSeen.push(sk);
                if(q.qFingerprint && !q.isShortAnswer && Array.isArray(q.options)) {
                    if(q.isTrueFalse) ansPos[q.qFingerprint] = q.options.map(o => o.origIndex).join(',');
                    else ansPos[q.qFingerprint] = q.options.findIndex(o => !!o.correct);
                }
            });
            saveShuffleHistory(histKey, {
                secOrder: secSeen,
                firstQs: activeQuizQuestions.slice(0, 5).map(q => String(q.origQIndex)),
                ansPos: ansPos
            });

            let hdr = document.getElementById('quiz-header-title');
            if(hdr) {
                let suffix = [];
                if(isSubsetPractice) suffix.push(`Luyện riêng ${selectedRawQuestions.length}/${rawQuestions.length} câu`);
                if(quizInstantMode) suffix.push('Luyện tập tức thì');
                hdr.innerText = (currentSet.name || 'Làm Bài Thi') + (suffix.length ? ' · ' + suffix.join(' · ') : '');
            }
            lastQuizOrigin = 'single';
            quizMode = isSubsetPractice ? 'subset' : 'full'; quizActive = true; quizStartedAt = Date.now();
            resetQuizAnnotations(true);
            applyQuizBgPause(true);
            renderQuizUI();
            if(window.XboxGamepad && typeof window.XboxGamepad.shouldAutoOneQ === 'function' && window.XboxGamepad.shouldAutoOneQ()) {
                toggleFocusOneQuestionMode(true);
            }
            startTimer(quizInstantMode ? 0 : currentSet.timeLimit);
            saveSession();
        }

        function startRetryIncorrect() {
            if(lastQuizOrigin !== 'single' && incorrectQuestionSnapshots.length > 0) {
                instantCheckedMap = {};
                activeQuizQuestions = incorrectQuestionSnapshots.map(q => buildActiveQuestion(q, true));
                quizMode = 'retry'; quizActive = true; quizStartedAt = Date.now();
                let hdr = document.getElementById('quiz-header-title');
                if(hdr) hdr.innerText = `Ôn lại ${activeQuizQuestions.length} câu chưa đúng` + (quizInstantMode ? ' · Luyện tập tức thì' : '');
                resetQuizAnnotations(true);
                applyQuizBgPause(true);
                renderQuizUI();
                startTimer(0);
                saveSession();
                return;
            }

            if(incorrectQuestionIndices.length === 0) return;

            let sObj = appData.sets[currentActiveSetId] || {};
            let rawText = sObj.rawText || '';
            let rawQuestions = parseRawData(rawText);

            let retryQuestions = incorrectQuestionIndices.filter(i => rawQuestions[i]).map(i => ({ ...rawQuestions[i], origQIndex: i, srcSetId: currentActiveSetId, srcSetName: sObj.name }));
            if(retryQuestions.length === 0) return;

            instantCheckedMap = {};
            activeQuizQuestions = retryQuestions.map(q => buildActiveQuestion(q, true));

            let hdr = document.getElementById('quiz-header-title');
            if(hdr) hdr.innerText = `${sObj.name || 'Bộ đề'} · Ôn lại ${activeQuizQuestions.length} câu chưa đúng` + (quizInstantMode ? ' · Luyện tập tức thì' : '');
            quizMode = 'retry'; quizActive = true; quizStartedAt = Date.now();
            resetQuizAnnotations(true);
            applyQuizBgPause(true);
            renderQuizUI();
            startTimer(0);
            saveSession();
        }

        let activeQuizSectionTab = 'all';

        function switchQuizSectionTab(secTarget, shouldScroll = true) {
            hideSelectionPopovers();
            let gpKp = document.getElementById('gp-sa-keypad');
            if(gpKp && gpKp.style.display !== 'none' && window.XboxGamepad && typeof window.XboxGamepad.closeSaKeypad === 'function') {
                window.XboxGamepad.closeSaKeypad(false, { skipFocusTarget: true });
            }
            activeQuizSectionTab = (secTarget === 'all') ? 'all' : String(secTarget);
            let groups = document.querySelectorAll('#quiz-container .quiz-section-group');
            let firstVisibleQIdx = null;
            groups.forEach(g => {
                let gSec = g.getAttribute('data-sec-idx');
                let show = (activeQuizSectionTab === 'all' || gSec === activeQuizSectionTab);
                g.style.display = show ? '' : 'none';
                if(show && firstVisibleQIdx === null) {
                    let firstBox = g.querySelector('.question-box');
                    if(firstBox && firstBox.dataset.index !== undefined) firstVisibleQIdx = parseInt(firstBox.dataset.index, 10);
                }
            });
            let tabs = document.querySelectorAll('#quiz-part-tabs .quiz-part-tab');
            tabs.forEach(t => {
                let isAct = t.getAttribute('data-sec-idx') === activeQuizSectionTab;
                t.classList.toggle('active', isAct);
                if(isAct && shouldScroll) {
                    try { t.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' }); } catch(e) {}
                }
            });
            if(firstVisibleQIdx !== null) setCurrentFocusQuestion(firstVisibleQIdx);
            if(shouldScroll) {
                if(focusOneQuestionMode && firstVisibleQIdx !== null) {
                    requestAnimationFrame(() => focusAndScrollQuizQuestion(firstVisibleQIdx));
                } else {
                    let mainEl = document.getElementById('quiz-screen');
                    if(mainEl) mainEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }
            setTimeout(updateScrollNavButtons, 50);
        }

        function renderQuizUI() {
            let container = document.getElementById('quiz-container');
            let tabsBar = document.getElementById('quiz-part-tabs');
            currentNavGridFilter = 'all';
            document.querySelectorAll('#nav-filter-bar .nav-filter-btn').forEach(el => {
                el.classList.toggle('active', el.getAttribute('data-filter') === 'all');
            });

            let secGroups = [];
            let secIndexMap = {};
            activeQuizQuestions.forEach((q, qIndex) => {
                let sKey = q.section !== undefined ? q.section : 0;
                if(!(sKey in secIndexMap)) {
                    secIndexMap[sKey] = secGroups.length;
                    secGroups.push({ secIdx: sKey, title: q.sectionTitle || '', firstQ: q, items: [] });
                }
                secGroups[secIndexMap[sKey]].items.push({ q: q, qIndex: qIndex });
            });

            let hasMultiSecs = secGroups.length > 1;
            let hasAnyPassage = secGroups.some(g => g.firstQ && g.firstQ.sectionPassage);
            let splitBtn = document.getElementById('split-view-toggle-btn');
            if(splitBtn) splitBtn.style.display = hasAnyPassage ? 'inline-flex' : 'none';
            syncSplitViewState();

            let htmlAll = '';

            secGroups.forEach((grp, gIdx) => {
                let hasPassage = !!(grp.firstQ && grp.firstQ.sectionPassage);
                htmlAll += `<div class="quiz-section-group ${hasPassage ? 'has-passage' : ''}" id="quiz-sec-group-${grp.secIdx}" data-sec-idx="${grp.secIdx}">`;
                if(grp.title) {
                    htmlAll += `<div class="section-heading">${richText(formatSectionDisplayTitle(grp.title), getImagesForSet(grp.firstQ && grp.firstQ.srcSetId))}</div>`;
                }
                htmlAll += `<div class="quiz-sec-split-body">`;
                if(hasPassage) {
                    htmlAll += `<div class="quiz-sec-passage-col">${sectionPassageHtml(grp.firstQ, true, { quizZoneKey: `sec:${grp.secIdx}:passage`, secIdx: grp.secIdx })}</div>`;
                    htmlAll += `<div class="quiz-split-resizer" role="separator" aria-orientation="vertical" title="Kéo trái/phải để chỉnh độ rộng Đoạn văn và Câu hỏi"></div>`;
                }
                htmlAll += `<div class="quiz-sec-questions-col">`;

                grp.items.forEach(({ q, qIndex }) => {
                    let qImgs = getImagesForSet(q.srcSetId);
                    let showSrcBadge = ((quizMode === 'mixed' || lastQuizOrigin === 'mixed') && q.srcSetName);
                    let srcBadgeHtml = showSrcBadge
                        ? `<div class="q-source-badge"><span>${escapeHtml(q.srcSetName)}${q.sectionPassage && q.srcOrigNum ? ` • Đề gốc câu ${q.srcOrigNum}` : ''}</span></div>`
                        : '';
                    let html = `<div class="question-box" id="q_box_${qIndex}" data-index="${qIndex}">
                        ${srcBadgeHtml}
                        <div class="question-title-wrap">
                            <div class="question-title">Câu ${getQuestionDisplayNum(activeQuizQuestions, qIndex)}. <span class="q-title-hl-text" data-hl-zone="q:${qIndex}:title">${richText(q.title, qImgs)}</span></div>
                            <div class="q-title-actions">
                                <button type="button" class="q-tip-btn" id="q_tip_btn_${qIndex}" onclick="toggleQuestionTipDrawer(${qIndex})" title="Lưu ghi chú ghi nhớ cố định cho câu hỏi này">Ghi nhớ</button>
                                <button type="button" class="q-note-btn" id="q_note_btn_${qIndex}" onclick="toggleQuestionNoteDrawer(${qIndex})" title="Viết ghi chú cho câu hỏi này">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                                    <span>Note</span>
                                </button>
                                <button class="bookmark-btn" onclick="toggleBookmark(this, ${qIndex})" title="Đánh dấu câu cần xem lại">
                                    <svg viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                                </button>
                            </div>
                        </div>
                        ${(q.translation && q.translation.trim()) ? `<div class="q-trans-box" id="q_trans_${qIndex}" style="display:none;"><b>Dịch:</b> ${richText(q.translation.trim(), qImgs)}</div>` : ''}
                        <div class="q-tip-banner" id="q_tip_banner_${qIndex}" style="display:none;"></div>
                        <div class="q-tip-drawer" id="q_tip_drawer_${qIndex}" style="display:none;">
                            <textarea class="q-note-textarea" id="q_tip_input_${qIndex}" placeholder="Nhập ghi chú ghi nhớ cố định cho câu hỏi này (tự động hiển thị ở các lần ôn tập sau)..."></textarea>
                            <div class="q-note-drawer-foot">
                                <span>Lưu cố định theo câu hỏi</span>
                                <div style="display:flex; gap:6px;">
                                    <button type="button" class="pop-pen-mini-btn" onclick="clearQuestionTipFromQuiz(${qIndex})">Xóa ghi nhớ</button>
                                    <button type="button" class="pop-pen-mini-btn active" onclick="saveQuestionTipFromQuiz(${qIndex})">Lưu cố định</button>
                                </div>
                            </div>
                        </div>
                        <div class="q-note-drawer" id="q_note_drawer_${qIndex}" style="display:none;">
                            <textarea class="q-note-textarea" id="q_note_input_${qIndex}" placeholder="Viết ghi chú cho câu này (từ vựng, công thức, lý do chọn/loại)..." oninput="onQuestionNoteInput(${qIndex}, this.value)"></textarea>
                            <div class="q-note-drawer-foot">
                                <span>Tự động lưu cùng bài làm</span>
                                <div style="display:flex; gap:6px;">
                                    <button type="button" class="pop-pen-mini-btn" onclick="clearQuestionNote(${qIndex})">Xóa note</button>
                                    <button type="button" class="pop-pen-mini-btn active" onclick="toggleQuestionNoteDrawer(${qIndex}, false)">Xong</button>
                                </div>
                            </div>
                        </div>`;

                    if(q.isShortAnswer) {
                        if(quizInstantMode) {
                            html += `<div class="sa-wrap">
                                <label class="sa-label" for="sa_${qIndex}">Câu trả lời của bạn:</label>
                                <div class="sa-check-row">
                                    <input type="text" class="sa-input" id="sa_${qIndex}" name="sa_${qIndex}" placeholder="Nhập đáp án rồi nhấn Kiểm tra..." autocomplete="off" autocapitalize="off" spellcheck="false" oninput="saveDraftAndCheckProgress(${qIndex})" onkeydown="if(event.key==='Enter'){event.preventDefault();checkInstantShortAnswer(${qIndex});}">
                                    <button type="button" class="sa-kbd-trigger-btn" title="Mở bàn phím ảo" onclick="window.XboxGamepad && window.XboxGamepad.openSaKeypad(document.getElementById('sa_${qIndex}'))">⌨️</button>
                                    <button type="button" class="btn btn-pass sa-check-btn" id="sa_check_btn_${qIndex}" onclick="checkInstantShortAnswer(${qIndex})">Kiểm tra</button>
                                </div>
                            </div>`;
                        } else {
                            html += `<div class="sa-wrap">
                                <label class="sa-label" for="sa_${qIndex}">Câu trả lời của bạn:</label>
                                <div class="sa-check-row">
                                    <input type="text" class="sa-input" id="sa_${qIndex}" name="sa_${qIndex}" placeholder="Nhập đáp án (số hoặc biểu thức)..." autocomplete="off" autocapitalize="off" spellcheck="false" oninput="saveDraftAndCheckProgress(${qIndex})" onkeydown="if(event.key==='Enter'){event.preventDefault();if(focusOneQuestionMode&&document.getElementById('focus-auto-next-cb')?.checked)stepFocusOneQuestion(1);}">
                                    <button type="button" class="sa-kbd-trigger-btn" title="Mở bàn phím ảo" onclick="window.XboxGamepad && window.XboxGamepad.openSaKeypad(document.getElementById('sa_${qIndex}'))">⌨️</button>
                                </div>
                            </div>`;
                        }
                    } else if(q.isTrueFalse) {
                        html += `<div class="tf-container">
                            <div class="tf-header-row">
                                <div class="tf-header-text">Ý khẳng định</div>
                                <div class="tf-header-col">Đúng</div>
                                <div class="tf-header-col">Sai</div>
                            </div>`;

                        q.options.forEach((opt, oIndex) => {
                            let cleanText = opt.text.replace(/^[*][a-ea-e][\.\)]\s*/i, '').replace(/^[a-ea-e][\.\)]\s*/i, '');
                            let letter = String.fromCharCode(97 + oIndex);

                            html += `
                                <div class="tf-item-row" id="tf_row_${qIndex}_${oIndex}">
                                    <div class="tf-item-text"><b>${letter}.</b> <span class="tf-hl-text" data-hl-zone="q:${qIndex}:tf:${oIndex}">${richText(cleanText, qImgs)}</span></div>
                                    <div class="tf-box-choice">
                                        <label class="tf-square-btn">
                                            <input type="radio" name="tf_${qIndex}_${oIndex}" value="true" onchange="saveDraftAndCheckProgress(${qIndex}, ${oIndex})">
                                            <span class="tf-check-mark"><svg viewBox="0 0 24 24" fill="none"><polyline points="20 6 9 17 4 12"/></svg></span>
                                        </label>
                                    </div>
                                    <div class="tf-box-choice">
                                        <label class="tf-square-btn">
                                            <input type="radio" name="tf_${qIndex}_${oIndex}" value="false" onchange="saveDraftAndCheckProgress(${qIndex}, ${oIndex})">
                                            <span class="tf-check-mark tf-cross-mark"><svg viewBox="0 0 24 24" fill="none"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></span>
                                        </label>
                                    </div>
                                </div>
                            `;
                        });
                        html += `</div>`;
                    } else {
                        q.options.forEach((opt, oIndex) => {
                            let labelLetter = String.fromCharCode(65 + oIndex);
                            let cleanText = opt.text.replace(/^[A-Da-d][\.\)]\s*/, '');
                            let optTransHtml = (opt.trans && opt.trans.trim()) ? `<span class="opt-trans"> — ${richText(opt.trans.trim(), qImgs)}</span>` : '';

                            html += `<label class="option-item">
                                <input type="radio" name="question_${qIndex}" value="${oIndex}" onchange="saveDraftAndCheckProgress(${qIndex})">
                                <b>${labelLetter}.</b>&nbsp;<span class="opt-hl-text" data-hl-zone="q:${qIndex}:opt:${oIndex}">${richText(cleanText, qImgs)}</span>${optTransHtml}
                            </label>`;
                        });
                    }

                    html += `<div id="q_instant_fb_${qIndex}" class="q-instant-feedback" style="display:none;"></div></div>`;
                    htmlAll += html;
                });

                if(hasMultiSecs) {
                    let prevTitle = gIdx > 0 ? getSectionTabShortLabel(secGroups[gIdx - 1].title, activeQuizQuestions, secGroups[gIdx - 1].secIdx) : '';
                    let nextTitle = gIdx < secGroups.length - 1 ? getSectionTabShortLabel(secGroups[gIdx + 1].title, activeQuizQuestions, secGroups[gIdx + 1].secIdx) : '';
                    let prevBtn = gIdx > 0
                        ? `<button type="button" class="btn btn-secondary quiz-part-prev-btn" style="padding:8px 14px; font-size:13px;" title="Chuyển sang: ${escapeHtml(prevTitle)}" onclick="switchQuizSectionTab('${secGroups[gIdx - 1].secIdx}', true)">← Phần trước</button>`
                        : `<span></span>`;
                    let nextBtn = gIdx < secGroups.length - 1
                        ? `<button type="button" class="btn quiz-part-next-btn" style="padding:8px 16px; font-size:13px;" title="Chuyển sang: ${escapeHtml(nextTitle)}" onclick="switchQuizSectionTab('${secGroups[gIdx + 1].secIdx}', true)">Phần tiếp theo →</button>`
                        : `<span></span>`;
                    htmlAll += `<div class="quiz-part-footer-nav">${prevBtn}${nextBtn}</div>`;
                }
                htmlAll += `</div></div></div>`;
            });

            container.innerHTML = htmlAll;
            activeQuizQuestions.forEach((_, idx) => refreshQuizTipDisplay(idx));

            let partToggleBtn = document.getElementById('quiz-part-tabs-toggle-btn');
            if(partToggleBtn) partToggleBtn.style.display = hasMultiSecs ? 'inline-flex' : 'none';
            if(typeof syncQuizTopBarToggles === 'function') syncQuizTopBarToggles(hasMultiSecs);

            if(tabsBar) {
                if(hasMultiSecs) {
                    tabsBar.innerHTML = '';
                    secGroups.forEach(grp => {
                        let btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = 'quiz-part-tab';
                        btn.setAttribute('data-sec-idx', String(grp.secIdx));
                        let baseLabel = getSectionTabShortLabel(grp.title, activeQuizQuestions, grp.secIdx);
                        btn.innerHTML = `<span>${escapeHtml(baseLabel)}</span> <span class="part-tab-prog" id="part_tab_prog_${grp.secIdx}">(0/${grp.items.length})</span>`;
                        btn.title = String(grp.title || '').replace(/^\s*\[\s*\d+\s*-\s*\d+\s*\]\s*/, '');
                        btn.onclick = () => switchQuizSectionTab(grp.secIdx, true);
                        tabsBar.appendChild(btn);
                    });
                    let allBtn = document.createElement('button');
                    allBtn.type = 'button';
                    allBtn.className = 'quiz-part-tab quiz-part-all';
                    allBtn.setAttribute('data-sec-idx', 'all');
                    allBtn.innerText = 'Xem tất cả';
                    allBtn.onclick = () => switchQuizSectionTab('all', true);
                    tabsBar.appendChild(allBtn);
                    tabsBar.style.display = isQuizPartTabsOpen() ? 'flex' : 'none';
                } else {
                    tabsBar.innerHTML = '';
                    tabsBar.style.display = 'none';
                }
            }

            let hasRangeTabs = secGroups.some(g => /^\s*\[\s*\d+\s*-\s*\d+\s*\]/.test(g.title || ''));
            let defaultTab = (hasMultiSecs && hasRangeTabs && quizMode !== 'retry' && quizMode !== 'mixed' && lastQuizOrigin !== 'mixed') ? secGroups[0].secIdx : 'all';
            switchQuizSectionTab(defaultTab, false);

            buildQuestionNavGrid();
            setupQuizFocusObserver();
            syncFocusOneQuestionUI();
            syncMobilePassageFab();
            if(!window.__mobileSwipeBound) {
                window.__mobileSwipeBound = true;
                let sx = 0, sy = 0;
                let qc = document.getElementById('quiz-container');
                if(qc) {
                    qc.addEventListener('change', function(ev) {
                        if(!focusOneQuestionMode) return;
                        let autoCb = document.getElementById('focus-auto-next-cb');
                        if(!(autoCb && autoCb.checked)) return;
                        let inp = ev.target;
                        if(!inp || inp.type !== 'radio') return;
                        let nm = String(inp.name || '');
                        if(nm.startsWith('question_')) {
                            let qIdx = parseInt(nm.replace('question_', ''), 10);
                            let qObj = activeQuizQuestions && activeQuizQuestions[qIdx];
                            let optIdx = parseInt(inp.value, 10);
                            if(qObj && Array.isArray(qObj.options) && qObj.options[optIdx]) {
                                let qBox = document.getElementById('q_box_' + qIdx);
                                if(qBox) {
                                    qBox.querySelectorAll('.option-item').forEach(el => el.classList.remove('focus-flash-correct', 'focus-flash-wrong', 'focus-flash-correct-hint'));
                                }
                                let delayMs = 180;
                                if(quizInstantMode) {
                                    let isRight = !!qObj.options[optIdx].correct;
                                    if(qBox) {
                                        let pickedLabel = inp.closest('.option-item');
                                        if(isRight) {
                                            if(pickedLabel) pickedLabel.classList.add('focus-flash-correct');
                                        } else {
                                            if(pickedLabel) pickedLabel.classList.add('focus-flash-wrong');
                                            let rightIdx = qObj.options.findIndex(o => !!o.correct);
                                            if(rightIdx >= 0) {
                                                let rightInp = qBox.querySelector(`input[name="question_${qIdx}"][value="${rightIdx}"]`);
                                                let rightLbl = rightInp ? rightInp.closest('.option-item') : null;
                                                if(rightLbl) rightLbl.classList.add('focus-flash-correct-hint');
                                            }
                                        }
                                    }
                                    delayMs = isRight ? 200 : 600;
                                }
                                clearFocusAdvanceTimer();
                                window.__focusAdvanceTimer = setTimeout(() => {
                                    if(focusOneQuestionMode && activeQuizFocusIdx < activeQuizQuestions.length - 1) stepFocusOneQuestion(1);
                                }, delayMs);
                            }
                        } else if(nm.startsWith('tf_')) {
                            let mTf = nm.match(/^tf_(\d+)_(\d+)$/);
                            if(!mTf) return;
                            let qIdx = parseInt(mTf[1], 10);
                            let qObj = activeQuizQuestions && activeQuizQuestions[qIdx];
                            let qBox = document.getElementById('q_box_' + qIdx);
                            if(!qObj || !qBox || !Array.isArray(qObj.options)) return;
                            let done = 0, ok = 0;
                            qObj.options.forEach((o, oi) => {
                                let r = qBox.querySelector(`input[name="tf_${qIdx}_${oi}"]:checked`);
                                if(r) { done++; if(quizInstantMode && r.value === (o.correct ? 'true' : 'false')) ok++; }
                            });
                            if(done === qObj.options.length && done > 0) {
                                clearFocusAdvanceTimer();
                                let tfDelayMs = quizInstantMode ? (ok === done ? 250 : 600) : 200;
                                window.__focusAdvanceTimer = setTimeout(() => {
                                    if(focusOneQuestionMode && activeQuizFocusIdx < activeQuizQuestions.length - 1) stepFocusOneQuestion(1);
                                }, tfDelayMs);
                            }
                        }
                    });
                    qc.addEventListener('touchstart', function(e) {
                        if(!e.touches || e.touches.length !== 1) return;
                        sx = e.touches[0].clientX; sy = e.touches[0].clientY;
                    }, { passive: true });
                    qc.addEventListener('touchend', function(e) {
                        if(!e.changedTouches || e.changedTouches.length !== 1) return;
                        let dx = e.changedTouches[0].clientX - sx;
                        let dy = e.changedTouches[0].clientY - sy;
                        if(Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 1.8) {
                            if(focusOneQuestionMode) stepFocusOneQuestion(dx < 0 ? 1 : -1);
                            else stepQuizSectionTab(dx < 0 ? 1 : -1, false);
                        }
                    }, { passive: true });
                }
                let fc = document.getElementById('flashcard-screen');
                if(fc) {
                    let fx = 0, fy = 0;
                    fc.addEventListener('touchstart', function(e) {
                        if(!e.touches || e.touches.length !== 1) return;
                        fx = e.touches[0].clientX; fy = e.touches[0].clientY;
                    }, { passive: true });
                    fc.addEventListener('touchend', function(e) {
                        if(!e.changedTouches || e.changedTouches.length !== 1) return;
                        let dx = e.changedTouches[0].clientX - fx;
                        let dy = e.changedTouches[0].clientY - fy;
                        if(Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.7) {
                            if(dx < 0 && typeof nextFlashcard === 'function') nextFlashcard();
                            else if(dx > 0 && typeof prevFlashcard === 'function') prevFlashcard();
                        }
                    }, { passive: true });
                }
            }

            let sb = document.getElementById('submit-btn');
            if(sb) sb.style.display = 'inline-flex';

            let badge = document.getElementById('grid-count-badge');
            if(badge) badge.innerText = `${activeQuizQuestions.length} câu`;

            document.getElementById('manage-screen').style.display = 'none';
            document.getElementById('setup-screen').style.display = 'none';
            let fc = document.getElementById('flashcard-screen'); if(fc) fc.style.display = 'none';
            let fm = document.getElementById('formula-screen'); if(fm) fm.style.display = 'none';
            document.body.classList.remove('fm-hide-scroll-fab');
            if(window.XboxGamepad && typeof window.XboxGamepad.cleanupFormula10ft === 'function') window.XboxGamepad.cleanupFormula10ft();
            document.getElementById('quiz-screen').style.display = 'block';
            document.getElementById('result-screen').style.display = 'none';
            document.body.classList.add('quiz-screen-mobile');
            if(typeof closeMobileQuizPanels === 'function') closeMobileQuizPanels(false);

            typesetMath(container);
            setTimeout(updateScrollNavButtons, 50);
        }

        function closeMobileQuizPanels(leaveQuiz) {
            document.body.classList.remove('mobile-nav-open', 'mobile-marker-open');
            if(leaveQuiz) document.body.classList.remove('quiz-screen-mobile');
            let navBtn = document.getElementById('mobile-dock-nav-btn');
            let mkBtn = document.getElementById('mobile-dock-marker-btn');
            if(navBtn) navBtn.classList.remove('is-active');
            if(mkBtn) mkBtn.classList.remove('is-active');
        }

        function toggleMobileNavDrawer(forceVal) {
            let open = (typeof forceVal === 'boolean') ? forceVal : !document.body.classList.contains('mobile-nav-open');
            if(open) document.body.classList.remove('mobile-marker-open');
            document.body.classList.toggle('mobile-nav-open', open);
            let navBtn = document.getElementById('mobile-dock-nav-btn');
            let mkBtn = document.getElementById('mobile-dock-marker-btn');
            if(navBtn) navBtn.classList.toggle('is-active', open);
            if(mkBtn) mkBtn.classList.toggle('is-active', document.body.classList.contains('mobile-marker-open'));
        }

        function toggleMobileMarkerBar(forceVal) {
            let open = (typeof forceVal === 'boolean') ? forceVal : !document.body.classList.contains('mobile-marker-open');
            if(open) document.body.classList.remove('mobile-nav-open');
            document.body.classList.toggle('mobile-marker-open', open);
            let navBtn = document.getElementById('mobile-dock-nav-btn');
            let mkBtn = document.getElementById('mobile-dock-marker-btn');
            if(mkBtn) mkBtn.classList.toggle('is-active', open);
            if(navBtn) navBtn.classList.toggle('is-active', document.body.classList.contains('mobile-nav-open'));
        }

        function confirmSubmitFromMobile() {
            let total = activeQuizQuestions.length;
            let answered = document.querySelectorAll('#question-nav-grid .nav-btn.answered').length;
            let missing = Math.max(0, total - answered);
            if(missing > 0) {
                askAppConfirm(`Bạn còn ${missing}/${total} câu chưa trả lời. Xác nhận nộp bài thi?`, () => submitQuiz());
                return;
            }
            submitQuiz();
        }

        function toggleMobileNavGrid() {
            if(window.innerWidth < 900) {
                toggleMobileNavDrawer(false);
                return;
            }
            let g = document.getElementById('question-nav-grid');
            let icon = document.getElementById('grid-toggle-icon');
            if(!g) return;
            g.classList.toggle('collapsed');
            if(icon) {
                icon.style.transform = g.classList.contains('collapsed') ? 'rotate(-90deg)' : 'rotate(0deg)';
            }
        }

        function buildQuestionNavGrid() {
            let gridContainer = document.getElementById('question-nav-grid');
            if(!gridContainer) return;
            let frag = document.createDocumentFragment();

            activeQuizQuestions.forEach((q, idx) => {
                if(isNewSection(activeQuizQuestions, idx)) {
                    let lbl = document.createElement('div');
                    lbl.className = 'nav-section-label';
                    let rawTitle = String(q.sectionTitle).replace(/\[img:[^\]]*\]/gi, '').trim();
                    let rm = rawTitle.match(/^\s*\[\s*(\d+\s*-\s*\d+)\s*\]/);
                    lbl.innerText = rm ? ('Phần ' + rm[1].replace(/\s+/g, '')) : rawTitle;
                    frag.appendChild(lbl);
                }
                let btn = document.createElement('button');
                btn.className = 'nav-btn';
                btn.id = `nav_btn_${idx}`;
                btn.innerText = getQuestionDisplayNum(activeQuizQuestions, idx);
                btn.onclick = () => focusAndScrollQuizQuestion(idx);
                frag.appendChild(btn);
            });

            let emptyMsg = document.createElement('div');
            emptyMsg.id = 'nav-grid-empty';
            emptyMsg.className = 'nav-grid-empty';
            emptyMsg.style.display = 'none';
            emptyMsg.innerText = 'Không có câu hỏi phù hợp bộ lọc.';
            frag.appendChild(emptyMsg);

            gridContainer.innerHTML = '';
            gridContainer.appendChild(frag);
            updateNavGridProgress();
        }

        function saveDraftAndCheckProgress(qIndex, tfSubIdx, skipInstant) {
            if(quizInstantMode && !skipInstant && qIndex !== undefined) {
                evaluateInstantQuestion(qIndex, tfSubIdx);
            }
            saveSession();
            updateNavGridProgress();
        }

        function buildInstantExplainAndTipHtml(q, qIndex) {
            let transEl = document.getElementById(`q_trans_${qIndex}`);
            if(transEl) transEl.style.display = 'block';
            let qBoxEl = document.getElementById(`q_box_${qIndex}`);
            if(qBoxEl) qBoxEl.classList.add('has-trans-revealed');
            let qImgs = getImagesForSet(q.srcSetId);
            let html = '';
            if(q.explanation && q.explanation.trim()) {
                html += `<div class="q-explain-box"><b>Giải thích đáp án:</b> ${richText(q.explanation.trim(), qImgs)}</div>`;
            }
            html += `<div style="margin-top:6px;"><button type="button" class="pop-pen-mini-btn" onclick="toggleQuestionTipDrawer(${qIndex}, true)">Lưu ghi nhớ cố định cho câu này</button></div>`;
            return html;
        }

        function evaluateInstantQuestion(qIndex, tfSubIdx) {
            let q = activeQuizQuestions[qIndex];
            let box = document.getElementById(`q_box_${qIndex}`);
            let fb = document.getElementById(`q_instant_fb_${qIndex}`);
            if(!q || !box || !fb || q.isShortAnswer) return;

            if(q.isTrueFalse) {
                if(!Array.isArray(q.options) || q.options.length === 0) return;
                let entries = q.options.map((opt, oIdx) => {
                    let radios = Array.from(box.querySelectorAll(`input[name="tf_${qIndex}_${oIdx}"]`));
                    let sel = radios.find(r => r.checked);
                    return { opt, oIdx, radios, sel };
                });
                if(entries.some(e => !e.sel)) return;
                let correctRows = 0;
                entries.forEach(({ opt, oIdx, radios, sel }) => {
                    let isSubOk = (sel.value === (opt.correct ? 'true' : 'false'));
                    if(isSubOk) correctRows++;
                    let row = document.getElementById(`tf_row_${qIndex}_${oIdx}`);
                    if(row) {
                        row.classList.toggle('is-instant-correct', isSubOk);
                        row.classList.toggle('is-instant-wrong', !isSubOk);
                    }
                    radios.forEach(r => r.disabled = true);
                });
                let isAllOk = (correctRows === q.options.length);
                fb.className = 'q-instant-feedback ' + (isAllOk ? 'is-correct' : 'is-wrong');
                fb.innerHTML = `<div><b>${isAllOk ? 'Chính xác hoàn toàn' : 'Chưa đúng hoàn toàn'}</b> — Đúng <b>${correctRows}/${q.options.length}</b> ý.</div>${buildInstantExplainAndTipHtml(q, qIndex)}`;
                fb.style.display = 'block';
                instantCheckedMap[qIndex] = { checked: true, isFull: isAllOk };
                typesetMath(fb);
                return;
            }

            let radios = Array.from(box.querySelectorAll(`input[name="question_${qIndex}"]`));
            let sel = radios.find(r => r.checked);
            if(!sel) return;
            let selVal = parseInt(sel.value, 10);
            let isRight = !!(q.options[selVal] && q.options[selVal].correct);
            radios.forEach(r => r.disabled = true);
            let labels = box.querySelectorAll('label.option-item');
            let correctLabel = '';
            q.options.forEach((opt, oi) => {
                if(opt.correct) correctLabel = String.fromCharCode(65 + oi);
                if(labels[oi]) {
                    labels[oi].classList.toggle('is-instant-correct', !!opt.correct);
                    labels[oi].classList.toggle('is-instant-wrong', oi === selVal && !opt.correct);
                }
            });
            fb.className = 'q-instant-feedback ' + (isRight ? 'is-correct' : 'is-wrong');
            fb.innerHTML = `<div>${isRight ? '<b>Chính xác.</b> Bạn đã chọn đúng đáp án ' + correctLabel + '.' : '<b>Chưa chính xác.</b> Đáp án đúng là <b>' + correctLabel + '</b>.'}</div>${buildInstantExplainAndTipHtml(q, qIndex)}`;
            fb.style.display = 'block';
            instantCheckedMap[qIndex] = { checked: true, isFull: isRight };
            typesetMath(fb);
        }

        function checkInstantShortAnswer(qIndex, opts) {
            let silent = !!(opts && opts.silent);
            let q = activeQuizQuestions[qIndex];
            let inp = document.getElementById(`sa_${qIndex}`);
            let btn = document.getElementById(`sa_check_btn_${qIndex}`);
            let fb = document.getElementById(`q_instant_fb_${qIndex}`);
            if(!q || !inp || !fb) return;
            let val = inp.value.trim();
            if(!val) {
                if(!silent) {
                    showToast('Vui lòng nhập đáp án trước khi kiểm tra.');
                    inp.focus();
                }
                return;
            }
            let isRight = checkShortAnswer(val, q.answers);
            inp.disabled = true;
            if(btn) btn.disabled = true;
            fb.className = 'q-instant-feedback ' + (isRight ? 'is-correct' : 'is-wrong');
            fb.innerHTML = `<div>${isRight ? '<b>Chính xác.</b>' : `<b>Chưa chính xác.</b> Đáp án chuẩn: <b>${(q.answers || []).map(a => escapeHtml(a)).join(' hoặc ')}</b>`}</div>${buildInstantExplainAndTipHtml(q, qIndex)}`;
            fb.style.display = 'block';
            instantCheckedMap[qIndex] = { checked: true, isFull: isRight };
            typesetMath(fb);
            if(!silent) {
                saveDraftAndCheckProgress(qIndex, null, true);
                if(focusOneQuestionMode && activeQuizFocusIdx < activeQuizQuestions.length - 1) {
                    let autoCb = document.getElementById('focus-auto-next-cb');
                    if(autoCb && autoCb.checked) {
                        clearFocusAdvanceTimer();
                        window.__focusAdvanceTimer = setTimeout(() => {
                            if(focusOneQuestionMode && activeQuizFocusIdx < activeQuizQuestions.length - 1) stepFocusOneQuestion(1);
                        }, isRight ? 250 : 600);
                    }
                }
            }
        }

        function restoreInstantCheckedStates() {
            if(!quizInstantMode) return;
            activeQuizQuestions.forEach((q, idx) => {
                if(!instantCheckedMap || !instantCheckedMap[idx] || !instantCheckedMap[idx].checked) {
                    if(q.isTrueFalse) evaluateInstantQuestion(idx);
                    return;
                }
                if(q.isShortAnswer) {
                    let inp = document.getElementById(`sa_${idx}`);
                    if(inp && inp.value.trim()) checkInstantShortAnswer(idx, { silent: true });
                } else {
                    evaluateInstantQuestion(idx);
                }
            });
        }

        function collectAnswers() {
            let answers = {};
            activeQuizQuestions.forEach((q, qIdx) => {
                if(q.isShortAnswer) {
                    let el = document.querySelector(`input[name="sa_${qIdx}"]`);
                    if(el && el.value.trim() !== '') answers[qIdx] = el.value;
                } else if(q.isTrueFalse) {
                    let tf = {};
                    q.options.forEach((o, oIdx) => {
                        let r = document.querySelector(`input[name="tf_${qIdx}_${oIdx}"]:checked`);
                        if(r) tf[oIdx] = r.value;
                    });
                    if(Object.keys(tf).length) answers[qIdx] = tf;
                } else {
                    let r = document.querySelector(`input[name="question_${qIdx}"]:checked`);
                    if(r) answers[qIdx] = r.value;
                }
            });
            return answers;
        }
        function collectBookmarks() {
            let marks = [];
            activeQuizQuestions.forEach((q, qIdx) => {
                let btn = document.querySelector(`#q_box_${qIdx} .bookmark-btn`);
                if(btn && btn.classList.contains('active')) marks.push(qIdx);
            });
            return marks;
        }
        function restoreAnswers(answers, bookmarks) {
            if(bookmarks && Array.isArray(bookmarks)) {
                bookmarks.forEach(idx => {
                    let btn = document.querySelector(`#q_box_${idx} .bookmark-btn`);
                    if(btn) btn.classList.add('active');
                });
            }
            if(!answers) return;
            activeQuizQuestions.forEach((q, qIdx) => {
                let a = answers[qIdx];
                if(a === undefined || a === null) return;
                if(q.isShortAnswer) {
                    let el = document.querySelector(`input[name="sa_${qIdx}"]`);
                    if(el) el.value = a;
                } else if(q.isTrueFalse) {
                    Object.keys(a).forEach(oIdx => {
                        let r = document.querySelector(`input[name="tf_${qIdx}_${oIdx}"][value="${a[oIdx]}"]`);
                        if(r) r.checked = true;
                    });
                } else {
                    let r = document.querySelector(`input[name="question_${qIdx}"][value="${a}"]`);
                    if(r) r.checked = true;
                }
            });
        }
        function saveSession() {
            if(!quizActive) return;
            try {
                let hdr = document.getElementById('quiz-header-title');
                localStorage.setItem(getScopedStorageKey(SESSION_KEY), JSON.stringify({
                    setId: currentActiveSetId,
                    isMixed: (lastQuizOrigin === 'mixed'),
                    quizOrigin: lastQuizOrigin,
                    mixedConfig: lastMixedConfig,
                    weakConfig: lastWeakConfig,
                    instantMode: quizInstantMode,
                    instantCheckedMap: instantCheckedMap,
                    mixedTitle: hdr ? hdr.innerText : 'Kiểm Tra Tổng Hợp',
                    mode: quizMode, startedAt: quizStartedAt, endTime: quizEndTime,
                    questions: activeQuizQuestions, answers: collectAnswers(), bookmarks: collectBookmarks(),
                    annotations: quizAnnotations, savedAt: Date.now()
                }));
                try { sessionStorage.setItem('azota_quiz_was_active', '1'); } catch(e) {}
            } catch(e) {}
        }
        function clearSession() {
            quizActive = false;
            localStorage.removeItem(getScopedStorageKey(SESSION_KEY));
            try { sessionStorage.removeItem('azota_quiz_was_active'); } catch(e) {}
        }
        function getSavedSession() {
            try {
                let sess = JSON.parse(readScopedStorage(SESSION_KEY));
                let originOk = sess && (sess.isMixed || sess.quizOrigin === 'weak' || (sess.setId && appData.sets[sess.setId]));
                if(sess && Array.isArray(sess.questions) && sess.questions.length && originOk) return sess;
            } catch(e) {}
            return null;
        }
        function renderResumeBanner() {
            let box = document.getElementById('resume-banner');
            if(!box) return;
            let sess = getSavedSession();
            if(!sess) { box.style.display = 'none'; box.innerHTML = ''; return; }
            let answered = sess.questions.filter((q, i) => {
                let a = (sess.answers || {})[i];
                if(a === undefined || a === null) return false;
                return q.isTrueFalse ? Object.keys(a).length === q.options.length : true;
            }).length;
            let timeText = 'không giới hạn thời gian';
            if(sess.endTime) {
                let left = (sess.endTime - Date.now()) / 1000;
                timeText = left > 0 ? `còn lại <b>${fmtClock(left)}</b>` : '<b style="color:#ef4444;">đã hết giờ</b>';
            }
            let deckName = (sess.isMixed || sess.quizOrigin === 'weak')
                ? (sess.mixedTitle || 'Bài ôn tập đang làm')
                : (appData.sets[sess.setId] ? appData.sets[sess.setId].name : 'Bộ đề');
            box.innerHTML = `
                <div style="font-weight:700; margin-bottom:6px; display:flex; align-items:center; gap:6px;">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    Bạn có bài thi đang làm dở
                </div>
                <div style="margin-bottom:12px;">Đề: <b>${escapeHtml(deckName)}</b> — đã làm <b>${answered}/${sess.questions.length}</b> câu (${timeText}).</div>
                <div style="display:flex; gap:10px; flex-wrap:wrap;">
                    <button class="btn btn-pass" style="flex:1;" onclick="resumeQuiz()">Tiếp tục làm bài</button>
                    <button class="btn btn-fail" style="flex:1;" onclick="discardSession()">Hủy bài này</button>
                </div>`;
            box.style.display = 'block';
        }
        function resumeQuiz() {
            if (typeof requireAuth === 'function' && !requireAuth()) return;
            let sess = getSavedSession();
            if(!sess) { renderResumeBanner(); return; }
            let origin = sess.quizOrigin || (sess.isMixed ? 'mixed' : 'single');
            if(origin === 'mixed' || (origin === 'weak' && !sess.setId)) {
                currentActiveSetId = null;
                lastQuizOrigin = origin;
                lastMixedConfig = sess.mixedConfig || null;
                lastWeakConfig = sess.weakConfig || null;
                let hdr = document.getElementById('quiz-header-title');
                if(hdr) hdr.innerText = sess.mixedTitle || 'Bài ôn tập';
            } else {
                if (!openSet(sess.setId)) return;
                lastQuizOrigin = origin;
                lastWeakConfig = sess.weakConfig || null;
                let hdr = document.getElementById('quiz-header-title');
                if(hdr && appData.sets[sess.setId]) hdr.innerText = sess.mixedTitle || appData.sets[sess.setId].name || 'Làm Bài Thi';
            }
            quizInstantMode = !!sess.instantMode;
            instantCheckedMap = sess.instantCheckedMap || {};
            activeQuizQuestions = sess.questions;
            quizMode = sess.mode || 'full'; quizActive = true; quizStartedAt = sess.startedAt || Date.now();
            resetQuizAnnotations(true);
            applyQuizBgPause(true);
            renderQuizUI();
            restoreAnswers(sess.answers, sess.bookmarks);
            restoreInstantCheckedStates();
            let qCont = document.getElementById('quiz-container');
            let mjPromise = (typeof typesetMath === 'function') ? typesetMath(qCont) : null;
            if(mjPromise && typeof mjPromise.then === 'function') {
                mjPromise.then(() => { restoreAnnotationsInQuizDOM(sess.annotations); }).catch(() => { restoreAnnotationsInQuizDOM(sess.annotations); });
            } else {
                restoreAnnotationsInQuizDOM(sess.annotations);
            }
            updateNavGridProgress();
            if(sess.endTime) startTimer(0, sess.endTime); else startTimer(0);
            saveSession();
        }
        function discardSession() {
            askAppConfirm('Bỏ bài thi đang làm dở? Bài làm sẽ bị xóa.', () => {
                clearSession();
                renderResumeBanner();
            });
        }
        function exitQuiz() {
            askAppConfirm('Thoát bài thi? Bài đang làm sẽ bị hủy.', () => {
                quizActive = false;
                if(typeof clearFocusAdvanceTimer === 'function') clearFocusAdvanceTimer();
                if(typeof hideSelectionPopovers === 'function') hideSelectionPopovers();
                document.body.classList.remove('quiz-focus-submittable');
                if(timerInterval) { clearInterval(timerInterval); timerInterval = null; }
                clearSession();
                resetQuizAnnotations(true);
                applyQuizBgPause(false);
                disconnectQuizFocusObserver();
                if((lastQuizOrigin === 'single' || lastQuizOrigin === 'weak') && currentActiveSetId) backToSetup();
                else backToManager();
            });
        }

        function updateNavGridProgress() {
            let answeredCount = 0;
            activeQuizQuestions.forEach((q, idx) => {
                let isAnswered = false;

                if(q.isShortAnswer) {
                    let el = document.querySelector(`input[name="sa_${idx}"]`);
                    isAnswered = !!(el && el.value.trim() !== '');
                } else if(q.isTrueFalse) {
                    let countChosen = 0;
                    q.options.forEach((opt, oIdx) => {
                        let checked = document.querySelector(`input[name="tf_${idx}_${oIdx}"]:checked`);
                        let anyInput = checked || document.querySelector(`input[name="tf_${idx}_${oIdx}"]`);
                        let row = anyInput ? anyInput.closest('.tf-item-row') : null;
                        if(row) {
                            row.classList.toggle('tf-chosen-true', !!(checked && checked.value === 'true'));
                            row.classList.toggle('tf-chosen-false', !!(checked && checked.value === 'false'));
                        }
                        if(checked) countChosen++;
                    });
                    isAnswered = (countChosen === q.options.length);
                } else {
                    isAnswered = !!document.querySelector(`input[name="question_${idx}"]:checked`);
                }

                let navBtn = document.getElementById(`nav_btn_${idx}`);
                if(navBtn) {
                    if(isAnswered) {
                        navBtn.classList.add('answered');
                        answeredCount++;
                    } else {
                        navBtn.classList.remove('answered');
                    }
                    if(quizInstantMode && instantCheckedMap && instantCheckedMap[idx] && instantCheckedMap[idx].checked) {
                        navBtn.classList.toggle('instant-wrong', !instantCheckedMap[idx].isFull);
                    } else {
                        navBtn.classList.remove('instant-wrong');
                    }
                    
                    let bookmarkBtn = document.querySelector(`#q_box_${idx} .bookmark-btn`);
                    if(bookmarkBtn && bookmarkBtn.classList.contains('active')) {
                        navBtn.classList.add('bookmarked');
                    } else {
                        navBtn.classList.remove('bookmarked');
                    }
                }
            });

            let counter = document.getElementById('progress-counter');
            if(counter && activeQuizQuestions.length > 0) {
                let pct = Math.round((answeredCount / activeQuizQuestions.length) * 100);
                counter.innerHTML = `<span style="color:var(--accent-color); font-weight:800; display:inline-flex; align-items:center; gap:4px;">Đã làm: ${answeredCount}/${activeQuizQuestions.length} (${pct}%)</span>`;
            }
            let mobTopProg = document.getElementById('mobile-top-prog');
            if(mobTopProg) mobTopProg.innerText = `${answeredCount}/${activeQuizQuestions.length}`;
            let mobDockProg = document.getElementById('mobile-dock-prog');
            if(mobDockProg) mobDockProg.innerText = `${answeredCount}/${activeQuizQuestions.length}`;

            let barFill = document.getElementById('progress-bar-fill');
            let topBar = document.getElementById('quiz-progress-top-bar');
            let topBarFill = document.getElementById('quiz-progress-top-bar-fill');
            if(activeQuizQuestions.length > 0) {
                let pct = (answeredCount / activeQuizQuestions.length) * 100;
                if(barFill) barFill.style.width = pct + '%';
                if(topBarFill) topBarFill.style.width = pct + '%';
                if(topBar && quizActive) topBar.style.display = 'block';
            }

            // Cập nhật tiến độ và trạng thái hoàn thành từng tab phần
            let secTotal = {}, secDone = {};
            activeQuizQuestions.forEach((q, idx) => {
                let sk = String(q.section !== undefined ? q.section : 0);
                secTotal[sk] = (secTotal[sk] || 0) + 1;
                let nb = document.getElementById(`nav_btn_${idx}`);
                if(nb && nb.classList.contains('answered')) secDone[sk] = (secDone[sk] || 0) + 1;
            });
            document.querySelectorAll('#quiz-part-tabs .quiz-part-tab').forEach(t => {
                let sk = t.getAttribute('data-sec-idx');
                if(sk && sk !== 'all') {
                    let doneVal = secDone[sk] || 0;
                    let totalVal = secTotal[sk] || 0;
                    let isDone = (totalVal > 0 && doneVal === totalVal);
                    t.classList.toggle('part-done', isDone);
                    let progEl = document.getElementById('part_tab_prog_' + sk);
                    if(progEl) progEl.innerText = `(${doneVal}/${totalVal})`;
                }
            });
            applyNavGridFilterToDom();
        }

        function startTimer(duration, endOverride) {
            if(timerInterval) clearInterval(timerInterval);
            let timerBox = document.getElementById('timer-box');
            timerBox.classList.remove('danger');

            if(!endOverride && duration <= 0) {
                quizEndTime = null;
                timerBox.parentElement.style.display = 'none';
                return;
            }

            timerBox.parentElement.style.display = 'block';
            quizEndTime = endOverride || (Date.now() + duration * 1000);

            let warned60 = false;
            const tick = () => {
                remainingSeconds = Math.max(0, Math.ceil((quizEndTime - Date.now()) / 1000));
                updateTimerDisplay();
                if(remainingSeconds <= 60) {
                    timerBox.classList.add('danger');
                    if(!warned60 && remainingSeconds > 0) {
                        warned60 = true;
                        if(window.XboxGamepad && window.XboxGamepad.isConnected()) window.XboxGamepad.vibrateWarning();
                    }
                }
                if(remainingSeconds <= 0) {
                    clearInterval(timerInterval);
                    timerInterval = null;
                    if(!quizActive) return;
                    if(typeof closeSmartSubmitModal === 'function') closeSmartSubmitModal();
                    if(typeof showToast === 'function') showToast("Đã hết thời gian làm bài. Bài thi sẽ được tự động nộp.", "warning");
                    submitQuiz();
                }
            };
            tick();
            if(remainingSeconds > 0) timerInterval = setInterval(tick, 1000);
        }

        function updateTimerDisplay() {
            let h = Math.floor(remainingSeconds / 3600);
            let m = Math.floor((remainingSeconds % 3600) / 60);
            let s = remainingSeconds % 60;
            let displayStr = "";
            if(h > 0) displayStr += `${h.toString().padStart(2,'0')}:`;
            displayStr += `${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`;
            document.getElementById('timer-box').innerText = displayStr;
        }

        function parseNumberLoose(str) {
            let t = String(str).trim().replace(/[−–]/g, '-').replace(/^\$|\$$/g, '');
            if(/,\s|\s,/.test(t)) return NaN;
            t = t.replace(/\s+/g, '').replace(/(\d),(\d)/g, '$1.$2');
            let m = t.match(/^(-?\d+(?:\.\d+)?)(?:\/(-?\d+(?:\.\d+)?))?$/);
            if(!m) return NaN;
            let a = parseFloat(m[1]);
            if(m[2] !== undefined) { let b = parseFloat(m[2]); return b === 0 ? NaN : a / b; }
            return a;
        }
        function normText(str) { return normalizeViText(String(str || '')).replace(/\s+/g, '').replace(/,/g, '.'); }
        function normSeq(str) { return normalizeViText(String(str || '')).replace(/[^a-z0-9]/g, ''); }
        function normMultiNum(str) {
            let s = String(str || '').trim().replace(/[−–—]/g, '-').replace(/(\d),(\d)/g, '$1.$2');
            if(!s || /\/(?=\s*\d)/.test(s)) return '';
            let parts = s.split(/(?:\s*[,;|]\s*|\s+-\s+|\s+)/).filter(Boolean);
            return (parts.length > 1 && parts.every(p => /^-?\d+(?:\.\d+)?$/.test(p)))
                ? parts.join('|')
                : '';
        }
        function checkShortAnswer(userAns, answers) {
            let uSeq = normSeq(userAns);
            let uMulti = normMultiNum(userAns);
            let u = String(userAns).trim();
            if(!u) return false;
            let uNum = parseNumberLoose(u);
            for(let ans of answers) {
                let a = String(ans).trim();
                let tm = a.match(/^(.+?)\s*(?:±|\+-)\s*(.+)$/);
                if(tm) {
                    let center = parseNumberLoose(tm[1]), tol = parseNumberLoose(tm[2]);
                    if(!isNaN(uNum) && !isNaN(center) && !isNaN(tol) && Math.abs(uNum - center) <= tol + 1e-9) return true;
                    continue;
                }
                let aMulti = normMultiNum(a);
                let aNum = parseNumberLoose(a);
                if(!isNaN(aNum) && !isNaN(uNum)) {
                    if(Math.abs(uNum - aNum) <= 1e-9 * Math.max(1, Math.abs(aNum))) return true;
                } else if(isNaN(aNum) && isNaN(uNum) && uMulti && aMulti === uMulti) {
                    return true;
                } else if(!aMulti && !uMulti && normText(u) === normText(a)) {
                    return true;
                } else if(!aMulti && !uMulti && uSeq && /[a-z]/i.test(uSeq)) {
                    let aSeq = normSeq(a);
                    if(aSeq && uSeq === aSeq) return true;
                }
            }
            return false;
        }
        function reviewCard(color, title, badge, body, cardId = '') {
            let status = (color === '#10b981') ? 'correct' : 'incorrect';
            let idAttr = cardId ? ` id="${escapeHtml(cardId)}"` : '';
            return `
                <div class="review-card"${idAttr} data-status="${status}" style="background: rgba(150,150,150,0.03); padding: 18px 20px; border-radius: 16px; margin-bottom: 14px; border: 1px solid var(--panel-border); border-left: 5px solid ${color}; transition: all 0.2s ease; overflow-wrap: anywhere; word-break: break-word;">
                    <div style="font-weight: 700; margin-bottom: 10px; font-size: 15.5px; color: var(--text-color); display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap;">
                        <span style="min-width:0;">${title}</span>
                        ${badge}
                    </div>
                    ${body}
                </div>`;
        }

        function filterReviewCards(status, btn) {
            document.querySelectorAll('#review-filter-bar .review-filter-btn').forEach(b => b.classList.remove('active'));
            if(btn) btn.classList.add('active');
            let cards = document.querySelectorAll('#review-container .review-card');
            cards.forEach(c => {
                if(status === 'all' || c.getAttribute('data-status') === status) {
                    c.style.display = 'block';
                } else {
                    c.style.display = 'none';
                }
            });
        }

        function submitQuiz() {
            if(!quizActive) return;
            quizActive = false;
            if(typeof clearFocusAdvanceTimer === 'function') clearFocusAdvanceTimer();
            if(timerInterval) { clearInterval(timerInterval); timerInterval = null; }
            document.body.classList.remove('quiz-focus-submittable');
            let annSnapshot = captureQuizAnnotationsSnapshot();
            closeHlNotePopover();
            let transPop = document.getElementById('translate-quick-popover');
            if(transPop) transPop.style.display = 'none';

            clearSession();

            let setObj = appData.sets[currentActiveSetId] || {};
            let baseScoring = getScoring(setObj);
            let questionBoxes = document.querySelectorAll('#quiz-container .question-box');
            let reviewHTML = "";
            incorrectQuestionIndices = [];
            incorrectQuestionSnapshots = [];
            let fullCorrect = 0, earned = 0, maxTotal = 0;
            let st = { mcq: { n: 0, ok: 0, pts: 0, max: 0 }, tf: { n: 0, ok: 0, pts: 0, max: 0 }, sa: { n: 0, ok: 0, pts: 0, max: 0 } };
            let secStats = {};
            let srcStats = {};

            questionBoxes.forEach((box, qIndex) => {
                let q = activeQuizQuestions[qIndex];
                if(!q) return;
                let sc = q.srcScoring || baseScoring;
                let qImgs = getImagesForSet(q.srcSetId);
                let markedTitleHtml = getZoneMarkedHtml(`q:${qIndex}:title`, richText(q.title, qImgs), annSnapshot.zoneHtmlMap);
                let showSrcBadge = ((quizMode === 'mixed' || lastQuizOrigin === 'mixed') && q.srcSetName);
                let srcBadge = showSrcBadge ? `<span class="q-source-badge">${escapeHtml(shortenSetBadgeName(q.srcSetName))}${q.srcOrigNum ? ` • Đề gốc câu ${q.srcOrigNum}` : ''}</span> ` : '';
                let transReviewHtml = (q.translation && q.translation.trim())
                    ? `<div class="q-trans-box is-review"><b>Dịch:</b> ${richText(q.translation.trim(), qImgs)}</div>`
                    : '';
                let qTitle = `Câu ${getQuestionDisplayNum(activeQuizQuestions, qIndex)}. ${srcBadge}${markedTitleHtml}${transReviewHtml}`;
                let isFull = false;
                let earnedBefore = earned, maxBefore = maxTotal;
                if(hasNewSectionOrPassage(activeQuizQuestions, qIndex)) {
                    let sKey = q.section !== undefined ? q.section : 0;
                    reviewHTML += sectionHeadingHtml(q, false, {
                        reviewId: `rev_sec_${sKey}`,
                        reviewZoneHtml: getZoneMarkedHtml(`sec:${sKey}:passage`, richText(q.sectionPassage || '', qImgs), annSnapshot.zoneHtmlMap),
                        passageNote: annSnapshot.passageNotes[sKey] || ''
                    });
                }

                let qNoteCallouts = '';
                let writtenQNote = annSnapshot.qNotes[qIndex] ? String(annSnapshot.qNotes[qIndex]).trim() : '';
                if(writtenQNote) {
                    qNoteCallouts += `<div class="review-note-callout"><b>Ghi chú của bạn:</b> ${escapeHtml(writtenQNote).replace(/\n/g, '<br>')}</div>`;
                }
                let inlineQNotes = annSnapshot.hlNotesByQ[qIndex] || [];
                if(inlineQNotes.length) {
                    let listNoteHtml = inlineQNotes.map(n => `<div>• <i>"${escapeHtml(n.text)}"</i> → <b>${escapeHtml(n.note)}</b></div>`).join('');
                    qNoteCallouts += `<div class="review-note-callout"><b>Ghi chú từ bút nhớ:</b>${listNoteHtml}</div>`;
                }
                let explainHtml = (q.explanation && q.explanation.trim())
                    ? `<div class="review-explain-box"><b>Giải thích đáp án:</b> ${richText(q.explanation.trim(), qImgs)}</div>`
                    : '';
                let savedFixedTip = getQuestionTip(q);
                let revTipHtml = `<div class="review-tip-box"><div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:5px;"><b>Ghi chú ghi nhớ cố định cho câu này:</b><span id="rev_tip_status_${qIndex}" style="font-size:11.5px; color:var(--accent-color); font-weight:700;">${savedFixedTip ? 'Đã lưu' : ''}</span></div><div style="display:flex; gap:6px; flex-wrap:wrap;"><input type="text" id="rev_tip_input_${qIndex}" value="${escapeHtml(savedFixedTip)}" placeholder="Nhập lưu ý ghi nhớ cố định cho các lần ôn tập sau..." style="flex:1; min-width:190px; margin-bottom:0; padding:6px 10px; font-size:12.5px;"><button type="button" class="pop-pen-mini-btn active" onclick="saveQuestionTipFromReview(${qIndex})">Lưu cố định</button></div></div>`;
                let qExtraReviewHtml = `${qNoteCallouts}${explainHtml}${revTipHtml}`;

                if(q.isShortAnswer) {
                    let el = box.querySelector(`input[name="sa_${qIndex}"]`);
                    let userAns = el ? el.value.trim() : '';
                    if(el) el.disabled = true;
                    let chkBtn = box.querySelector('.sa-check-btn');
                    if(chkBtn) chkBtn.disabled = true;
                    isFull = checkShortAnswer(userAns, q.answers);
                    st.sa.n++; st.sa.max += sc.sa; maxTotal += sc.sa;
                    if(isFull) { st.sa.ok++; st.sa.pts += sc.sa; earned += sc.sa; }
                    let badge = isFull ? `<span style="color:#10b981; font-weight:bold;">Đúng (+${fmtNum(sc.sa)}đ)</span>` : `<span style="color:#ef4444; font-weight:bold;">Sai (+0đ)</span>`;
                    reviewHTML += reviewCard(isFull ? '#10b981' : '#ef4444', qTitle, badge, `
                        <div style="font-size: 13.5px; opacity: 0.9; margin-bottom: 4px;">Bạn trả lời: <b>${userAns ? escapeHtml(userAns) : 'Chưa trả lời'}</b></div>
                        <div style="font-size: 13.5px; color: #10b981;">Đáp án chuẩn: <b>${q.answers.map(a => escapeHtml(a)).join(' hoặc ')}</b></div>${qExtraReviewHtml}`, `rev_q_${qIndex}`);

                } else if(q.isTrueFalse) {
                    let n = q.options.length, k = 0, rows = "";
                    q.options.forEach((opt, oIdx) => {
                        let userChoice = null;
                        box.querySelectorAll(`input[name="tf_${qIndex}_${oIdx}"]`).forEach(r => { if(r.checked) userChoice = r.value; r.disabled = true; });
                        let isSubCorrect = (userChoice === (opt.correct ? 'true' : 'false'));
                        if(isSubCorrect) k++;
                        let cleanText = opt.text.replace(/^[*][a-ea-e][\.\)]\s*/i, '').replace(/^[a-ea-e][\.\)]\s*/i, '');
                        let markedTfHtml = getZoneMarkedHtml(`q:${qIndex}:tf:${oIdx}`, richText(cleanText, qImgs), annSnapshot.zoneHtmlMap);
                        let letter = String.fromCharCode(97 + oIdx);
                        let userLabel = userChoice === 'true' ? 'Đúng' : (userChoice === 'false' ? 'Sai' : 'Chưa chọn');
                        rows += `<div style="font-size: 13.5px; padding: 6px 10px; margin-bottom: 4px; border-radius: 8px; background: ${isSubCorrect ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)'};">
                            <b>${letter}.</b> ${markedTfHtml} ➔ Chọn: <b>${userLabel}</b> | Chuẩn: <b style="color:#10b981;">${opt.correct ? 'Đúng' : 'Sai'}</b> ${isSubCorrect ? '✓' : '✗'}
                        </div>`;
                    });
                    let ratio = (n === 4) ? TF_PROGRESSIVE[k] : (n > 0 ? k / n : 0);
                    let pts = sc.tf * ratio;
                    isFull = (k === n && n > 0);
                    st.tf.n++; st.tf.max += sc.tf; maxTotal += sc.tf; earned += pts; st.tf.pts += pts;
                    if(isFull) st.tf.ok++;
                    let color = isFull ? '#10b981' : (k > 0 ? '#f59e0b' : '#ef4444');
                    let badge = isFull
                        ? `<span style="color:#10b981; font-weight:bold;">Đúng toàn bộ (+${fmtNum(pts)}đ)</span>`
                        : `<span style="color:${color}; font-weight:bold;">Chưa chuẩn (${k}/${n} ý • +${fmtNum(pts)}đ)</span>`;
                    reviewHTML += reviewCard(color, qTitle, badge, rows + qExtraReviewHtml, `rev_q_${qIndex}`);

                } else {
                    let selected = box.querySelector(`input[name="question_${qIndex}"]:checked`);
                    let selectedVal = selected ? selected.value : null;
                    box.querySelectorAll('input').forEach(i => i.disabled = true);
                    let userText = 'Chưa trả lời', correctText = '';
                    let extraMarkedOptNotes = [];
                    let optTransReviewRows = [];
                    q.options.forEach((opt, oIndex) => {
                        let cleanOpt = opt.text.replace(/^[A-Da-d][\.\)]\s*/, '');
                        let optZoneKey = `q:${qIndex}:opt:${oIndex}`;
                        let markedOptHtml = getZoneMarkedHtml(optZoneKey, richText(cleanOpt, qImgs), annSnapshot.zoneHtmlMap);
                        let optLetter = String.fromCharCode(65 + oIndex);
                        let optTransSpan = (opt.trans && opt.trans.trim()) ? ` <span class="opt-trans is-review">(${richText(opt.trans.trim(), qImgs)})</span>` : '';
                        let disp = `${optLetter}. ${markedOptHtml}${optTransSpan}`;
                        if(opt.trans && opt.trans.trim()) {
                            optTransReviewRows.push(`<span><b>${optLetter}.</b> ${richText(cleanOpt, qImgs)} → <i>${richText(opt.trans.trim(), qImgs)}</i></span>`);
                        }
                        if(opt.correct) correctText = disp;
                        if(String(oIndex) === selectedVal) { userText = disp; if(opt.correct) isFull = true; }
                        else if(!opt.correct && annSnapshot.zoneHtmlMap && Object.prototype.hasOwnProperty.call(annSnapshot.zoneHtmlMap, optZoneKey)) {
                            extraMarkedOptNotes.push(disp);
                        }
                    });
                    let optTransReviewBox = optTransReviewRows.length
                        ? `<div class="review-opt-trans-list"><b>Nghĩa các phương án:</b> ${optTransReviewRows.join(' · ')}</div>`
                        : '';
                    let extraOptCallout = extraMarkedOptNotes.length
                        ? `<div class="review-note-callout"><b>Đánh dấu trên phương án khác:</b><div style="margin-top:3px;">${extraMarkedOptNotes.join('<br>')}</div></div>`
                        : '';
                    st.mcq.n++; st.mcq.max += sc.mcq; maxTotal += sc.mcq;
                    if(isFull) { st.mcq.ok++; st.mcq.pts += sc.mcq; earned += sc.mcq; }
                    let badge = isFull ? `<span style="color:#10b981; font-weight:bold;">Đúng (+${fmtNum(sc.mcq)}đ)</span>` : `<span style="color:#ef4444; font-weight:bold;">Sai (+0đ)</span>`;
                    reviewHTML += reviewCard(isFull ? '#10b981' : '#ef4444', qTitle, badge, `
                        <div style="font-size: 13.5px; opacity: 0.9; margin-bottom: 4px;">Bạn chọn: <b>${userText}</b></div>
                        <div style="font-size: 13.5px; color: #10b981;">Đáp án chuẩn: <b>${correctText}</b></div>${optTransReviewBox}${extraOptCallout}${qExtraReviewHtml}`, `rev_q_${qIndex}`);
                }

                let sk = q.section || 0;
                if(!secStats[sk]) secStats[sk] = { title: q.sectionTitle, earned: 0, max: 0 };
                secStats[sk].earned += earned - earnedBefore; secStats[sk].max += maxTotal - maxBefore;

                if(q.srcSetId) {
                    if(!srcStats[q.srcSetId]) srcStats[q.srcSetId] = { name: q.srcSetName || q.srcSetId, total: 0, ok: 0 };
                    srcStats[q.srcSetId].total++;
                    if(isFull) srcStats[q.srcSetId].ok++;
                }

                if(isFull) fullCorrect++;
                else {
                    incorrectQuestionIndices.push(q.origQIndex !== undefined ? q.origQIndex : qIndex);
                    incorrectQuestionSnapshots.push(q);
                }
            });

            let retryBtn = document.getElementById('retry-incorrect-btn');
            let stickyRetryBtn = document.getElementById('sticky-retry-wrong-btn');
            let retryCount = (lastQuizOrigin !== 'single') ? incorrectQuestionSnapshots.length : incorrectQuestionIndices.length;
            if(retryCount > 0) {
                retryBtn.style.display = 'inline-flex';
                retryBtn.innerHTML = `
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
                    Làm lại ${retryCount} câu chưa đúng`;
                if(stickyRetryBtn) { stickyRetryBtn.style.display = 'inline-flex'; stickyRetryBtn.innerText = `Làm lại ${retryCount} câu sai`; }
            } else {
                retryBtn.style.display = 'none';
                if(stickyRetryBtn) stickyRetryBtn.style.display = 'none';
            }

            let score10 = maxTotal > 0 ? (earned / maxTotal) * 10 : 0;
            let parts = [];
            if(st.mcq.n) parts.push(`Trắc nghiệm: ${st.mcq.ok}/${st.mcq.n} (${fmtNum(st.mcq.pts)}/${fmtNum(st.mcq.max)}đ)`);
            if(st.tf.n) parts.push(`Đúng/Sai: ${fmtNum(st.tf.pts)}/${fmtNum(st.tf.max)}đ`);
            if(st.sa.n) parts.push(`Trả lời ngắn: ${st.sa.ok}/${st.sa.n} (${fmtNum(st.sa.pts)}/${fmtNum(st.sa.max)}đ)`);
            let secParts = Object.values(secStats).filter(x => x.title).map(x => `${escapeHtml(String(x.title).replace(/\[img:[^\]]*\]/gi, '').trim())}: ${fmtNum(x.earned)}/${fmtNum(x.max)}đ`);
            let srcParts = (lastQuizOrigin === 'mixed')
                ? Object.values(srcStats).map(x => `${escapeHtml(shortenSetBadgeName(x.name))}: ${x.ok}/${x.total} câu`)
                : [];
            let rescale = Math.abs(maxTotal - 10) > 0.005 ? `<div class="score-sub">Điểm gốc ${fmtNum(earned)}/${fmtNum(maxTotal)} → quy đổi về thang 10</div>` : '';
            if(srcParts.length > 0) {
                rescale += `<div class="score-sub" style="margin-top:4px;">Theo bộ đề: ${srcParts.join(' • ')}</div>`;
            }

            document.getElementById('submit-btn').style.display = 'none';
            document.getElementById('quiz-screen').style.display = 'none';
            document.getElementById('result-screen').style.display = 'block';
            if(document.body.classList.contains('focus-mode')) toggleFocusMode(false);
            let topBar = document.getElementById('quiz-progress-top-bar'); if(topBar) topBar.style.display = 'none';
            if(typeof toggleMobilePassageSheet === 'function') toggleMobilePassageSheet(false);
            if(typeof closeSmartSubmitModal === 'function') closeSmartSubmitModal();
            if(typeof closeMobileQuizPanels === 'function') closeMobileQuizPanels(true);
            applyQuizBgPause(false);
            disconnectQuizFocusObserver();
            updateQuickMarkFloatPill();

            let isSingleFull = (quizMode === 'full' && lastQuizOrigin === 'single' && !!currentActiveSetId);
            let canScoreAndRank = (isSingleFull && !quizInstantMode);
            if(canScoreAndRank) recordSetBestScore(currentActiveSetId, score10);

            let histRes = { prev: null, history: [] };
            if(canScoreAndRank) {
                let secHistArr = Object.keys(secStats).filter(k => secStats[k] && secStats[k].max > 0).map(k => ({
                    key: String(k),
                    title: String(secStats[k].title || `Phần ${Number(k) + 1}`),
                    pct: Math.round((secStats[k].earned / secStats[k].max) * 100)
                }));
                histRes = recordSetHistoryAttempt(currentActiveSetId, {
                    ts: Date.now(),
                    score10: Math.round(score10 * 100) / 100,
                    fullCorrect: fullCorrect,
                    totalQ: activeQuizQuestions.length,
                    secs: secHistArr
                });
            }

            // Hiệu ứng số điểm chạy tăng dần + Huy hiệu danh dự (Chỉ hình ảnh, KHÔNG có âm thanh)
            animateScore(score10, fullCorrect, activeQuizQuestions.length, parts, secParts, rescale);
            renderResultDiagnosis({
                isSingleFull: canScoreAndRank,
                setId: currentActiveSetId,
                score10: score10,
                prevRecord: histRes.prev,
                historyArr: histRes.history,
                secStats: secStats,
                srcStats: srcStats
            });

            let lbCard = document.getElementById('result-lb-card');
            let practiceNoteEl = document.getElementById('result-practice-note');
            if(!canScoreAndRank) {
                if(lbCard) lbCard.style.display = 'none';
                if(practiceNoteEl) {
                    let pNote = '';
                    if(quizMode === 'retry') {
                        pNote = 'Chế độ làm lại các câu chưa đúng: kết quả chỉ phục vụ ôn tập, không ghi nhận điểm lên Bảng Điểm Lớp 11A1.';
                    } else if(quizInstantMode) {
                        pNote = 'Chế độ luyện tập tức thì: kết quả chỉ phục vụ tự ôn tập, không ghi nhận điểm lên Bảng Điểm Lớp 11A1.';
                    } else if(lastQuizOrigin === 'weak') {
                        pNote = 'Chế độ luyện phần kiến thức yếu: kết quả không ghi nhận lên Bảng Điểm Lớp 11A1.';
                    } else if(lastQuizOrigin === 'mixed') {
                        pNote = 'Bài kiểm tra trộn nhiều bộ đề: kết quả không ghi nhận lên Bảng Điểm Lớp 11A1.';
                    }
                    practiceNoteEl.textContent = pNote;
                    practiceNoteEl.style.display = pNote ? 'block' : 'none';
                }
            } else {
                if(practiceNoteEl) practiceNoteEl.style.display = 'none';
                if(lbCard) lbCard.style.display = '';

            // Tự động đồng bộ kết quả lên Bảng Vinh Danh (bỏ qua bộ đề riêng tư)
            let isPrivateSet = !!(setObj && Array.isArray(setObj.allowedUsers) && setObj.allowedUsers.length > 0);
            if (isPrivateSet) {
                if(lbCard) lbCard.style.display = 'none';
            } else {
                let timeTakenSec = quizStartedAt ? Math.max(1, Math.round((Date.now() - quizStartedAt) / 1000)) : 60;
                let mSec = Math.floor(timeTakenSec / 60);
                let sSec = timeTakenSec % 60;
                let tDisp = (mSec > 0 ? mSec + 'p ' : '') + sSec + 's';
                syncQuizScoreToLeaderboard(score10, setObj.name || 'Bộ đề', timeTakenSec, tDisp);
            }
            }
            document.getElementById('review-container').innerHTML = reviewHTML;
            filterReviewCards('all', document.querySelector('#review-filter-bar .review-filter-btn'));
            renderResultNotesSummary(annSnapshot);
            resetQuizAnnotations(false);

            // Bắn pháo hoa giấy chúc mừng khi đạt điểm cao (Chỉ hình ảnh, KHÔNG có âm thanh)
            if(score10 >= 8.0) {
                setTimeout(() => launchConfetti(score10 >= 9.5), 300);
            }

            typesetMath(document.getElementById('result-screen'));
            window.scrollTo({top:0, behavior:'smooth'});
            setTimeout(updateScrollNavButtons, 60);
        }

        // ---------- HIỆU ỨNG THỊ GIÁC (VISUAL ONLY - KHÔNG ÂM THANH) ----------
        function launchConfetti(isGrand = false) {
            let canvas = document.getElementById('confetti-canvas');
            if(!canvas) return;
            let ctx = canvas.getContext('2d');
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            canvas.style.display = 'block';

            let particles = [];
            let count = isGrand ? 160 : 90;
            let colors = ['#2563eb', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#e11d48'];

            for(let i = 0; i < count; i++) {
                particles.push({
                    x: isGrand ? (Math.random() < 0.5 ? canvas.width * 0.2 : canvas.width * 0.8) : canvas.width * 0.5,
                    y: isGrand ? canvas.height * 0.55 : canvas.height * 0.35,
                    vx: (Math.random() - 0.5) * (isGrand ? 24 : 16),
                    vy: -Math.random() * 16 - 7,
                    size: Math.random() * 8 + 4,
                    color: colors[Math.floor(Math.random() * colors.length)],
                    rotation: Math.random() * 360,
                    rotSpeed: (Math.random() - 0.5) * 12,
                    gravity: 0.42,
                    opacity: 1
                });
            }

            let start = null;
            function frame(timestamp) {
                if(!start) start = timestamp;
                let elapsed = timestamp - start;
                ctx.clearRect(0, 0, canvas.width, canvas.height);

                let active = false;
                particles.forEach(p => {
                    p.x += p.vx;
                    p.y += p.vy;
                    p.vy += p.gravity;
                    p.vx *= 0.98;
                    p.rotation += p.rotSpeed;
                    if(elapsed > 1800) p.opacity -= 0.025;

                    if(p.opacity > 0 && p.y < canvas.height + 40) {
                        active = true;
                        ctx.save();
                        ctx.translate(p.x, p.y);
                        ctx.rotate(p.rotation * Math.PI / 180);
                        ctx.globalAlpha = Math.max(0, p.opacity);
                        ctx.fillStyle = p.color;
                        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
                        ctx.restore();
                    }
                });

                if(active && elapsed < 3500) {
                    requestAnimationFrame(frame);
                } else {
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    canvas.style.display = 'none';
                }
            }
            requestAnimationFrame(frame);
        }

        function animateScore(targetScore, fullCorrect, totalQ, parts, secParts, rescale) {
            let scoreBox = document.getElementById('score-text');
            if(!scoreBox) return;

            let rankBadge = '';
            let rankColor = '#10b981';
            if(targetScore >= 9.0) {
                rankBadge = '<span class="rank-badge rank-gold">Xuất Sắc</span>';
                rankColor = '#10b981';
            } else if(targetScore >= 8.0) {
                rankBadge = '<span class="rank-badge rank-green">Giỏi</span>';
                rankColor = '#059669';
            } else if(targetScore >= 6.5) {
                rankBadge = '<span class="rank-badge rank-blue">Khá</span>';
                rankColor = '#2563eb';
            } else if(targetScore >= 5.0) {
                rankBadge = '<span class="rank-badge rank-amber">Trung Bình</span>';
                rankColor = '#f59e0b';
            } else {
                rankBadge = '<span class="rank-badge rank-red">Cần Cố Gắng</span>';
                rankColor = '#ef4444';
            }

            function renderScoreFrame(val) {
                scoreBox.innerHTML = `
                    <div class="score-number-anim" style="color: ${rankColor};">${fmtNum(val)} <span style="font-size:22px; font-weight:600; opacity:0.6;">/ 10</span></div>
                    <div style="margin: 8px 0 14px;">${rankBadge}</div>
                    <div class="score-sub">Đúng hoàn toàn ${fullCorrect}/${totalQ} câu</div>
                    <div class="score-sub">${parts.join(' &nbsp;•&nbsp; ')}</div>
                    ${secParts.length ? `<div class="score-sub">Theo phần: ${secParts.join(' &nbsp;•&nbsp; ')}</div>` : ''}
                    ${rescale}`;
            }

            renderScoreFrame(0);
            let duration = 1100;
            let start = null;

            function step(timestamp) {
                if(!start) start = timestamp;
                let progress = Math.min((timestamp - start) / duration, 1);
                let ease = 1 - Math.pow(1 - progress, 3);
                renderScoreFrame(targetScore * ease);

                if(progress < 1) {
                    requestAnimationFrame(step);
                }
            }
            requestAnimationFrame(step);
        }

        function exportSetToDoc(setId) {
            let s = appData.sets[setId || currentActiveSetId];
            if (!s) return alert("Không tìm thấy bộ đề!");
            let questions = parseRawData(s.rawText || '');
            if (!questions || questions.length === 0) return alert("Bộ đề không có câu hỏi nào để xuất!");

            let docTitle = s.name || 'Bộ đề ôn tập';
            let dateStr = new Date().toLocaleDateString('vi-VN');

            let bodyContent = `
                <div style="text-align:center; margin-bottom:18pt;">
                    <p style="font-size:11.5pt; text-transform:uppercase; font-weight:bold; color:#4b5563; margin-bottom:4pt;">HỆ THỐNG ÔN LUYỆN TRẮC NGHIỆM THÔNG MINH</p>
                    <h1 style="font-size:18pt; font-weight:bold; color:#111827; margin:0 0 6pt;">${escapeHtml(docTitle)}</h1>
                    <p style="font-size:11pt; font-style:italic; color:#6b7280; margin:0 0 14pt;">(Tổng số: ${questions.length} câu • Ngày xuất: ${dateStr} • Đáp án đúng được tô màu đỏ)</p>
                    <hr style="border:0; border-top:1.5pt solid #2563eb; margin:0 0 16pt;">
                </div>
            `;

            questions.forEach((q, idx) => {
                if (hasNewSectionOrPassage(questions, idx)) {
                    bodyContent += `
                        <div style="font-size:13pt; font-weight:bold; color:#1e40af; background-color:#eff6ff; border-left:4pt solid #2563eb; padding:6pt 10pt; margin:16pt 0 10pt; text-transform:uppercase;">
                            ${escapeHtml(q.sectionTitle)}
                        </div>
                    `;
                    if (q.sectionPassage) {
                        bodyContent += `
                            <div style="background-color:#f8fafc; border:1pt solid #cbd5e1; border-left:3.5pt solid #2563eb; padding:10pt 12pt; margin-bottom:12pt; font-size:11.5pt; line-height:1.6; font-style:italic;">
                                <b style="color:#1e40af; font-style:normal;">📖 ĐOẠN VĂN ĐỌC HIỂU / ĐỀ BÀI:</b><br><br>
                                ${escapeHtml(q.sectionPassage).replace(/&lt;(u|\/u|b|\/b|i|\/i)&gt;/gi, '<$1>').replace(/\n/g, '<br>')}
                            </div>
                        `;
                    }
                }

                let qNum = getQuestionDisplayNum(questions, idx);
                let qTitle = escapeHtml(q.title).replace(/&lt;(u|\/u|b|\/b|i|\/i)&gt;/gi, '<$1>').replace(/\n/g, '<br>');

                bodyContent += `
                    <div style="margin-bottom:12pt; page-break-inside:avoid; line-height:1.5;">
                        <p style="margin:0 0 4pt; font-size:12pt; font-weight:bold; color:#111827;">
                            Câu ${qNum}. ${qTitle}
                        </p>
                `;

                if (q.isShortAnswer) {
                    let ansText = (q.answers || []).map(a => escapeHtml(a)).join(' | ');
                    bodyContent += `
                        <p style="margin:0 0 4pt 18pt; font-size:11.5pt;">
                            Đáp án: <b style="color:#dc2626; font-weight:bold;">${ansText || '(Chưa có đáp án)'}</b>
                        </p>
                    `;
                } else if (q.isTrueFalse) {
                    bodyContent += `<table style="margin-left:14pt; border-collapse:collapse; width:95%; font-size:11.5pt; margin-bottom:4pt;">`;
                    (q.options || []).forEach((opt, oIdx) => {
                        let letter = String.fromCharCode(97 + oIdx);
                        let cleanText = escapeHtml(opt.text.replace(/^[*][a-ea-e][\.\)]\s*/i, '').replace(/^[a-ea-e][\.\)]\s*/i, ''));
                        let isTrue = !!opt.correct;
                        bodyContent += `
                            <tr>
                                <td style="padding:3pt 6pt; width:26pt; font-weight:bold; vertical-align:top;">${letter})</td>
                                <td style="padding:3pt 6pt; vertical-align:top;">${cleanText}</td>
                                <td style="padding:3pt 6pt; width:65pt; text-align:right; vertical-align:top;">
                                    ${isTrue 
                                        ? '<b style="color:#dc2626; font-weight:bold; text-decoration:underline;">[ ĐÚNG ]</b>' 
                                        : '<span style="color:#2563eb;">[ SAI ]</span>'}
                                </td>
                            </tr>
                        `;
                    });
                    bodyContent += `</table>`;
                } else {
                    bodyContent += `<div style="margin-left:18pt; margin-bottom:4pt; font-size:11.5pt;">`;
                    (q.options || []).forEach((opt) => {
                        let isCorrect = !!opt.correct;
                        let cleanOpt = escapeHtml(opt.text);
                        if (isCorrect) {
                            bodyContent += `
                                <p style="margin:2pt 0; color:#dc2626; font-weight:bold;">
                                    ${cleanOpt} <span style="font-size:10pt; font-style:italic;">(✓ Đáp án đúng)</span>
                                </p>
                            `;
                        } else {
                            bodyContent += `
                                <p style="margin:2pt 0; color:#1f2937;">
                                    ${cleanOpt}
                                </p>
                            `;
                        }
                    });
                    bodyContent += `</div>`;
                }
                if (q.explanation) {
                    bodyContent += `<p style="margin:4pt 0 2pt 18pt; font-size:11pt; color:#0f766e;"><b>Giải thích:</b> ${escapeHtml(q.explanation).replace(/\n/g, '<br>')}</p>`;
                }

                bodyContent += `</div>`;
            });

            let fullHtml = `
                <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
                <head>
                    <meta charset='utf-8'>
                    <title>${escapeHtml(docTitle)}</title>
                    <!--[if gte mso 9]>
                    <xml>
                        <w:WordDocument>
                            <w:View>Print</w:View>
                            <w:Zoom>100</w:Zoom>
                            <w:DoNotOptimizeForBrowser/>
                        </w:WordDocument>
                    </xml>
                    <![endif]-->
                    <style>
                        @page {
                            size: A4;
                            margin: 2cm 2cm 2cm 2cm;
                            mso-page-orientation: portrait;
                        }
                        body {
                            font-family: 'Times New Roman', Times, serif;
                            font-size: 12pt;
                            color: #111827;
                            line-height: 1.45;
                        }
                        p { margin: 0; }
                    </style>
                </head>
                <body>
                    ${bodyContent}
                </body>
                </html>
            `;

            let blob = new Blob(['\ufeff' + fullHtml], { type: 'application/msword;charset=utf-8' });
            let filename = `${(s.name || 'DeThi').replace(/[\\/:*?"<>|]+/g, '_').trim()}_CoDapAn.doc`;
            let a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            showToast(`Đã xuất file Word: ${filename}`);
        }

        function exportSingleSet() {
            let s = appData.sets[currentActiveSetId];
            let dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(s));
            let a = document.createElement('a');
            a.setAttribute("href", dataStr);
            a.setAttribute("download", `${s.name.replace(/\s+/g, '_')}_BoDe.json`);
            a.click();
        }

        function exportSingleSetById(id) {
            let s = appData.sets[id];
            let dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(s));
            let a = document.createElement('a');
            a.setAttribute("href", dataStr);
            a.setAttribute("download", `${s.name.replace(/\s+/g, '_')}_BoDe.json`);
            a.click();
        }

        function exportAllJSON() {
            let dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(appData));
            let a = document.createElement('a');
            a.setAttribute("href", dataStr);
            a.setAttribute("download", "KhoBoDeSTEM_Backup.json");
            a.click();
        }

        function importFile(e) {
            let file = e.target.files[0];
            if(!file) return;
            let reader = new FileReader();
            reader.onload = function(evt) {
                try {
                    let imported = JSON.parse(evt.target.result);
                    if(imported.sets) {
                        appData = imported;
                        for(let id in imported.sets) {
                            deletedBaseSetIds.delete(id);
                            if(DEFAULT_SETS[id] && !areSetsEqual(imported.sets[id], DEFAULT_SETS[id])) markBaseSetEdited(id);
                        }
                        saveAppData();
                        renderSetsManager();
                        alert("Đã nhập thành công toàn bộ kho đề.");
                    } else if(imported.id && imported.rawText) {
                        if(!imported.createdAt && !/\d{10,}/.test(String(imported.id || ''))) imported.createdAt = Date.now();
                        appData.sets[imported.id] = imported;
                        deletedBaseSetIds.delete(imported.id);
                        if(DEFAULT_SETS[imported.id] && !areSetsEqual(imported, DEFAULT_SETS[imported.id])) markBaseSetEdited(imported.id);
                        saveAppData();
                        renderSetsManager();
                        alert(`Đã nhập thành công bộ đề: ${imported.name}.`);
                    } else {
                        alert("File không hợp lệ!");
                    }
                } catch(err) {
                    alert("Lỗi đọc file JSON!");
                }
            };
            reader.readAsText(file);
        }
