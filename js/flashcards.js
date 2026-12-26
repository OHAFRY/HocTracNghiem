            /* ================= FLASHCARD LOGIC ================= */
        let flashcardQuestions = [];
        let currentFcIndex = 0;
        let fcMastered = {};
        let currentFcFilter = 'all';

        function shuffleFcCardOptions(list) {
            return list.map(q => {
                let copy = JSON.parse(JSON.stringify(q));
                if(!copy.isTrueFalse && !copy.isShortAnswer && Array.isArray(copy.options)) {
                    copy.options = shuffleArray(copy.options);
                }
                return copy;
            });
        }

        function startFlashcardMode(setId) {
            if (!requireAuth()) return;
            if(!setId) setId = currentActiveSetId;
            if(!setId || !appData.sets[setId]) return;
            let s = appData.sets[setId];
            if (!canCurrentUserViewSet(s)) return;
            if (s.type === 'formula') { openFormulaDemo(setId, 'flashcard'); return; }
            currentActiveSetId = setId;
            let allQ = parseRawData(s.rawText || '');
            if(allQ.length === 0) return alert('Bộ đề này chưa có câu hỏi nào hợp lệ!');

            allQ = shuffleFcCardOptions(allQ);
            let isRanged = !!(s.shuffleParts || s.shuffleAllQuestions) || allQ.some(q => q && q.sectionTitle && /^\s*\[\s*\d+\s*-\s*\d+\s*\]/.test(q.sectionTitle));
            flashcardQuestions = isRanged ? shuffleArray(allQ) : allQ;
            currentFcIndex = 0;
            currentFcFilter = 'all';

            if(timerInterval) { clearInterval(timerInterval); timerInterval = null; }
            let topBarFc = document.getElementById('quiz-progress-top-bar'); if(topBarFc) topBarFc.style.display = 'none';
            if(document.body.classList.contains('focus-mode')) toggleFocusMode(false);
            document.getElementById('manage-screen').style.display = 'none';
            document.getElementById('setup-screen').style.display = 'none';
            document.getElementById('quiz-screen').style.display = 'none';
            document.getElementById('result-screen').style.display = 'none';
            document.getElementById('flashcard-screen').style.display = 'block';

            document.getElementById('fc-set-name').innerText = s.name;
            buildFcSectionFilter(allQ);
            renderFlashcard();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function getFilteredFcQuestions() {
            if(currentFcFilter === 'all') return flashcardQuestions;
            return flashcardQuestions.filter(q => q.section === currentFcFilter);
        }

        function buildFcSectionFilter(questions) {
            let bar = document.getElementById('fc-section-bar');
            if(!bar) return;
            bar.innerHTML = '';
            
            let sections = [];
            let secMap = {};
            questions.forEach(q => {
                if(q.sectionTitle && !secMap[q.section]) {
                    secMap[q.section] = true;
                    let count = questions.filter(x => x.section === q.section).length;
                    sections.push({ id: q.section, title: q.sectionTitle, count: count });
                }
            });

            if(sections.length <= 1) {
                bar.style.display = 'none';
                return;
            }

            bar.style.display = 'flex';
            let allBtn = document.createElement('button');
            allBtn.className = 'fc-sec-pill' + (currentFcFilter === 'all' ? ' active' : '');
            allBtn.innerText = `Tất cả (${questions.length})`;
            allBtn.onclick = () => setFcSectionFilter('all');
            bar.appendChild(allBtn);

            sections.forEach(sec => {
                let btn = document.createElement('button');
                btn.className = 'fc-sec-pill' + (currentFcFilter === sec.id ? ' active' : '');
                let cleanTitle = String(sec.title).replace(/\[img:[^\]]*\]/gi, '').trim();
                btn.innerText = `${cleanTitle} (${sec.count})`;
                btn.onclick = () => setFcSectionFilter(sec.id);
                bar.appendChild(btn);
            });
        }

        function setFcSectionFilter(filterId) {
            currentFcFilter = filterId;
            currentFcIndex = 0;
            buildFcSectionFilter(flashcardQuestions);
            renderFlashcard();
        }

        function renderFlashcard() {
            let list = getFilteredFcQuestions();
            if(list.length === 0) return;
            if(currentFcIndex < 0) currentFcIndex = 0;
            if(currentFcIndex >= list.length) currentFcIndex = list.length - 1;

            let q = list[currentFcIndex];
            let card = document.getElementById('fc-card');
            if(card) card.classList.remove('flipped');

            let progressPercent = ((currentFcIndex + 1) / list.length) * 100;
            let pBar = document.getElementById('fc-progress-bar');
            if(pBar) pBar.style.width = progressPercent + '%';

            let countBadge = document.getElementById('fc-counter-badge');
            if(countBadge) countBadge.innerText = `Câu ${currentFcIndex + 1} / ${list.length}`;

            let secName = q.sectionTitle ? String(q.sectionTitle).replace(/\[img:[^\]]*\]/gi, '').trim() : '';
            let typeTag = q.isTrueFalse ? 'Đúng / Sai' : (q.isShortAnswer ? 'Trả lời ngắn' : 'Trắc nghiệm');
            let secTag = document.getElementById('fc-section-tag');
            if(secTag) secTag.innerText = secName ? `${secName} • ${typeTag}` : typeTag;

            let frontTitle = document.getElementById('fc-front-title');
            if(frontTitle) {
                let passBox = q.sectionPassage
                    ? `<div onclick="event.stopPropagation()" style="max-height:145px; overflow-y:auto; font-size:0.86rem; line-height:1.55; text-align:left; background:rgba(150,150,150,0.08); border-left:3px solid var(--accent-color); border-radius:10px; padding:10px 12px; margin-bottom:12px;">${richText(q.sectionPassage)}</div>`
                    : '';
                frontTitle.innerHTML = passBox + richText(q.title);
            }

            let backHtml = '';
            if(q.isShortAnswer) {
                backHtml = `<div class="fc-back-highlight">
                    <div style="font-size: 13px; font-weight:700; color:#059669; margin-bottom:6px;">ĐÁP ÁN CHẤP NHẬN:</div>
                    <div style="font-size: 1.3rem; font-weight: 800; color:#10b981;">${(q.answers || []).map(a => escapeHtml(a)).join('  |  ')}</div>
                </div>`;
            } else if(q.isTrueFalse) {
                backHtml = `<div class="fc-back-tf-list">`;
                (q.options || []).forEach((opt, idx) => {
                    let letter = String.fromCharCode(97 + idx);
                    let clean = opt.text.replace(/^[*][a-ea-e][\.\)]\s*/i, '').replace(/^[a-ea-e][\.\)]\s*/i, '');
                    let isCorr = opt.correct;
                    backHtml += `<div class="fc-back-tf-item ${isCorr ? 'tf-item-true' : 'tf-item-false'}">
                        <span><b>${letter}.</b> ${richText(clean)}</span>
                        <b style="color:${isCorr ? '#10b981' : '#ef4444'}; font-size:14px; white-space:nowrap;">${isCorr ? '✓ ĐÚNG' : '✗ SAI'}</b>
                    </div>`;
                });
                backHtml += `</div>`;
            } else {
                let correctOpt = null;
                let correctLetter = '';
                (q.options || []).forEach((opt, idx) => {
                    if(opt.correct) {
                        correctOpt = opt;
                        correctLetter = String.fromCharCode(65 + idx);
                    }
                });
                let cleanCorrect = correctOpt ? correctOpt.text.replace(/^[A-Da-d][\.\)]\s*/, '') : '';
                backHtml = `
                    <div class="fc-back-correct-box">
                        <div style="font-size: 11px; font-weight: 700; color: #059669; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.5px;">✓ ĐÁP ÁN CHÍNH XÁC</div>
                        <div style="font-size: 1.22rem; font-weight: 800; color: #10b981; line-height: 1.4;">
                            <span style="display:inline-block; background:#10b981; color:#fff; border-radius:8px; padding:2px 10px; margin-right:8px;">${correctLetter}</span>
                            ${richText(cleanCorrect)}
                        </div>
                    </div>
                    <div class="fc-back-options-preview">
                `;
                (q.options || []).forEach((opt, idx) => {
                    let letStr = String.fromCharCode(65 + idx);
                    let clean = opt.text.replace(/^[A-Da-d][\.\)]\s*/, '');
                    let isRight = opt.correct;
                    backHtml += `<div class="fc-mini-opt ${isRight ? 'is-correct' : ''}">
                        <b>${letStr}.</b> ${richText(clean)}
                    </div>`;
                });
                backHtml += `</div>`;
            }

            if(q.explanation) {
                backHtml += `<div class="q-explain-box" style="margin-top:10px; text-align:left;"><b>Giải thích:</b> ${richText(q.explanation)}</div>`;
            }

            let backEl = document.getElementById('fc-back-content');
            if(backEl) backEl.innerHTML = backHtml;

            let prevBtn = document.getElementById('fc-prev-btn');
            if(prevBtn) prevBtn.disabled = (currentFcIndex === 0);
            let nextBtn = document.getElementById('fc-next-btn');
            if(nextBtn) nextBtn.disabled = (currentFcIndex === list.length - 1);

            let key = getQuestionFingerprint(q, currentActiveSetId);
            let isMastered = !!fcMastered[key];
            let masterBtn = document.getElementById('fc-master-btn');
            if(masterBtn) {
                masterBtn.innerHTML = isMastered 
                    ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="#10b981" stroke="#10b981" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> <span style="color:#10b981; font-weight:700;">Đã thuộc câu này</span>`
                    : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> <span>Đánh dấu đã thuộc</span>`;
            }

            typesetMath();
        }

        function flipFlashcard() {
            let card = document.getElementById('fc-card');
            if(card) card.classList.toggle('flipped');
        }

        function nextFlashcard() {
            let list = getFilteredFcQuestions();
            if(currentFcIndex < list.length - 1) {
                currentFcIndex++;
                renderFlashcard();
            }
        }

        function prevFlashcard() {
            if(currentFcIndex > 0) {
                currentFcIndex--;
                renderFlashcard();
            }
        }

        function shuffleFlashcards() {
            flashcardQuestions = shuffleArray(shuffleFcCardOptions(flashcardQuestions));
            currentFcIndex = 0;
            renderFlashcard();
            showToast('Đã trộn ngẫu nhiên câu hỏi & đáp án Flashcard!');
        }

        function toggleFcMastered() {
            let list = getFilteredFcQuestions();
            let q = list[currentFcIndex];
            if(!q) return;
            let key = getQuestionFingerprint(q, currentActiveSetId);
            fcMastered[key] = !fcMastered[key];
            renderFlashcard();
            if(fcMastered[key]) showToast('Đã đánh dấu thuộc câu này.');
        }

        // Bàn phím điều khiển Flashcard
        document.addEventListener('keydown', (e) => {
            if(e.ctrlKey || e.metaKey || e.altKey) return;
            let ae = document.activeElement;
            if(ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable)) return;
            let modalOpen = Array.from(document.querySelectorAll('.custom-auth-modal-overlay, .gp-sa-keypad')).some(m => m.style.display && m.style.display !== 'none');
            if(modalOpen) return;
            let fcScreen = document.getElementById('flashcard-screen');
            if(fcScreen && fcScreen.style.display !== 'none') {
                if(e.code === 'Space') {
                    e.preventDefault();
                    flipFlashcard();
                } else if(e.code === 'ArrowRight') {
                    e.preventDefault();
                    nextFlashcard();
                } else if(e.code === 'ArrowLeft') {
                    e.preventDefault();
                    prevFlashcard();
                }
            }
        });

