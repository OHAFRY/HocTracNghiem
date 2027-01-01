        function openSet(id) {
            if (!requireAuth()) return false;
            let s = appData.sets[id];
            if (!s || !canCurrentUserViewSet(s)) {
                if (typeof showToast === 'function') showToast('Bạn không có quyền truy cập bộ đề này.');
                return false;
            }
            if (s.type === 'formula') { openFormulaDemo(id, 'sheet'); return false; }
            currentActiveSetId = id;
            document.getElementById('current-set-title').innerHTML = `
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--accent-color)" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                Soạn Thảo: ${escapeHtml(s.name)}`;
            document.getElementById('raw-questions-input').value = normalizeSectionSlashes(s.rawText || '');
            
            let t = s.timeLimit !== undefined ? s.timeLimit : 900;
            if(t === 0) {
                document.getElementById('unlimited-time').checked = true;
                document.getElementById('timer-hours').value = 0;
                document.getElementById('timer-mins').value = 0;
                document.getElementById('timer-secs').value = 0;
            } else {
                document.getElementById('unlimited-time').checked = false;
                let h = Math.floor(t / 3600);
                let m = Math.floor((t % 3600) / 60);
                let sec = t % 60;
                document.getElementById('timer-hours').value = h;
                document.getElementById('timer-mins').value = m;
                document.getElementById('timer-secs').value = sec;
            }

            toggleUnlimitedTime();
            let ps = document.getElementById('preview-q-search'); if(ps) ps.value = '';
            let vc = document.getElementById('visual-questions-container'); if(vc) vc.innerHTML = '';
            let pv = document.getElementById('editor-visual-pane'); if(pv) pv.style.display = 'none';
            switchEditorTab('text', true);
            setupScrollableToolbar();
            if(typeof toggleSetupEditorPanel === 'function') toggleSetupEditorPanel(false);
            document.getElementById('manage-screen').style.display = 'none';
            document.getElementById('setup-screen').style.display = 'block';
            loadScoringInputs(s);
            renderImagePanel();
            updateLivePreview();
            if(typeof renderQuizSubsetPicker === 'function') renderQuizSubsetPicker(true);
            return true;
        }

        function smoothShowScreen(showId) {
            if(showId !== 'formula-screen' && window.XboxGamepad && typeof window.XboxGamepad.cleanupFormula10ft === 'function') {
                window.XboxGamepad.cleanupFormula10ft();
            }
            // Ẩn tất cả màn hình hiện tại
            ['manage-screen','setup-screen','quiz-screen','result-screen','flashcard-screen','formula-screen'].forEach(id => {
                let el = document.getElementById(id);
                if (el && el.style.display !== 'none') {
                    el.style.opacity = '0';
                    el.style.transform = 'translateY(12px)';
                    setTimeout(() => { el.style.display = 'none'; el.style.opacity = ''; el.style.transform = ''; }, 200);
                }
            });
            // Hiện màn hình mới với hiệu ứng trượt
            setTimeout(() => {
                let target = document.getElementById(showId);
                if (target) {
                    target.style.display = 'block';
                    target.style.opacity = '0';
                    target.style.transform = 'translateY(20px)';
                    requestAnimationFrame(() => {
                        target.style.transition = 'opacity 0.35s cubic-bezier(0.16,1,0.3,1), transform 0.35s cubic-bezier(0.16,1,0.3,1)';
                        target.style.opacity = '1';
                        target.style.transform = 'translateY(0)';
                        setTimeout(() => { target.style.transition = ''; }, 400);
                    });
                }
            }, 220);
        }

        function backToManager() {
            try { sessionStorage.removeItem('azota_quiz_was_active'); } catch(e) {}
            if(document.body.classList.contains('focus-mode')) toggleFocusMode(false);
            if(typeof clearFocusAdvanceTimer === 'function') clearFocusAdvanceTimer();
            if(typeof hideSelectionPopovers === 'function') hideSelectionPopovers();
            document.body.classList.remove('quiz-focus-submittable');
            let topBar = document.getElementById('quiz-progress-top-bar'); if(topBar) topBar.style.display = 'none';
            if(typeof toggleMobilePassageSheet === 'function') toggleMobilePassageSheet(false);
            let fc = document.getElementById('flashcard-screen'); if(fc) fc.style.display = 'none';
            let fm = document.getElementById('formula-screen'); if(fm) fm.style.display = 'none';
            document.body.classList.remove('fm-hide-scroll-fab');
            if(window.XboxGamepad && typeof window.XboxGamepad.cleanupFormula10ft === 'function') window.XboxGamepad.cleanupFormula10ft();
            if(typeof closeMobileQuizPanels === 'function') closeMobileQuizPanels(true);
            
            if(timerInterval) clearInterval(timerInterval);
            if(typeof applyQuizBgPause === 'function') applyQuizBgPause(false);
            if(typeof disconnectQuizFocusObserver === 'function') disconnectQuizFocusObserver();
            if(typeof closeHlNotePopover === 'function') closeHlNotePopover();
            let qFloat = document.getElementById('quick-mark-float-pill'); if(qFloat) qFloat.classList.remove('show');
            document.getElementById('manage-screen').style.display = 'block';
            document.getElementById('setup-screen').style.display = 'none';
            document.getElementById('quiz-screen').style.display = 'none';
            document.getElementById('result-screen').style.display = 'none';
            renderSetsManager();
        }

        function backToSetup() {
            if(window.XboxGamepad && typeof window.XboxGamepad.cleanupFormula10ft === 'function') window.XboxGamepad.cleanupFormula10ft();
            try { sessionStorage.removeItem('azota_quiz_was_active'); } catch(e) {}
            if(document.body.classList.contains('focus-mode')) toggleFocusMode(false);
            if(typeof clearFocusAdvanceTimer === 'function') clearFocusAdvanceTimer();
            if(typeof hideSelectionPopovers === 'function') hideSelectionPopovers();
            document.body.classList.remove('quiz-focus-submittable');
            let topBar = document.getElementById('quiz-progress-top-bar'); if(topBar) topBar.style.display = 'none';
            if(typeof toggleMobilePassageSheet === 'function') toggleMobilePassageSheet(false);
            let fc = document.getElementById('flashcard-screen'); if(fc) fc.style.display = 'none';
            let fm = document.getElementById('formula-screen'); if(fm) fm.style.display = 'none';
            document.body.classList.remove('fm-hide-scroll-fab');
            if(window.XboxGamepad && typeof window.XboxGamepad.cleanupFormula10ft === 'function') window.XboxGamepad.cleanupFormula10ft();
            if(typeof closeMobileQuizPanels === 'function') closeMobileQuizPanels(true);
            
            if(timerInterval) clearInterval(timerInterval);
            if(typeof applyQuizBgPause === 'function') applyQuizBgPause(false);
            if(typeof disconnectQuizFocusObserver === 'function') disconnectQuizFocusObserver();
            if(typeof closeHlNotePopover === 'function') closeHlNotePopover();
            let qFloat = document.getElementById('quick-mark-float-pill'); if(qFloat) qFloat.classList.remove('show');
            document.getElementById('setup-screen').style.display = 'block';
            document.getElementById('quiz-screen').style.display = 'none';
            document.getElementById('result-screen').style.display = 'none';
            updateLivePreview();
        }

        function toggleUnlimitedTime() {
            let unlim = document.getElementById('unlimited-time').checked;
            document.getElementById('timer-hours').disabled = unlim;
            document.getElementById('timer-mins').disabled = unlim;
            document.getElementById('timer-secs').disabled = unlim;
        }

                function setupVisualEditorSync() {
            let visualContainer = document.getElementById('visual-questions-container');
            if(!visualContainer) return;
            // Tự động đồng bộ sang Xem Trước khi gõ hoặc tích chọn trong Soạn Trực Quan
            visualContainer.addEventListener('input', () => {
                if(isPreviewActive) updateLivePreview();
            });
            visualContainer.addEventListener('change', () => {
                if(isPreviewActive) updateLivePreview();
            });
        }
        function switchEditorTab(mode, skipVisualSync = false) {
            let btnText = document.getElementById('tab-btn-text');
            let btnVisual = document.getElementById('tab-btn-visual');
            let paneText = document.getElementById('editor-text-pane');
            let paneVisual = document.getElementById('editor-visual-pane');

            if(mode === 'text') {
                if(!skipVisualSync && paneVisual && paneVisual.style.display !== 'none') {
                    let vQuestions = getQuestionsFromVisualEditor();
                    if(vQuestions.length > 0) {
                        document.getElementById('raw-questions-input').value = questionsToRawText(vQuestions);
                    }
                }
                btnText.className = 'btn';
                btnVisual.className = 'btn btn-secondary';
                paneText.style.display = 'block';
                paneVisual.style.display = 'none';
                updateLivePreview();
            } else {
                btnVisual.className = 'btn';
                btnText.className = 'btn btn-secondary';
                paneVisual.style.display = 'block';
                paneText.style.display = 'none';
                syncTextToVisual();
                updateLivePreview();
            }
        }

        function normalizeSectionSlashes(text) {
            return text ? String(text).replace(/^(\s*)\\{2,}\s+/gm, '$1\\ ') : '';
        }

        function markBaseSetEdited(setId) {
            if(!setId || typeof DEFAULT_SETS === 'undefined' || !DEFAULT_SETS[setId]) return;
            try {
                let edited = JSON.parse(localStorage.getItem('azota_edited_base_sets') || '[]');
                if(!Array.isArray(edited)) edited = [];
                if(!edited.includes(setId)) {
                    edited.push(setId);
                    localStorage.setItem('azota_edited_base_sets', JSON.stringify(edited));
                }
            } catch(e) {}
        }

        function saveFromTextEditor() {
            let text = normalizeSectionSlashes(document.getElementById('raw-questions-input').value);
            document.getElementById('raw-questions-input').value = text;
            appData.sets[currentActiveSetId].rawText = text;
            saveScoringInputs();
            markBaseSetEdited(currentActiveSetId);
            if(saveAppData()) alert("Đã lưu nội dung bộ đề thành công!");
        }

        const TF_MARKER = '}{';
        function splitShortAnswers(str) {
            return str.split(/\s*[|;]\s*/).map(x => x.trim()).filter(Boolean);
        }
        const SECTION_LINE_RE = /^\s*\\+\s+(\S.*?)\s*$/;
        function parseRawData(text) {
            text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\u00A0/g, ' ');
            text = normalizeSectionSlashes(text);
            let segments = [{ title: null, lines: [] }];
            text.split('\n').forEach(line => {
                let m = line.match(SECTION_LINE_RE);
                if(m) segments.push({ title: m[1], lines: [] });
                else segments[segments.length - 1].lines.push(line);
            });
            let all = [];
            segments.forEach((seg, secIdx) => {
                let segFull = seg.lines.join('\n');
                let qs = parseQuestionBlocks(segFull);
                let passage = null;

                // 1. Kiểm tra nếu có đoạn văn mở đầu trước Câu đầu tiên
                let startRe = /(?:(?:\}\{|><|\[\])\s*)?Câu\s+\d+[\.:]/gi;
                let mFirst = startRe.exec(segFull);
                if (mFirst && mFirst.index > 0) {
                    let pre = segFull.substring(0, mFirst.index).trim();
                    if (pre) passage = pre;
                }

                // 2. Tự động bóc tách nếu bài đọc dài được chèn chung vào tiêu đề Câu 1
                if (qs.length > 0 && qs[0].title) {
                    let mPass = qs[0].title.match(/^(\[(?:Read the passage|Đọc đoạn văn)[\s\S]*?)(?:\n\s*(?:Question|Câu)\s*1[\.:\s]*|\s*$)/i);
                    if (mPass) {
                        passage = mPass[1].trim();
                        let remainder = qs[0].title.substring(mPass[0].length).trim();
                        qs[0].title = remainder ? remainder : 'Điền vào chỗ trống (1)';
                    }
                }

                qs.forEach(q => {
                    q.section = secIdx;
                    q.sectionTitle = seg.title;
                    if (passage) q.sectionPassage = passage;
                    all.push(q);
                });
            });
            return all;
        }
        function splitOptionTrans(raw) {
            let idx = raw.indexOf('||');
            if(idx === -1) return { text: raw.trim(), trans: '' };
            return { text: raw.slice(0, idx).trim(), trans: raw.slice(idx + 2).trim() };
        }

        function parseQuestionBlocks(text) {
            text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\u00A0/g, ' ');
            let startRe = /(?:(?:\}\{|><|\[\])\s*)?Câu\s+\d+[\.:]/gi;
            let starts = [], mm;
            while((mm = startRe.exec(text)) !== null) starts.push(mm.index);
            let blocks = starts.length === 0
                ? [text]
                : starts.map((st, i) => text.substring(st, i + 1 < starts.length ? starts[i + 1] : text.length));
            let questions = [];

            blocks.forEach(block => {
                block = block.trim();
                if(!block) return;

                let kind = 'mcq';
                let mk = block.match(/^(\}\{|><|\[\])\s*/);
                if(mk) {
                    kind = (mk[1] === SA_MARKER) ? 'sa' : 'tf';
                    block = block.substring(mk[0].length).trim();
                }
                let isTrueFalse = (kind === 'tf');

                let lines = block.split('\n').map(l => l.trim()).filter(l => l);
                if(lines.length === 0) return;

                let titleLine = lines[0].replace(/^Câu\s+\d+[\.:]\s*/i, '').trim();
                let titleExtra = [];
                let options = [];
                let explanationLines = [];
                let translationLines = [];
                let activeMeta = null;

                if(kind === 'sa') {
                    let answers = [];
                    for(let i = 1; i < lines.length; i++) {
                        let tm = lines[i].match(TRANSLATION_LINE_RE);
                        if(tm) { translationLines.push(tm[1].trim()); activeMeta = 'trans'; continue; }
                        let em = lines[i].match(EXPLANATION_LINE_RE);
                        if(em) { explanationLines.push(em[1].trim()); activeMeta = 'exp'; continue; }
                        let am = lines[i].match(ANSWER_LINE_RE);
                        if(am) { answers.push(...splitShortAnswers(am[1])); activeMeta = null; continue; }
                        if(activeMeta === 'trans') { translationLines.push(lines[i]); continue; }
                        if(activeMeta === 'exp') { explanationLines.push(lines[i]); continue; }
                        if(answers.length === 0) titleExtra.push(lines[i]);
                        else if(/^(\[img:[^\]]+\]\s*)+$/i.test(lines[i])) titleExtra.push(lines[i]);
                    }
                    if(answers.length > 0) {
                        questions.push({ title: [titleLine, ...titleExtra].join('\n'), options: [], isTrueFalse: false, isShortAnswer: true, answers: answers, explanation: explanationLines.join('\n').trim(), translation: translationLines.join('\n').trim() });
                    }
                    return;
                }

                if(isTrueFalse) {
                    for(let i = 1; i < lines.length; i++) {
                        let line = lines[i];
                        let tm = line.match(TRANSLATION_LINE_RE);
                        if(tm) { translationLines.push(tm[1].trim()); activeMeta = 'trans'; continue; }
                        let em = line.match(EXPLANATION_LINE_RE);
                        if(em) { explanationLines.push(em[1].trim()); activeMeta = 'exp'; continue; }
                        let isCorrect = line.startsWith('*');
                        let cleanLine = isCorrect ? line.substring(1).trim() : line;
                        if(/^[a-ea-e][\.\)]/i.test(cleanLine)) {
                            let sp = splitOptionTrans(cleanLine);
                            options.push({ text: sp.text, correct: isCorrect, trans: sp.trans });
                            activeMeta = null;
                        } else if(activeMeta === 'trans') {
                            translationLines.push(line);
                        } else if(activeMeta === 'exp') {
                            explanationLines.push(line);
                        } else if(options.length > 0) {
                            options[options.length - 1].text += " " + line;
                        } else {
                            titleExtra.push(line);
                        }
                    }
                } else {
                    let hasUpperOpts = lines.slice(1).some(l => /^\*?[A-D][\.\)]/.test(l));
                    let subOptRe = hasUpperOpts ? /(\*?[A-D][\.\)].*?)(?=\s+\*?[A-D][\.\)]|$)/g : /(\*?[A-Da-d][\.\)].*?)(?=\s+\*?[A-Da-d][\.\)]|$)/g;
                    let startSubOptRe = hasUpperOpts ? /^\*?[A-D][\.\)]/ : /^\*?[A-Da-d][\.\)]/;
                    let singleOptRe = hasUpperOpts ? /^[A-D][\.\)]/ : /^[A-Da-d][\.\)]/;
                    for(let i = 1; i < lines.length; i++) {
                        let line = lines[i];
                        let tm = line.match(TRANSLATION_LINE_RE);
                        if(tm) { translationLines.push(tm[1].trim()); activeMeta = 'trans'; continue; }
                        let em = line.match(EXPLANATION_LINE_RE);
                        if(em) { explanationLines.push(em[1].trim()); activeMeta = 'exp'; continue; }
                        let subLines = line.match(subOptRe);
                        if(subLines && subLines.length > 1 && startSubOptRe.test(line)) {
                            subLines.forEach(sub => {
                                sub = sub.trim();
                                let isCorrect = sub.startsWith('*');
                                let cleanSub = isCorrect ? sub.substring(1).trim() : sub;
                                let sp = splitOptionTrans(cleanSub);
                                options.push({ text: sp.text, correct: isCorrect, trans: sp.trans });
                            });
                            activeMeta = null;
                        } else {
                            let isCorrect = line.startsWith('*');
                            let cleanLine = isCorrect ? line.substring(1).trim() : line;
                            if(singleOptRe.test(cleanLine)) {
                                let sp = splitOptionTrans(cleanLine);
                                options.push({ text: sp.text, correct: isCorrect, trans: sp.trans });
                                activeMeta = null;
                            } else if(activeMeta === 'trans') {
                                translationLines.push(line);
                            } else if(activeMeta === 'exp') {
                                explanationLines.push(line);
                            } else if(options.length > 0) {
                                options[options.length - 1].text += " " + line;
                            } else {
                                titleExtra.push(line);
                            }
                        }
                    }
                }

                if(options.length > 0) {
                    questions.push({ title: [titleLine, ...titleExtra].join('\n'), options: options, isTrueFalse: isTrueFalse, isShortAnswer: false, explanation: explanationLines.join('\n').trim(), translation: translationLines.join('\n').trim() });
                }
            });
            return questions;
        }

        function shouldNumberContinuously(list) {
            if(currentActiveSetId && appData.sets && appData.sets[currentActiveSetId] && appData.sets[currentActiveSetId].continuousNum) return true;
            return !!(list && list.some(function(q) { return q && q.sectionTitle && /^\s*\[\s*\d+\s*-\s*\d+\s*\]/.test(q.sectionTitle); }));
        }

        function formatSectionDisplayTitle(title) {
            if(!title) return '';
            return String(title).replace(/^\s*\[\s*(\d+\s*-\s*\d+)\s*\]\s*/, 'Phần $1 • ');
        }

        function getSectionTabShortLabel(title, list, secId) {
            if(list && list.length) {
                let firstMatch = list.find(q => q && q.section === secId && q.sectionShortLabel);
                if(firstMatch) return firstMatch.sectionShortLabel;
            }
            let t = String(title || '');
            let m = t.match(/^\s*\[\s*(\d+\s*-\s*\d+)\s*\]/);
            if(m) return m[1].replace(/\s+/g, '');
            if(shouldNumberContinuously(list)) {
                let idxs = [];
                list.forEach((q, i) => { if(q && q.section === secId) idxs.push(i + 1); });
                if(idxs.length > 0) return idxs[0] === idxs[idxs.length - 1] ? `${idxs[0]}` : `${idxs[0]}-${idxs[idxs.length - 1]}`;
            }
            let clean = t.replace(/\[img:[^\]]*\]/gi, '').trim();
            return clean.length > 22 ? clean.substring(0, 20) + '…' : (clean || `Phần ${secId + 1}`);
        }

        function togglePassagePin(btn) {
            let box = btn ? btn.closest('.passage-box') : null;
            if(!box) return;
            box.classList.toggle('is-unpinned');
            let unpinned = box.classList.contains('is-unpinned');
            btn.innerHTML = unpinned ? 'Ghim đầu trang' : 'Đang ghim';
            btn.title = unpinned ? 'Bấm để ghim cố định đoạn văn khi cuộn' : 'Bấm để bỏ ghim đoạn văn';
        }

        function questionsToRawText(questions) {
            let text = "";
            let lastSection = null; let secCount = 0; let hasSections = questions.some(q => q && q.sectionTitle);
            let isCont = shouldNumberContinuously(questions);
            questions.forEach((q, idx) => {
                if(q.sectionTitle && q.section !== lastSection) { text += '\\ ' + q.sectionTitle + '\n\n' + (q.sectionPassage ? q.sectionPassage + '\n\n' : ''); lastSection = q.section; secCount = 0; }
                else if(!q.sectionTitle && q.sectionPassage && q.section !== lastSection) { text += q.sectionPassage + '\n\n'; lastSection = q.section; secCount = 0; }
                secCount++; let displayNum = (hasSections && !isCont) ? secCount : (idx + 1);
                lastSection = q.section;
                if(q.isShortAnswer) {
                    text += `${SA_MARKER}Câu ${displayNum}. ${q.title}\nĐA: ${(q.answers || []).join(' | ')}\n`;
                    if(q.translation && q.translation.trim()) text += `DỊCH: ${q.translation.trim()}\n`;
                    if(q.explanation && q.explanation.trim()) text += `GT: ${q.explanation.trim()}\n`;
                    text += `\n`;
                    return;
                }
                let prefixTag = q.isTrueFalse ? TF_MARKER : "";
                text += `${prefixTag}Câu ${displayNum}. ${q.title}\n`;
                q.options.forEach((opt, oIdx) => {
                    let letter = q.isTrueFalse ? String.fromCharCode(97 + oIdx) + ")" : String.fromCharCode(65 + oIdx) + ".";
                    let cleanOptText = opt.text.replace(/^[*][A-Da-d][\.\)]\s*/, '').replace(/^[A-Da-d][\.\)]\s*/, '').replace(/^[*][a-ea-e][\.\)]\s*/, '').replace(/^[a-ea-e][\.\)]\s*/, '');
                    let star = opt.correct ? "*" : "";
                    let transSuffix = (opt.trans && opt.trans.trim()) ? ` || ${opt.trans.trim()}` : "";
                    text += `${star}${letter} ${cleanOptText}${transSuffix}\n`;
                });
                if(q.translation && q.translation.trim()) text += `DỊCH: ${q.translation.trim()}\n`;
                if(q.explanation && q.explanation.trim()) text += `GT: ${q.explanation.trim()}\n`;
                text += `\n`;
            });
            return text.trim();
        }

        function getQuestionDisplayNum(list, index) {
            if(!list || !list[index]) return index + 1;
            if(list[index].mixedSequential) return index + 1;
            if(shouldNumberContinuously(list)) {
                if(list[index].origQIndex !== undefined) return list[index].origQIndex + 1;
                return index + 1;
            }
            var hasSections = list.some(function(q) { return q && q.sectionTitle; });
            if(!hasSections) return index + 1;
            var sec = list[index].section;
            var count = 0;
            for(var i = 0; i <= index; i++) {
                if(list[i] && list[i].section === sec) count++;
            }
            return count;
        }

        function isNewSection(list, i) {
            return !!(list[i] && list[i].sectionTitle && (i === 0 || list[i - 1].section !== list[i].section));
        }
        function hasNewSectionOrPassage(list, i) {
            return !!(list[i] && (list[i].sectionTitle || list[i].sectionPassage) && (i === 0 || list[i - 1].section !== list[i].section));
        }
        function sectionPassageHtml(q, allowStickyPin = false, extraOpts = null) {
            if (!q || !q.sectionPassage) return '';
            let pinCls = allowStickyPin ? ' pinned-top' : '';
            let pinBtn = allowStickyPin ? `<button type="button" class="passage-pin-btn" onclick="togglePassagePin(this)" title="Bấm để bỏ ghim đoạn văn">Đang ghim</button>` : '';
            let secIdx = (extraOpts && extraOpts.secIdx !== undefined) ? extraOpts.secIdx : (q.section !== undefined ? q.section : 0);
            let zoneAttr = (extraOpts && extraOpts.quizZoneKey) ? ` data-hl-zone="${escapeHtml(extraOpts.quizZoneKey)}"` : '';
            let boxIdAttr = (extraOpts && extraOpts.reviewId) ? ` id="${escapeHtml(extraOpts.reviewId)}"` : '';
            let noteBtn = '';
            let noteDrawer = '';
            if (extraOpts && extraOpts.quizZoneKey) {
                noteBtn = `<button type="button" class="passage-note-btn" id="sec_note_btn_${secIdx}" onclick="togglePassageNoteDrawer(${secIdx})" title="Ghi chú riêng cho đoạn văn này">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                    <span>Ghi chú</span>
                </button>`;
                noteDrawer = `<div class="passage-note-drawer" id="sec_note_drawer_${secIdx}" style="display:none;">
                    <textarea class="q-note-textarea" id="sec_note_input_${secIdx}" placeholder="Ghi chú nhanh ý chính, từ mới của đoạn văn..." oninput="onPassageNoteInput(${secIdx}, this.value)"></textarea>
                    <div class="q-note-drawer-foot">
                        <span>Tự động lưu cùng bài làm</span>
                        <div style="display:flex; gap:6px;">
                            <button type="button" class="pop-pen-mini-btn" onclick="clearPassageNote(${secIdx})">Xóa note</button>
                            <button type="button" class="pop-pen-mini-btn active" onclick="togglePassageNoteDrawer(${secIdx}, false)">Xong</button>
                        </div>
                    </div>
                </div>`;
            }
            let bodyHtml = (extraOpts && extraOpts.reviewZoneHtml !== undefined && extraOpts.reviewZoneHtml !== null)
                ? extraOpts.reviewZoneHtml
                : richText(q.sectionPassage, getImagesForSet(q.srcSetId));
            let reviewNoteHtml = (extraOpts && extraOpts.passageNote)
                ? `<div class="review-note-callout"><b>📝 Ghi chú đoạn văn của bạn:</b> ${escapeHtml(extraOpts.passageNote).replace(/\n/g, '<br>')}</div>`
                : '';
            return `<div class="passage-box${pinCls}"${boxIdAttr}>
                <div class="passage-box-header">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
                    <span>Đoạn văn / Đề bài:</span>
                    <div style="margin-left:auto; display:inline-flex; align-items:center; gap:6px;">
                        ${noteBtn}${pinBtn}
                    </div>
                </div>
                ${noteDrawer}
                <div class="passage-box-body"${zoneAttr}>${bodyHtml}</div>
                ${reviewNoteHtml}
            </div>`;
        }
        function sectionHeadingHtml(q, allowStickyPin = false, extraOpts = null) {
            let h = q && q.sectionTitle ? `<div class="section-heading">${richText(formatSectionDisplayTitle(q.sectionTitle))}</div>` : '';
            h += sectionPassageHtml(q, allowStickyPin, extraOpts);
            return h;
        }

