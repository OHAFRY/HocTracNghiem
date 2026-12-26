        /* ================= GOOGLE TRANSLATE ENGINE ================= */
        let transDebounceTimer = null;
        let transCurrentSource = '';
        let transCurrentResult = '';
        let isSelectingTextInOption = false;

        async function fetchGoogleTranslate(text, sl = 'auto', tl = 'vi') {
            text = (text || '').trim();
            if (!text) return '';
            try {
                let url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(text)}`;
                let res = await fetch(url);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                let data = await res.json();
                if (Array.isArray(data) && Array.isArray(data[0])) {
                    return data[0].map(item => item[0]).filter(Boolean).join('');
                }
            } catch (e1) {
                console.warn('Google Translate API fallback:', e1);
                try {
                    let fbUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${sl === 'auto' ? 'en' : sl}|${tl}`;
                    let fbRes = await fetch(fbUrl);
                    let fbData = await fbRes.json();
                    if (fbData && fbData.responseData && fbData.responseData.translatedText) {
                        return fbData.responseData.translatedText;
                    }
                } catch (e2) {}
            }
            return 'Không thể dịch đoạn này. Vui lòng thử lại!';
        }

        function speakSpeech(text, lang = 'en-US') {
            if (!text) return;
            try {
                if ('speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                    let u = new SpeechSynthesisUtterance(text);
                    u.lang = lang;
                    u.rate = 0.95;
                    window.speechSynthesis.speak(u);
                } else {
                    let audio = new Audio(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`);
                    audio.play();
                }
            } catch (e) {
                console.warn('TTS error:', e);
            }
        }

        /* Xử lý Quick Popover khi bôi đen text (kết hợp Bút nhớ + Google Dịch) */
        function initQuickTranslatePopover() {
            const popover = document.getElementById('translate-quick-popover');
            const popSrc = document.getElementById('trans-pop-source');
            const popRes = document.getElementById('trans-pop-result');
            const popMarkerBar = document.getElementById('trans-pop-marker-bar');
            const popEraseBtn = document.getElementById('trans-pop-erase-sel');
            const btnSpeak = document.getElementById('trans-pop-speak-src');
            const btnCopy = document.getElementById('trans-pop-copy');
            const btnExpand = document.getElementById('trans-pop-expand');
            const btnClose = document.getElementById('trans-pop-close');

            if (!popover) return;

            let lastSelectionText = '';

            function hidePopover() {
                popover.style.display = 'none';
                lastSelectionText = '';
            }

            popover.addEventListener('mousedown', (e) => {
                if (e.target && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'INPUT') {
                    e.preventDefault();
                }
            });

            btnClose.onclick = (e) => {
                e.stopPropagation();
                hidePopover();
            };

            btnSpeak.onclick = (e) => {
                e.stopPropagation();
                if (transCurrentSource) speakSpeech(transCurrentSource, 'en-US');
            };

            btnCopy.onclick = (e) => {
                e.stopPropagation();
                if (transCurrentResult) {
                    navigator.clipboard.writeText(transCurrentResult);
                    btnCopy.innerText = '✓';
                    setTimeout(() => { btnCopy.innerText = '📋'; }, 1500);
                }
            };

            btnExpand.onclick = (e) => {
                e.stopPropagation();
                hidePopover();
                openFloatingTranslatorWithText(transCurrentSource);
            };

            async function handleSelection() {
                let sel = window.getSelection();
                if (!sel || sel.isCollapsed) return;

                let text = sel.toString().trim();
                if (!text || text.length < 1 || text.length > 500) return;

                // Không kích hoạt nếu đang chọn chữ bên trong widget dịch hoặc popover ghi chú
                let anchor = sel.anchorNode;
                let anchorEl = anchor ? (anchor.nodeType === 3 ? anchor.parentElement : anchor) : null;
                if (anchorEl && anchorEl.closest('#trans-floating-widget, #translate-quick-popover, #hl-note-popover, .q-note-drawer, .passage-note-drawer')) {
                    return;
                }

                let range = sel.getRangeAt(0);
                let rect = range.getBoundingClientRect();
                if (!rect || (rect.width === 0 && rect.height === 0)) return;

                let quizScreen = document.getElementById('quiz-screen');
                let inActiveQuiz = !!(quizActive && quizScreen && quizScreen.style.display !== 'none');
                let selZoneInfo = inActiveQuiz ? resolveSelectionToSingleZone(range) : null;

                // Xử lý trực tiếp nếu đang bật Tẩy hoặc Chế độ Tô nhanh trên vùng hợp lệ
                if (selZoneInfo) {
                    if (activeMarkerPen === 'eraser') {
                        eraseQuizHighlightRange(selZoneInfo);
                        sel.removeAllRanges();
                        hidePopover();
                        showToast('Đã xóa đánh dấu trên vùng chọn.');
                        return;
                    }
                    if (markerQuickMode) {
                        applyQuizHighlight(selZoneInfo, activeMarkerPen, activeMarkerColor, '');
                        sel.removeAllRanges();
                        hidePopover();
                        return;
                    }
                }

                if (text === lastSelectionText && popover.style.display === 'block') return;
                lastSelectionText = text;
                transCurrentSource = text;

                if (popMarkerBar) {
                    if (selZoneInfo) {
                        pendingMarkerSelection = selZoneInfo;
                        popMarkerBar.style.display = 'flex';
                        togglePopInlineNoteInput(false);
                        syncMarkerToolbarUI();
                        let overlapsExisting = quizAnnotations.highlights.some(h =>
                            h.zoneKey === selZoneInfo.zoneKey && !(h.endOffset <= selZoneInfo.startOffset || h.startOffset >= selZoneInfo.endOffset)
                        );
                        if (popEraseBtn) popEraseBtn.style.display = overlapsExisting ? 'inline-block' : 'none';
                    } else {
                        pendingMarkerSelection = null;
                        popMarkerBar.style.display = 'none';
                    }
                }

                closeHlNotePopover();

                // Hiển thị Popover
                popSrc.innerText = text.length > 55 ? text.substring(0, 55) + '...' : text;
                popRes.innerHTML = `<span class="trans-pop-loading"><span class="admin-spinner" style="width:14px;height:14px;border-width:2px;display:inline-block;margin:0;"></span> Đang dịch...</span>`;
                popover.style.display = 'block';

                // Định vị Popover theo kích thước thực tế (tránh tràn mép màn hình)
                let popW = popover.offsetWidth || 295;
                let popH = popover.offsetHeight || 150;
                let top = rect.bottom + window.scrollY + 8;
                let left = rect.left + window.scrollX + (rect.width / 2) - (popW / 2);

                if (left < 10) left = 10;
                if (left + popW > window.innerWidth - 10) left = window.innerWidth - popW - 10;
                if (rect.bottom + popH + 14 > window.innerHeight && rect.top > popH + 14) {
                    top = rect.top + window.scrollY - popH - 8;
                }

                popover.style.top = `${top}px`;
                popover.style.left = `${left}px`;

                // Gọi dịch
                let translated = await fetchGoogleTranslate(text, 'auto', 'vi');
                if (transCurrentSource === text) {
                    transCurrentResult = translated;
                    popRes.innerText = translated;
                }
            }

            document.addEventListener('mouseup', () => {
                setTimeout(handleSelection, 80);
            });
            document.addEventListener('touchend', () => {
                setTimeout(handleSelection, 150);
            });

            document.addEventListener('mousedown', (e) => {
                if (!e.target.closest('#translate-quick-popover')) {
                    hidePopover();
                }
                if (!e.target.closest('#hl-note-popover') && !e.target.closest('mark.quiz-hl-mark')) {
                    closeHlNotePopover();
                }
            });

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    hidePopover();
                    closeHlNotePopover();
                }
            });
        }

        /* Cho phép bôi đen text trong đáp án & bấm bút nhớ không làm nhảy radio ngoài ý muốn */
        document.addEventListener('mousedown', function(e) {
            if (e.target.closest('.option-item')) {
                isSelectingTextInOption = false;
            }
        });
        document.addEventListener('mousemove', function(e) {
            if (e.buttons === 1) {
                let sel = window.getSelection();
                if (sel && sel.toString().trim().length > 0) {
                    isSelectingTextInOption = true;
                }
            }
        });
        document.addEventListener('click', function(e) {
            let opt = e.target.closest('.option-item');
            if (opt && isSelectingTextInOption) {
                e.preventDefault();
                e.stopPropagation();
                isSelectingTextInOption = false;
                return;
            }
            if (quizActive && e.target.closest && e.target.closest('#quiz-container mark.quiz-hl-mark, #mobile-passage-sheet-body mark.quiz-hl-mark')) {
                let sel = window.getSelection();
                if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;
                let markEl = e.target.closest('mark.quiz-hl-mark');
                let hlId = markEl ? markEl.getAttribute('data-hl-id') : null;
                if (!hlId) return;
                if (activeMarkerPen === 'eraser') {
                    e.preventDefault();
                    e.stopPropagation();
                    removeHighlightById(hlId);
                    showToast('Đã xóa nét đánh dấu.');
                    return;
                }
                if (!opt) {
                    e.stopPropagation();
                    openHlNotePopoverForMark(hlId, markEl);
                }
            }
        }, true);

        /* Floating Translator Widget */
        function toggleTranslatorWidget() {
            const w = document.getElementById('trans-floating-widget');
            if (!w) return;
            if (w.classList.contains('hidden')) {
                w.classList.remove('hidden');
                w.classList.remove('minimized');
                const inp = document.getElementById('trans-input-text');
                if (inp) inp.focus();
            } else if (w.classList.contains('minimized')) {
                w.classList.remove('minimized');
            } else {
                w.classList.add('hidden');
            }
        }

        function minimizeTranslatorWidget() {
            const w = document.getElementById('trans-floating-widget');
            if (w) w.classList.toggle('minimized');
        }

        function restoreTranslatorWidget() {
            const w = document.getElementById('trans-floating-widget');
            if (w) {
                w.classList.remove('minimized');
                w.classList.remove('hidden');
            }
        }

        function closeTranslatorWidget() {
            const w = document.getElementById('trans-floating-widget');
            if (w) w.classList.add('hidden');
        }

        function openFloatingTranslatorWithText(text) {
            const w = document.getElementById('trans-floating-widget');
            if (w) {
                w.classList.remove('hidden');
                w.classList.remove('minimized');
            }
            const inp = document.getElementById('trans-input-text');
            if (inp) {
                inp.value = text;
                handleWidgetInput();
            }
        }

        function handleWidgetInput() {
            const inp = document.getElementById('trans-input-text');
            const count = document.getElementById('trans-char-count');
            if (!inp) return;
            let val = inp.value;
            if (count) count.innerText = `${val.length} ký tự`;

            clearTimeout(transDebounceTimer);
            if (!val.trim()) {
                document.getElementById('trans-output-text').innerText = 'Bản dịch sẽ hiển thị tại đây...';
                return;
            }
            transDebounceTimer = setTimeout(triggerWidgetTranslate, 350);
        }

        let transWidgetReqSeq = 0;
        async function triggerWidgetTranslate() {
            const inp = document.getElementById('trans-input-text');
            const out = document.getElementById('trans-output-text');
            const sl = document.getElementById('trans-src-lang').value;
            const tl = document.getElementById('trans-tgt-lang').value;
            if (!inp || !out) return;
            let text = inp.value.trim();
            if (!text) {
                transWidgetReqSeq++;
                out.innerText = 'Bản dịch sẽ hiển thị tại đây...';
                return;
            }
            const reqId = ++transWidgetReqSeq;
            out.innerHTML = `<span class="trans-pop-loading"><span class="admin-spinner" style="width:14px;height:14px;border-width:2px;display:inline-block;margin:0;"></span> Đang dịch...</span>`;
            let res = await fetchGoogleTranslate(text, sl, tl);
            if (reqId !== transWidgetReqSeq) return;
            out.innerText = res;
        }

        function clearWidgetInput() {
            const inp = document.getElementById('trans-input-text');
            if (inp) {
                inp.value = '';
                inp.focus();
                handleWidgetInput();
            }
        }

        function swapWidgetLanguages() {
            const sl = document.getElementById('trans-src-lang');
            const tl = document.getElementById('trans-tgt-lang');
            const inp = document.getElementById('trans-input-text');
            const out = document.getElementById('trans-output-text');
            if (!sl || !tl) return;
            let currentSl = sl.value === 'auto' ? 'en' : sl.value;
            let currentTl = tl.value;
            sl.value = currentTl;
            tl.value = currentSl;

            if (out && inp && out.innerText && out.innerText !== 'Bản dịch sẽ hiển thị tại đây...') {
                inp.value = out.innerText;
                triggerWidgetTranslate();
            }
        }

        function speakWidgetInput() {
            const inp = document.getElementById('trans-input-text');
            const sl = document.getElementById('trans-src-lang').value;
            if (inp && inp.value.trim()) {
                speakSpeech(inp.value.trim(), sl === 'vi' ? 'vi-VN' : 'en-US');
            }
        }

        function speakWidgetOutput() {
            const out = document.getElementById('trans-output-text');
            const tl = document.getElementById('trans-tgt-lang').value;
            if (out && out.innerText.trim()) {
                speakSpeech(out.innerText.trim(), tl === 'en' ? 'en-US' : 'vi-VN');
            }
        }

        function copyWidgetOutput() {
            const out = document.getElementById('trans-output-text');
            if (out && out.innerText.trim()) {
                navigator.clipboard.writeText(out.innerText.trim());
                alert('Đã sao chép bản dịch vào bộ nhớ tạm.');
            }
        }

        /* Hỗ trợ kéo thả Widget trên màn hình (Drag & Drop) */
        function initDraggableTranslator() {
            const widget = document.getElementById('trans-floating-widget');
            const header = document.getElementById('trans-widget-header');
            if (!widget || !header) return;

            let isDragging = false, startX, startY, origLeft, origTop;

            function onDragStart(clientX, clientY, target) {
                if (target.closest('button, select')) return;
                isDragging = true;
                let rect = widget.getBoundingClientRect();
                startX = clientX;
                startY = clientY;
                origLeft = rect.left;
                origTop = rect.top;
                widget.style.right = 'auto';
                widget.style.bottom = 'auto';
                widget.style.left = `${origLeft}px`;
                widget.style.top = `${origTop}px`;
            }

            function onDragMove(clientX, clientY) {
                if (!isDragging) return;
                let dx = clientX - startX;
                let dy = clientY - startY;
                let newLeft = Math.max(10, Math.min(window.innerWidth - widget.offsetWidth - 10, origLeft + dx));
                let newTop = Math.max(10, Math.min(window.innerHeight - widget.offsetHeight - 10, origTop + dy));
                widget.style.left = `${newLeft}px`;
                widget.style.top = `${newTop}px`;
            }

            function onDragEnd() { isDragging = false; }

            header.addEventListener('mousedown', (e) => onDragStart(e.clientX, e.clientY, e.target));
            document.addEventListener('mousemove', (e) => onDragMove(e.clientX, e.clientY));
            document.addEventListener('mouseup', onDragEnd);

            header.addEventListener('touchstart', (e) => {
                if (e.touches && e.touches[0]) onDragStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
            }, { passive: true });
            document.addEventListener('touchmove', (e) => {
                if (isDragging && e.touches && e.touches[0]) onDragMove(e.touches[0].clientX, e.touches[0].clientY);
            }, { passive: true });
            document.addEventListener('touchend', onDragEnd);
        }

        function setupTranslator() {
            initQuickTranslatePopover();
            initDraggableTranslator();
        }
        if (document.readyState === 'loading') {
            window.addEventListener('DOMContentLoaded', setupTranslator);
        } else {
            setupTranslator();
        }

