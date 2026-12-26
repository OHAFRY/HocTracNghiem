        /* ================= HỆ THỐNG BÚT NHỚ & GHI CHÚ TRONG BÀI THI ================= */
        const MARKER_PEN_META = {
            highlight: 'Dạ quang',
            underline: 'Gạch chân',
            wavy: 'Gợn sóng',
            strike: 'Gạch bỏ',
            eraser: 'Tẩy'
        };
        const MARKER_COLOR_META = {
            yellow: 'Vàng',
            green: 'Xanh lá',
            blue: 'Xanh dương',
            pink: 'Hồng',
            purple: 'Tím',
            orange: 'Cam'
        };
        const MARKER_COLOR_ORDER = ['yellow', 'green', 'blue', 'pink', 'purple', 'orange'];

        let activeMarkerPen = 'highlight';
        let activeMarkerColor = 'yellow';
        let markerQuickMode = false;
        let quizAnnotations = { highlights: [], qNotes: {}, passageNotes: {}, nextId: 1 };
        let pendingMarkerSelection = null;
        let activeEditingHlId = null;
        let lastResultNotesSnapshot = null;
        let activeResultNoteFilter = 'all';

        function resetQuizAnnotations(clearResultPanel = true) {
            quizAnnotations = { highlights: [], qNotes: {}, passageNotes: {}, nextId: 1 };
            pendingMarkerSelection = null;
            activeEditingHlId = null;
            closeHlNotePopover();
            let liveDrawer = document.getElementById('marker-live-drawer');
            if (liveDrawer) { liveDrawer.style.display = 'none'; liveDrawer.innerHTML = ''; }
            if (clearResultPanel) {
                lastResultNotesSnapshot = null;
                let resSum = document.getElementById('result-notes-summary');
                if (resSum) { resSum.style.display = 'none'; resSum.innerHTML = ''; }
            }
            syncMarkerToolbarUI();
            updateMarkerTotalCount();
        }

        function syncMarkerToolbarUI() {
            document.querySelectorAll('#quiz-marker-bar .marker-pen-btn').forEach(btn => {
                btn.classList.toggle('active', btn.getAttribute('data-pen') === activeMarkerPen);
            });
            document.querySelectorAll('#quiz-marker-bar .marker-color-dot').forEach(dot => {
                dot.classList.toggle('active', dot.getAttribute('data-color') === activeMarkerColor);
            });
            document.querySelectorAll('#trans-pop-marker-bar .pop-pen-mini-btn[data-pop-pen]').forEach(btn => {
                btn.classList.toggle('active', btn.getAttribute('data-pop-pen') === (activeMarkerPen === 'eraser' ? 'highlight' : activeMarkerPen));
            });
            let qBtn = document.getElementById('marker-quick-mode-btn');
            let qDot = document.getElementById('marker-quick-dot');
            let qLbl = document.getElementById('marker-quick-label');
            if (qBtn) qBtn.classList.toggle('active', markerQuickMode);
            if (qDot) qDot.innerText = markerQuickMode ? '●' : '○';
            if (qLbl) qLbl.innerText = markerQuickMode ? 'Tô nhanh: Bật' : 'Tô nhanh: Tắt';

            let scr = document.getElementById('quiz-screen');
            if (scr) {
                scr.classList.toggle('quick-mark-on', markerQuickMode);
                scr.classList.toggle('eraser-mode-on', activeMarkerPen === 'eraser');
            }
            updateQuickMarkFloatPill();
        }

        function updateQuickMarkFloatPill() {
            let pill = document.getElementById('quick-mark-float-pill');
            let info = document.getElementById('quick-mark-float-info');
            if (!pill) return;
            let bar = document.getElementById('quiz-marker-bar');
            let scr = document.getElementById('quiz-screen');
            let isQuizVisible = quizActive && scr && scr.style.display !== 'none';
            let barScrolledOut = false;
            if (bar && isQuizVisible) {
                let r = bar.getBoundingClientRect();
                barScrolledOut = r.bottom < 0;
            }
            if (isQuizVisible && markerQuickMode && barScrolledOut) {
                if (info) {
                    let penName = MARKER_PEN_META[activeMarkerPen] || 'Dạ quang';
                    let colName = activeMarkerPen === 'eraser' ? 'Bấm nét để xóa' : (MARKER_COLOR_META[activeMarkerColor] || 'Vàng');
                    info.innerText = `Tô nhanh: ${penName} • ${colName}`;
                }
                pill.classList.add('show');
            } else {
                pill.classList.remove('show');
            }
        }

        if (!window.__markerScrollPillBound) {
            window.__markerScrollPillBound = true;
            window.addEventListener('scroll', updateQuickMarkFloatPill, { passive: true });
        }

        function setMarkerPen(penKey, fromPopover = false) {
            if (!MARKER_PEN_META[penKey]) return;
            activeMarkerPen = penKey;
            syncMarkerToolbarUI();
            if (!fromPopover && penKey === 'eraser') {
                showToast('Đã chọn Tẩy: bấm vào chữ đã đánh dấu để xóa');
            }
        }

        function setMarkerColor(colorKey) {
            if (!MARKER_COLOR_META[colorKey]) return;
            activeMarkerColor = colorKey;
            if (activeMarkerPen === 'eraser') activeMarkerPen = 'highlight';
            syncMarkerToolbarUI();
        }

        function cycleQuickMarkerColor() {
            let idx = MARKER_COLOR_ORDER.indexOf(activeMarkerColor);
            let nextColor = MARKER_COLOR_ORDER[(idx + 1) % MARKER_COLOR_ORDER.length];
            setMarkerColor(nextColor);
        }

        function toggleQuickMarkMode(forceVal) {
            markerQuickMode = (typeof forceVal === 'boolean') ? forceVal : !markerQuickMode;
            if (markerQuickMode && activeMarkerPen === 'eraser') activeMarkerPen = 'highlight';
            syncMarkerToolbarUI();
            if (markerQuickMode) {
                let pop = document.getElementById('translate-quick-popover');
                if (pop) pop.style.display = 'none';
                showToast('Đã bật Tô nhanh: bôi đen chữ là đánh dấu ngay!');
            }
        }

        function getTotalAnnotationCount() {
            let hlCount = (quizAnnotations.highlights || []).length;
            let qnCount = Object.values(quizAnnotations.qNotes || {}).filter(v => String(v || '').trim().length > 0).length;
            let pnCount = Object.values(quizAnnotations.passageNotes || {}).filter(v => String(v || '').trim().length > 0).length;
            return hlCount + qnCount + pnCount;
        }

        function updateMarkerTotalCount() {
            let badge = document.getElementById('marker-total-badge');
            if (badge) badge.innerText = String(getTotalAnnotationCount());
            let drawer = document.getElementById('marker-live-drawer');
            if (drawer && drawer.style.display !== 'none') {
                renderMarkerLiveDrawer();
            }
        }

        function findZoneElement(zoneKey) {
            if (!zoneKey) return null;
            return document.querySelector(`#quiz-container [data-hl-zone="${CSS.escape(zoneKey)}"]`);
        }

        function collectZoneTextNodes(zoneEl) {
            let nodes = [];
            if (!zoneEl) return nodes;
            let walker = document.createTreeWalker(zoneEl, NodeFilter.SHOW_TEXT, {
                acceptNode: function(node) {
                    if (!node.nodeValue || node.nodeValue.length === 0) return NodeFilter.FILTER_REJECT;
                    let p = node.parentElement;
                    if (p && p.closest('mjx-container, .MJX_Assistive_MathML, script, style, button, input, svg')) {
                        return NodeFilter.FILTER_REJECT;
                    }
                    return NodeFilter.FILTER_ACCEPT;
                }
            });
            let n;
            while ((n = walker.nextNode())) nodes.push(n);
            return nodes;
        }

        function getZonePlainText(zoneEl) {
            return collectZoneTextNodes(zoneEl).map(n => n.nodeValue).join('');
        }

        function renderAllMatchingZones(zoneKey) {
            if (!zoneKey) return;
            let sel = `#quiz-container [data-hl-zone="${CSS.escape(zoneKey)}"], #mobile-passage-sheet-body[data-hl-zone="${CSS.escape(zoneKey)}"]`;
            document.querySelectorAll(sel).forEach(el => renderZoneHighlights(el, zoneKey));
        }
        function resolveSelectionToSingleZone(range) {
            if (!range || range.collapsed) return null;
            let qc = document.getElementById('quiz-container');
            let mb = document.getElementById('mobile-passage-sheet-body');
            if (!qc && !mb) return null;

            function getZoneOf(node) {
                if (!node) return null;
                let el = node.nodeType === 3 ? node.parentElement : node;
                if (!el || ((!qc || !qc.contains(el)) && (!mb || !mb.contains(el)))) return null;
                return el.closest('[data-hl-zone]');
            }

            let zStart = getZoneOf(range.startContainer);
            let zEnd = getZoneOf(range.endContainer);
            let zoneEl = zStart || zEnd;
            if (!zoneEl) return null;
            if (zStart && zEnd && zStart !== zEnd) return null;

            let workRange = range.cloneRange();
            if (!zStart && zEnd) {
                let startEl = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer;
                let wrap = zEnd.closest('.option-item, .tf-item-row, .question-title, .passage-box, #mobile-passage-sheet-body');
                if (!wrap || !startEl || !wrap.contains(startEl)) return null;
                workRange.setStart(zEnd, 0);
            } else if (zStart && !zEnd) {
                let endEl = range.endContainer.nodeType === 3 ? range.endContainer.parentElement : range.endContainer;
                let wrap = zStart.closest('.option-item, .tf-item-row, .question-title, .passage-box, #mobile-passage-sheet-body');
                if (!wrap || !endEl || !wrap.contains(endEl)) return null;
                workRange.setEnd(zStart, zStart.childNodes.length);
            }

            let nodes = collectZoneTextNodes(zoneEl);
            if (!nodes.length) return null;

            function boundaryToCharOffset(container, offset) {
                let pos = 0;
                for (let i = 0; i < nodes.length; i++) {
                    let tn = nodes[i];
                    if (tn === container) return pos + Math.max(0, Math.min(tn.nodeValue.length, offset));
                    pos += tn.nodeValue.length;
                }
                let bRange = document.createRange();
                bRange.selectNodeContents(zoneEl);
                try {
                    bRange.setEnd(container, offset);
                } catch(e) {
                    return 0;
                }
                let sum = 0;
                for (let i = 0; i < nodes.length; i++) {
                    let tn = nodes[i];
                    try {
                        if (bRange.comparePoint(tn, tn.nodeValue.length) <= 0) {
                            sum += tn.nodeValue.length;
                        }
                    } catch(e) {}
                }
                return sum;
            }

            let sOff = boundaryToCharOffset(workRange.startContainer, workRange.startOffset);
            let eOff = boundaryToCharOffset(workRange.endContainer, workRange.endOffset);
            if (eOff <= sOff) return null;

            let plain = nodes.map(n => n.nodeValue).join('');
            let slice = plain.slice(sOff, eOff);
            let leadTrim = slice.length - slice.trimStart().length;
            let trailTrim = slice.length - slice.trimEnd().length;
            sOff += leadTrim;
            eOff -= trailTrim;
            if (eOff <= sOff) return null;

            return {
                zoneEl: zoneEl,
                zoneKey: zoneEl.getAttribute('data-hl-zone'),
                startOffset: sOff,
                endOffset: eOff,
                text: plain.slice(sOff, eOff)
            };
        }

        function unwrapZoneMarks(zoneEl) {
            if (!zoneEl) return;
            let marks = zoneEl.querySelectorAll('mark.quiz-hl-mark');
            marks.forEach(m => {
                let p = m.parentNode;
                if (!p) return;
                while (m.firstChild) p.insertBefore(m.firstChild, m);
                p.removeChild(m);
            });
            zoneEl.normalize();
        }

        function renderZoneHighlights(zoneEl, zoneKey) {
            if (!zoneEl) return;
            unwrapZoneMarks(zoneEl);
            let list = quizAnnotations.highlights
                .filter(h => h.zoneKey === zoneKey && h.endOffset > h.startOffset)
                .sort((a, b) => a.startOffset - b.startOffset);
            if (!list.length) return;

            let textNodes = collectZoneTextNodes(zoneEl);
            let hlIdx = 0;
            let acc = 0;

            for (let i = 0; i < textNodes.length && hlIdx < list.length; i++) {
                let node = textNodes[i];
                let nodeStart = acc;
                let nodeLen = node.nodeValue.length;
                let nodeEnd = nodeStart + nodeLen;
                acc = nodeEnd;

                while (hlIdx < list.length && list[hlIdx].endOffset <= nodeStart) hlIdx++;
                let cursor = node;
                let cursorGlobalStart = nodeStart;

                while (hlIdx < list.length && list[hlIdx].startOffset < nodeEnd) {
                    let h = list[hlIdx];
                    let segStart = Math.max(cursorGlobalStart, h.startOffset);
                    let segEnd = Math.min(nodeEnd, h.endOffset);
                    if (segEnd <= segStart) { hlIdx++; continue; }

                    let localStart = segStart - cursorGlobalStart;
                    let localEnd = segEnd - cursorGlobalStart;
                    if (localStart > 0) {
                        cursor = cursor.splitText(localStart);
                        cursorGlobalStart += localStart;
                        localEnd -= localStart;
                    }
                    let afterNode = null;
                    if (localEnd < cursor.nodeValue.length) {
                        afterNode = cursor.splitText(localEnd);
                    }

                    let mark = document.createElement('mark');
                    mark.className = 'quiz-hl-mark' + (h.note ? ' has-note' : '');
                    mark.setAttribute('data-hl-id', String(h.id));
                    mark.setAttribute('data-pen', h.pen);
                    mark.setAttribute('data-color', h.color);
                    if (h.note) mark.title = 'Ghi chú: ' + h.note;
                    cursor.parentNode.insertBefore(mark, cursor);
                    mark.appendChild(cursor);

                    if (afterNode) {
                        cursor = afterNode;
                        cursorGlobalStart += localEnd;
                        if (h.endOffset <= nodeEnd) hlIdx++;
                    } else {
                        break;
                    }
                }
            }
        }

        function parseZoneKeyMeta(zoneKey) {
            let mSec = String(zoneKey || '').match(/^sec:(\d+):passage$/);
            if (mSec) {
                let secIdx = parseInt(mSec[1], 10);
                let firstQ = (activeQuizQuestions || []).find(q => (q.section !== undefined ? q.section : 0) === secIdx);
                let secLbl = firstQ && firstQ.sectionTitle
                    ? getSectionTabShortLabel(firstQ.sectionTitle, activeQuizQuestions, secIdx)
                    : String(secIdx + 1);
                return { kind: 'passage', secIdx: secIdx, qIndex: null, optIndex: null, locLabel: `Đoạn văn (${secLbl})`, jumpId: `rev_sec_${secIdx}` };
            }
            let mQ = String(zoneKey || '').match(/^q:(\d+):(title|opt|tf)(?::(\d+))?$/);
            if (mQ) {
                let qIndex = parseInt(mQ[1], 10);
                let part = mQ[2];
                let optIdx = mQ[3] !== undefined ? parseInt(mQ[3], 10) : null;
                let q = activeQuizQuestions && activeQuizQuestions[qIndex];
                let dispNum = getQuestionDisplayNum(activeQuizQuestions, qIndex);
                let loc = `Câu ${dispNum}`;
                if (part === 'opt' && optIdx !== null) loc += ` • Đáp án ${String.fromCharCode(65 + optIdx)}`;
                else if (part === 'tf' && optIdx !== null) loc += ` • Ý ${String.fromCharCode(97 + optIdx)}`;
                return { kind: part, secIdx: q ? (q.section !== undefined ? q.section : 0) : 0, qIndex: qIndex, optIndex: optIdx, locLabel: loc, jumpId: `rev_q_${qIndex}` };
            }
            return { kind: 'other', secIdx: 0, qIndex: null, optIndex: null, locLabel: 'Ghi chú', jumpId: '' };
        }

        function spliceHighlightInterval(zoneEl, zoneKey, s, e, newRecord) {
            let plain = zoneEl ? getZonePlainText(zoneEl) : '';
            let updated = [];
            let carriedNote = '';
            quizAnnotations.highlights.forEach(h => {
                if (h.zoneKey !== zoneKey) { updated.push(h); return; }
                if (h.endOffset <= s || h.startOffset >= e) {
                    updated.push(h);
                    return;
                }
                if (newRecord && !newRecord.note && h.startOffset === s && h.endOffset === e && h.note) {
                    carriedNote = h.note;
                }
                if (h.startOffset < s) {
                    updated.push({
                        ...h,
                        endOffset: s,
                        text: plain ? plain.slice(h.startOffset, s) : h.text
                    });
                }
                if (h.endOffset > e) {
                    let hasLeft = h.startOffset < s;
                    updated.push({
                        ...h,
                        id: hasLeft ? ('hl_' + (quizAnnotations.nextId++)) : h.id,
                        note: hasLeft ? '' : h.note,
                        startOffset: e,
                        text: plain ? plain.slice(e, h.endOffset) : h.text
                    });
                }
            });
            if (newRecord) {
                if (!newRecord.note && carriedNote) newRecord.note = carriedNote;
                updated.push(newRecord);
            }
            quizAnnotations.highlights = updated;
        }

        function applyQuizHighlight(selInfo, pen, color, noteText = '') {
            if (!selInfo || !selInfo.zoneEl || !selInfo.zoneKey) return null;
            let usePen = (pen && pen !== 'eraser') ? pen : 'highlight';
            let useColor = MARKER_COLOR_META[color] ? color : 'yellow';
            let meta = parseZoneKeyMeta(selInfo.zoneKey);
            let rec = {
                id: 'hl_' + (quizAnnotations.nextId++),
                zoneKey: selInfo.zoneKey,
                startOffset: selInfo.startOffset,
                endOffset: selInfo.endOffset,
                text: selInfo.text,
                pen: usePen,
                color: useColor,
                note: String(noteText || '').trim(),
                secIdx: meta.secIdx,
                qIndex: meta.qIndex,
                locLabel: meta.locLabel
            };
            spliceHighlightInterval(selInfo.zoneEl, selInfo.zoneKey, selInfo.startOffset, selInfo.endOffset, rec);
            renderAllMatchingZones(selInfo.zoneKey);
            updateMarkerTotalCount();
            saveSession();
            return rec;
        }

        function eraseQuizHighlightRange(selInfo) {
            if (!selInfo || !selInfo.zoneEl || !selInfo.zoneKey) return;
            spliceHighlightInterval(selInfo.zoneEl, selInfo.zoneKey, selInfo.startOffset, selInfo.endOffset, null);
            renderAllMatchingZones(selInfo.zoneKey);
            updateMarkerTotalCount();
            saveSession();
        }

        function findHighlightById(hlId) {
            return quizAnnotations.highlights.find(h => String(h.id) === String(hlId)) || null;
        }

        function removeHighlightById(hlId) {
            let item = findHighlightById(hlId);
            if (!item) return;
            quizAnnotations.highlights = quizAnnotations.highlights.filter(h => String(h.id) !== String(hlId));
            renderAllMatchingZones(item.zoneKey);
            if (String(activeEditingHlId) === String(hlId)) closeHlNotePopover();
            updateMarkerTotalCount();
            saveSession();
        }

        function toggleQuestionNoteDrawer(qIndex, forceOpen) {
            let drawer = document.getElementById(`q_note_drawer_${qIndex}`);
            if (!drawer) return;
            let show = (typeof forceOpen === 'boolean') ? forceOpen : (drawer.style.display === 'none' || !drawer.style.display);
            drawer.style.display = show ? 'block' : 'none';
            if (show) {
                let inp = document.getElementById(`q_note_input_${qIndex}`);
                if (inp) setTimeout(() => inp.focus(), 20);
            }
        }

        function onQuestionNoteInput(qIndex, val) {
            let txt = String(val || '');
            if (txt.trim()) quizAnnotations.qNotes[qIndex] = txt;
            else delete quizAnnotations.qNotes[qIndex];
            let btn = document.getElementById(`q_note_btn_${qIndex}`);
            if (btn) btn.classList.toggle('has-note', !!txt.trim());
            updateMarkerTotalCount();
            saveSession();
        }

        function clearQuestionNote(qIndex) {
            delete quizAnnotations.qNotes[qIndex];
            let inp = document.getElementById(`q_note_input_${qIndex}`);
            if (inp) inp.value = '';
            let btn = document.getElementById(`q_note_btn_${qIndex}`);
            if (btn) btn.classList.remove('has-note');
            toggleQuestionNoteDrawer(qIndex, false);
            updateMarkerTotalCount();
            saveSession();
        }

        function togglePassageNoteDrawer(secIdx, forceOpen) {
            let drawer = document.getElementById(`sec_note_drawer_${secIdx}`);
            if (!drawer) return;
            let show = (typeof forceOpen === 'boolean') ? forceOpen : (drawer.style.display === 'none' || !drawer.style.display);
            drawer.style.display = show ? 'block' : 'none';
            if (show) {
                let inp = document.getElementById(`sec_note_input_${secIdx}`);
                if (inp) setTimeout(() => inp.focus(), 20);
            }
        }

        function onPassageNoteInput(secIdx, val) {
            let txt = String(val || '');
            if (txt.trim()) quizAnnotations.passageNotes[secIdx] = txt;
            else delete quizAnnotations.passageNotes[secIdx];
            let btn = document.getElementById(`sec_note_btn_${secIdx}`);
            if (btn) btn.classList.toggle('has-note', !!txt.trim());
            updateMarkerTotalCount();
            saveSession();
        }

        function clearPassageNote(secIdx) {
            delete quizAnnotations.passageNotes[secIdx];
            let inp = document.getElementById(`sec_note_input_${secIdx}`);
            if (inp) inp.value = '';
            let btn = document.getElementById(`sec_note_btn_${secIdx}`);
            if (btn) btn.classList.remove('has-note');
            togglePassageNoteDrawer(secIdx, false);
            updateMarkerTotalCount();
            saveSession();
        }

        function restoreAnnotationsInQuizDOM(savedAnn) {
            if (!savedAnn || typeof savedAnn !== 'object') return;
            quizAnnotations = {
                highlights: Array.isArray(savedAnn.highlights) ? savedAnn.highlights : [],
                qNotes: savedAnn.qNotes && typeof savedAnn.qNotes === 'object' ? savedAnn.qNotes : {},
                passageNotes: savedAnn.passageNotes && typeof savedAnn.passageNotes === 'object' ? savedAnn.passageNotes : {},
                nextId: savedAnn.nextId || 1
            };
            let zonesTouched = new Set();
            quizAnnotations.highlights.forEach(h => { if (h && h.zoneKey) zonesTouched.add(h.zoneKey); });
            zonesTouched.forEach(zk => {
                let zEl = findZoneElement(zk);
                if (zEl) renderZoneHighlights(zEl, zk);
            });
            Object.keys(quizAnnotations.qNotes).forEach(qIdx => {
                let txt = quizAnnotations.qNotes[qIdx];
                if (!String(txt || '').trim()) return;
                let inp = document.getElementById(`q_note_input_${qIdx}`);
                let btn = document.getElementById(`q_note_btn_${qIdx}`);
                if (inp) inp.value = txt;
                if (btn) btn.classList.add('has-note');
            });
            Object.keys(quizAnnotations.passageNotes).forEach(secIdx => {
                let txt = quizAnnotations.passageNotes[secIdx];
                if (!String(txt || '').trim()) return;
                let inp = document.getElementById(`sec_note_input_${secIdx}`);
                let btn = document.getElementById(`sec_note_btn_${secIdx}`);
                if (inp) inp.value = txt;
                if (btn) btn.classList.add('has-note');
            });
            updateMarkerTotalCount();
        }

        function clearAllQuizAnnotations() {
            if (getTotalAnnotationCount() === 0) {
                showToast('Chưa có đánh dấu hay ghi chú nào để xóa.');
                return;
            }
            askAppConfirm('Xóa toàn bộ các đoạn đã tô bút nhớ và ghi chú trong bài làm hiện tại?', () => {
                let zones = new Set(quizAnnotations.highlights.map(h => h.zoneKey));
                Object.keys(quizAnnotations.qNotes).forEach(qIdx => {
                    let inp = document.getElementById(`q_note_input_${qIdx}`);
                    let btn = document.getElementById(`q_note_btn_${qIdx}`);
                    let dr = document.getElementById(`q_note_drawer_${qIdx}`);
                    if (inp) inp.value = '';
                    if (btn) btn.classList.remove('has-note');
                    if (dr) dr.style.display = 'none';
                });
                Object.keys(quizAnnotations.passageNotes).forEach(secIdx => {
                    let inp = document.getElementById(`sec_note_input_${secIdx}`);
                    let btn = document.getElementById(`sec_note_btn_${secIdx}`);
                    let dr = document.getElementById(`sec_note_drawer_${secIdx}`);
                    if (inp) inp.value = '';
                    if (btn) btn.classList.remove('has-note');
                    if (dr) dr.style.display = 'none';
                });
                quizAnnotations = { highlights: [], qNotes: {}, passageNotes: {}, nextId: 1 };
                zones.forEach(zk => {
                    document.querySelectorAll(`#quiz-container [data-hl-zone="${CSS.escape(zk)}"], #mobile-passage-sheet-body[data-hl-zone="${CSS.escape(zk)}"]`).forEach(el => unwrapZoneMarks(el));
                });
                closeHlNotePopover();
                updateMarkerTotalCount();
                saveSession();
                showToast('Đã xóa sạch toàn bộ bút nhớ và ghi chú.');
            });
        }

        function toggleMarkerLiveDrawer() {
            let dr = document.getElementById('marker-live-drawer');
            if (!dr) return;
            if (dr.style.display === 'none' || !dr.style.display) {
                renderMarkerLiveDrawer();
                dr.style.display = 'block';
            } else {
                dr.style.display = 'none';
            }
        }

        function renderMarkerLiveDrawer() {
            let dr = document.getElementById('marker-live-drawer');
            if (!dr) return;
            let items = buildUnifiedAnnotationItems();
            if (!items.length) {
                dr.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><span style="font-size:13px; color:var(--text-muted);">Chưa có đánh dấu hay ghi chú nào. Hãy bôi đen chữ hoặc bấm nút <b>Note</b> cạnh câu hỏi.</span><button type="button" class="pop-pen-mini-btn" onclick="toggleMarkerLiveDrawer()">Đóng</button></div>`;
                return;
            }
            let listHtml = items.map(it => {
                let excerptHtml = it.snippet
                    ? `<mark class="quiz-hl-mark" data-pen="${escapeHtml(it.pen)}" data-color="${escapeHtml(it.color)}">${escapeHtml(it.snippet)}</mark>`
                    : '';
                let noteLine = it.note ? `<div style="margin-top:4px; color:#d97706; font-weight:600;">📝 ${escapeHtml(it.note)}</div>` : '';
                let actionBtns = it.hlId
                    ? `<div style="display:flex; gap:4px; flex-shrink:0;">
                        <button type="button" class="pop-pen-mini-btn" onclick="jumpToQuizHighlight('${escapeHtml(it.hlId)}')">Đến</button>
                        <button type="button" class="pop-pen-mini-btn" style="color:#ef4444;" onclick="removeHighlightById('${escapeHtml(it.hlId)}')">Xóa</button>
                      </div>`
                    : (it.qIndex !== null
                        ? `<button type="button" class="pop-pen-mini-btn" onclick="focusAndScrollQuizQuestion(${it.qIndex}); toggleQuestionNoteDrawer(${it.qIndex}, true);">Mở</button>`
                        : `<button type="button" class="pop-pen-mini-btn" onclick="jumpToQuizPassageNote(${it.secIdx})">Mở</button>`);
                return `<div class="marker-live-item">
                    <div style="min-width:0; flex:1;">
                        <div style="font-size:11px; font-weight:800; color:var(--accent-color); margin-bottom:2px;">${escapeHtml(it.locLabel)} • ${escapeHtml(it.styleLabel)}</div>
                        ${excerptHtml}${noteLine}
                    </div>
                    ${actionBtns}
                </div>`;
            }).join('');
            dr.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;">
                <b style="font-size:13px;">Danh sách đang note (${items.length})</b>
                <button type="button" class="pop-pen-mini-btn" onclick="toggleMarkerLiveDrawer()">Thu gọn</button>
            </div><div class="marker-live-list">${listHtml}</div>`;
        }

        function jumpToQuizHighlight(hlId) {
            let item = findHighlightById(hlId);
            if (!item) return;
            let meta = parseZoneKeyMeta(item.zoneKey);
            if (typeof activeQuizSectionTab !== 'undefined' && activeQuizSectionTab !== 'all' && String(meta.secIdx) !== activeQuizSectionTab) {
                switchQuizSectionTab(String(meta.secIdx), false);
            }
            let zEl = findZoneElement(item.zoneKey);
            let markEl = zEl ? zEl.querySelector(`mark.quiz-hl-mark[data-hl-id="${CSS.escape(hlId)}"]`) : null;
            if (markEl) {
                try { markEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch(e) { markEl.scrollIntoView(); }
                setTimeout(() => openHlNotePopoverForMark(hlId, markEl), 180);
            }
        }

        function jumpToQuizPassageNote(secIdx) {
            if (typeof activeQuizSectionTab !== 'undefined' && activeQuizSectionTab !== 'all' && String(secIdx) !== activeQuizSectionTab) {
                switchQuizSectionTab(String(secIdx), false);
            }
            togglePassageNoteDrawer(secIdx, true);
            let dr = document.getElementById(`sec_note_drawer_${secIdx}`);
            if (dr) { try { dr.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch(e) {} }
        }

        function openHlNotePopoverForMark(hlId, anchorEl) {
            let item = findHighlightById(hlId);
            let pop = document.getElementById('hl-note-popover');
            if (!item || !pop || !anchorEl) return;
            activeEditingHlId = hlId;

            let transPop = document.getElementById('translate-quick-popover');
            if (transPop) transPop.style.display = 'none';

            let snip = document.getElementById('hl-pop-snippet');
            let txtArea = document.getElementById('hl-pop-textarea');
            let badge = document.getElementById('hl-pop-badge');
            if (badge) badge.innerText = `${item.locLabel || 'Bút nhớ'} • ${MARKER_PEN_META[item.pen] || 'Dạ quang'}`;
            if (snip) snip.innerText = item.text.length > 90 ? item.text.slice(0, 90) + '...' : item.text;
            if (txtArea) txtArea.value = item.note || '';

            document.querySelectorAll('#hl-note-popover [data-hl-edit-pen]').forEach(b => {
                b.classList.toggle('active', b.getAttribute('data-hl-edit-pen') === item.pen);
            });
            document.querySelectorAll('#hl-note-popover [data-hl-edit-color]').forEach(d => {
                d.classList.toggle('active', d.getAttribute('data-hl-edit-color') === item.color);
            });

            pop.style.display = 'block';
            let rect = anchorEl.getBoundingClientRect();
            let popW = pop.offsetWidth || 295;
            let popH = pop.offsetHeight || 235;
            let left = rect.left + window.scrollX + (rect.width / 2) - (popW / 2);
            left = Math.max(10, Math.min(window.innerWidth - popW - 10, left));
            let top = rect.bottom + window.scrollY + 8;
            if (rect.bottom + popH + 14 > window.innerHeight && rect.top > popH + 14) {
                top = rect.top + window.scrollY - popH - 8;
            }
            pop.style.left = `${left}px`;
            pop.style.top = `${top}px`;
        }

        function closeHlNotePopover() {
            let pop = document.getElementById('hl-note-popover');
            if (pop) pop.style.display = 'none';
            activeEditingHlId = null;
        }

        function updateActiveHlMeta(field, val) {
            if (!activeEditingHlId) return;
            let item = findHighlightById(activeEditingHlId);
            if (!item) return;
            if (field === 'pen' && MARKER_PEN_META[val] && val !== 'eraser') item.pen = val;
            if (field === 'color' && MARKER_COLOR_META[val]) item.color = val;
            renderAllMatchingZones(item.zoneKey);
            document.querySelectorAll('#hl-note-popover [data-hl-edit-pen]').forEach(b => {
                b.classList.toggle('active', b.getAttribute('data-hl-edit-pen') === item.pen);
            });
            document.querySelectorAll('#hl-note-popover [data-hl-edit-color]').forEach(d => {
                d.classList.toggle('active', d.getAttribute('data-hl-edit-color') === item.color);
            });
            let badge = document.getElementById('hl-pop-badge');
            if (badge) badge.innerText = `${item.locLabel || 'Bút nhớ'} • ${MARKER_PEN_META[item.pen] || 'Dạ quang'}`;
            updateMarkerTotalCount();
            saveSession();
        }

        function saveActiveHlNoteFromPopover() {
            if (!activeEditingHlId) return;
            let item = findHighlightById(activeEditingHlId);
            if (!item) return;
            let ta = document.getElementById('hl-pop-textarea');
            item.note = ta ? ta.value.trim() : '';
            renderAllMatchingZones(item.zoneKey);
            updateMarkerTotalCount();
            saveSession();
            closeHlNotePopover();
            showToast(item.note ? 'Đã lưu ghi chú cho phần đánh dấu.' : 'Đã cập nhật phần đánh dấu.');
        }

        function deleteActiveHlFromPopover() {
            if (!activeEditingHlId) return;
            removeHighlightById(activeEditingHlId);
            showToast('Đã xóa nét bút nhớ.');
        }

        function translateActiveHlSnippet() {
            if (!activeEditingHlId) return;
            let item = findHighlightById(activeEditingHlId);
            if (!item) return;
            closeHlNotePopover();
            openFloatingTranslatorWithText(item.text);
        }

        function togglePopInlineNoteInput(forceShow) {
            let wrap = document.getElementById('pop-note-inline-wrap');
            let inp = document.getElementById('pop-note-inline-input');
            if (!wrap) return;
            let show = (typeof forceShow === 'boolean') ? forceShow : (wrap.style.display === 'none' || !wrap.style.display);
            wrap.style.display = show ? 'flex' : 'none';
            if (show && inp) {
                inp.value = '';
                setTimeout(() => inp.focus(), 20);
            }
        }

        function applyPendingSelectionMark(colorKey) {
            if (!pendingMarkerSelection) return;
            if (colorKey) setMarkerColor(colorKey);
            let usePen = activeMarkerPen === 'eraser' ? 'highlight' : activeMarkerPen;
            applyQuizHighlight(pendingMarkerSelection, usePen, colorKey || activeMarkerColor, '');
            let sel = window.getSelection();
            if (sel) sel.removeAllRanges();
            pendingMarkerSelection = null;
            let pop = document.getElementById('translate-quick-popover');
            if (pop) pop.style.display = 'none';
        }

        function savePendingSelectionWithNote() {
            if (!pendingMarkerSelection) return;
            let inp = document.getElementById('pop-note-inline-input');
            let noteText = inp ? inp.value.trim() : '';
            let usePen = activeMarkerPen === 'eraser' ? 'highlight' : activeMarkerPen;
            applyQuizHighlight(pendingMarkerSelection, usePen, activeMarkerColor, noteText);
            let sel = window.getSelection();
            if (sel) sel.removeAllRanges();
            pendingMarkerSelection = null;
            togglePopInlineNoteInput(false);
            let pop = document.getElementById('translate-quick-popover');
            if (pop) pop.style.display = 'none';
            showToast(noteText ? 'Đã lưu đánh dấu kèm ghi chú!' : 'Đã đánh dấu đoạn văn bản!');
        }

        function erasePendingSelectionMarks() {
            if (!pendingMarkerSelection) return;
            eraseQuizHighlightRange(pendingMarkerSelection);
            let sel = window.getSelection();
            if (sel) sel.removeAllRanges();
            pendingMarkerSelection = null;
            let pop = document.getElementById('translate-quick-popover');
            if (pop) pop.style.display = 'none';
            showToast('Đã xóa đánh dấu trên vùng chọn.');
        }

        function buildUnifiedAnnotationItems(annSource = quizAnnotations) {
            let items = [];
            let secOrder = {};
            (activeQuizQuestions || []).forEach((q, qIdx) => {
                let sk = q.section !== undefined ? q.section : 0;
                if (!(sk in secOrder)) secOrder[sk] = Object.keys(secOrder).length;
            });

            let pNotes = annSource.passageNotes || {};
            Object.keys(pNotes).forEach(skStr => {
                let note = String(pNotes[skStr] || '').trim();
                if (!note) return;
                let sk = parseInt(skStr, 10);
                let firstQ = (activeQuizQuestions || []).find(q => (q.section !== undefined ? q.section : 0) === sk);
                let secLbl = firstQ && firstQ.sectionTitle
                    ? getSectionTabShortLabel(firstQ.sectionTitle, activeQuizQuestions, sk)
                    : String(sk + 1);
                items.push({
                    hlId: null,
                    secIdx: sk,
                    qIndex: null,
                    sortTuple: [secOrder[sk] !== undefined ? secOrder[sk] : 999, -1, 0],
                    locLabel: `Đoạn văn (${secLbl})`,
                    styleLabel: 'Ghi chú đoạn văn',
                    pen: 'note',
                    color: 'amber',
                    snippet: '',
                    note: note,
                    jumpId: `rev_sec_${sk}`
                });
            });

            (annSource.highlights || []).forEach(h => {
                let meta = parseZoneKeyMeta(h.zoneKey);
                let sOrd = secOrder[meta.secIdx] !== undefined ? secOrder[meta.secIdx] : 999;
                let qOrd = meta.qIndex !== null ? meta.qIndex : -1;
                let partOrd = meta.kind === 'passage' ? 0 : (meta.kind === 'title' ? 1 : (meta.optIndex !== null ? 2 + meta.optIndex : 2));
                items.push({
                    hlId: h.id,
                    secIdx: meta.secIdx,
                    qIndex: meta.qIndex,
                    sortTuple: [sOrd, qOrd, partOrd * 100000 + (h.startOffset || 0)],
                    locLabel: meta.locLabel,
                    styleLabel: `${MARKER_PEN_META[h.pen] || 'Dạ quang'} • ${MARKER_COLOR_META[h.color] || 'Vàng'}`,
                    pen: h.pen,
                    color: h.color,
                    snippet: h.text,
                    note: String(h.note || '').trim(),
                    jumpId: meta.jumpId
                });
            });

            let qNotes = annSource.qNotes || {};
            Object.keys(qNotes).forEach(qIdxStr => {
                let note = String(qNotes[qIdxStr] || '').trim();
                if (!note) return;
                let qIdx = parseInt(qIdxStr, 10);
                let q = activeQuizQuestions && activeQuizQuestions[qIdx];
                let sk = q && q.section !== undefined ? q.section : 0;
                let dispNum = getQuestionDisplayNum(activeQuizQuestions, qIdx);
                items.push({
                    hlId: null,
                    secIdx: sk,
                    qIndex: qIdx,
                    sortTuple: [secOrder[sk] !== undefined ? secOrder[sk] : 999, qIdx, 999999],
                    locLabel: `Câu ${dispNum}`,
                    styleLabel: 'Ghi chú câu hỏi',
                    pen: 'note',
                    color: 'amber',
                    snippet: '',
                    note: note,
                    jumpId: `rev_q_${qIdx}`
                });
            });

            items.sort((a, b) => {
                for (let i = 0; i < 3; i++) {
                    if (a.sortTuple[i] !== b.sortTuple[i]) return a.sortTuple[i] - b.sortTuple[i];
                }
                return 0;
            });
            return items;
        }

        function captureQuizAnnotationsSnapshot() {
            let zoneHtmlMap = {};
            document.querySelectorAll('#quiz-container [data-hl-zone]').forEach(el => {
                if (el.querySelector('mark.quiz-hl-mark')) {
                    let k = el.getAttribute('data-hl-zone');
                    if (k) zoneHtmlMap[k] = el.innerHTML;
                }
            });
            let hlNotesByQ = {};
            (quizAnnotations.highlights || []).forEach(h => {
                let meta = parseZoneKeyMeta(h.zoneKey);
                if (meta.qIndex !== null && String(h.note || '').trim()) {
                    if (!hlNotesByQ[meta.qIndex]) hlNotesByQ[meta.qIndex] = [];
                    hlNotesByQ[meta.qIndex].push({ text: h.text, note: h.note.trim(), locLabel: meta.locLabel, pen: h.pen, color: h.color });
                }
            });
            return {
                zoneHtmlMap: zoneHtmlMap,
                qNotes: Object.assign({}, quizAnnotations.qNotes),
                passageNotes: Object.assign({}, quizAnnotations.passageNotes),
                hlNotesByQ: hlNotesByQ,
                items: buildUnifiedAnnotationItems(quizAnnotations)
            };
        }

        function getZoneMarkedHtml(zoneKey, fallbackHtml, zoneHtmlMap) {
            if (zoneHtmlMap && Object.prototype.hasOwnProperty.call(zoneHtmlMap, zoneKey)) {
                return zoneHtmlMap[zoneKey];
            }
            return fallbackHtml;
        }

        function renderResultNotesSummary(snapshot) {
            let box = document.getElementById('result-notes-summary');
            if (!box) return;
            lastResultNotesSnapshot = snapshot;
            activeResultNoteFilter = 'all';

            let items = (snapshot && Array.isArray(snapshot.items)) ? snapshot.items : [];
            if (!items.length) {
                box.innerHTML = `<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; font-size:13px; color:var(--text-muted);">
                    <span><b>Bút nhớ & Ghi chú:</b> Bạn chưa tạo đoạn đánh dấu hoặc lời ghi chú nào trong lượt làm bài này.</span>
                </div>`;
                box.style.display = 'block';
                return;
            }

            let hlCount = items.filter(i => i.pen !== 'note').length;
            let noteTextCount = items.filter(i => !!i.note).length;
            let usedColors = MARKER_COLOR_ORDER.filter(c => items.some(i => i.color === c));

            let filterButtonsHtml = `
                <button type="button" class="review-filter-btn active" data-note-filter="all" onclick="filterResultSummaryNotes('all', this)">Tất cả (${items.length})</button>
                ${noteTextCount > 0 ? `<button type="button" class="review-filter-btn" data-note-filter="has-note" onclick="filterResultSummaryNotes('has-note', this)">Có ghi chú (${noteTextCount})</button>` : ''}
                ${usedColors.map(c => `<button type="button" class="review-filter-btn" data-note-filter="color:${c}" onclick="filterResultSummaryNotes('color:${c}', this)" style="display:inline-flex; align-items:center; gap:5px;"><span class="marker-color-dot" data-color="${c}" style="width:12px; height:12px; pointer-events:none;"></span>${MARKER_COLOR_META[c]}</button>`).join('')}
            `;

            let cardsHtml = items.map(it => {
                let excerptHtml = it.snippet
                    ? `<div class="result-note-excerpt"><mark class="quiz-hl-mark" data-pen="${escapeHtml(it.pen)}" data-color="${escapeHtml(it.color)}">${escapeHtml(it.snippet)}</mark></div>`
                    : '';
                let userNoteHtml = it.note
                    ? `<div class="result-note-usertext"><b>📝 Ghi chú:</b> ${escapeHtml(it.note)}</div>`
                    : '';
                let jumpBtn = it.jumpId
                    ? `<button type="button" class="result-note-jump" onclick="jumpToReviewTarget('${escapeHtml(it.jumpId)}')">Xem trong bài ↗</button>`
                    : '';
                return `<div class="result-note-card" data-note-color="${escapeHtml(it.color)}" data-has-note="${it.note ? '1' : '0'}">
                    <div class="result-note-card-top">
                        <span class="result-note-loc">${escapeHtml(it.locLabel)}</span>
                        <span class="result-note-style">${escapeHtml(it.styleLabel)}</span>
                    </div>
                    ${excerptHtml}
                    ${userNoteHtml}
                    ${jumpBtn}
                </div>`;
            }).join('');

            box.innerHTML = `
                <div class="result-notes-head">
                    <div>
                        <h3 style="margin:0; font-size:1.1rem; font-weight:800; color:var(--text-color); display:flex; align-items:center; gap:8px;">
                            <span>Tổng hợp Bút nhớ & Ghi chú của bạn</span>
                        </h3>
                        <div style="font-size:12.5px; color:var(--text-muted); margin-top:3px;">
                            Đã ghi lại <b>${hlCount}</b> đoạn đánh dấu${noteTextCount > 0 ? ` • <b>${noteTextCount}</b> lời ghi chú` : ''} trong bài làm vừa nộp
                        </div>
                    </div>
                    <button type="button" class="marker-action-btn" onclick="copyResultSummaryNotes()">📋 Sao chép tất cả</button>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:14px;">${filterButtonsHtml}</div>
                <div class="result-notes-grid" id="result-notes-grid">${cardsHtml}</div>
            `;
            box.style.display = 'block';
        }

        function filterResultSummaryNotes(mode, btn) {
            activeResultNoteFilter = mode || 'all';
            document.querySelectorAll('#result-notes-summary .review-filter-btn').forEach(b => b.classList.remove('active'));
            if (btn) btn.classList.add('active');
            document.querySelectorAll('#result-notes-grid .result-note-card').forEach(card => {
                let show = true;
                if (activeResultNoteFilter === 'has-note') {
                    show = card.getAttribute('data-has-note') === '1';
                } else if (activeResultNoteFilter.startsWith('color:')) {
                    show = card.getAttribute('data-note-color') === activeResultNoteFilter.slice(6);
                }
                card.style.display = show ? 'flex' : 'none';
            });
        }

        function jumpToReviewTarget(targetId) {
            let el = document.getElementById(targetId);
            if (!el) return;
            if (el.classList.contains('review-card') && el.style.display === 'none') {
                let allBtn = document.querySelector('#review-filter-bar .review-filter-btn');
                filterReviewCards('all', allBtn);
            }
            try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch(e) { el.scrollIntoView(); }
            el.classList.add('review-card-pulse');
            setTimeout(() => el.classList.remove('review-card-pulse'), 1600);
        }

        function copyResultSummaryNotes() {
            let items = (lastResultNotesSnapshot && lastResultNotesSnapshot.items) ? lastResultNotesSnapshot.items : [];
            if (!items.length) return;
            let textOut = items.map((it, idx) => {
                let parts = [`${idx + 1}. [${it.locLabel} - ${it.styleLabel}]`];
                if (it.snippet) parts.push(`"${it.snippet}"`);
                if (it.note) parts.push(`Ghi chú: ${it.note}`);
                return parts.join('\n   ');
            }).join('\n\n');
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(textOut).then(() => {
                    showToast('Đã sao chép toàn bộ ghi chú vào bộ nhớ tạm!');
                }).catch(() => {});
            }
        }
