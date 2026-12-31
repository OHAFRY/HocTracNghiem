        /* ================= XBOX GAMEPAD CONTROLLER (W3C STANDARD XINPUT PRO) ================= */
        (function() {
            const MODAL_IDS = ['admin-dashboard-modal', 'auth-modal', 'leaderboard-modal', 'app-update-modal', 'mixed-quiz-modal', 'smart-submit-modal', 'fm-editor-modal', 'fm-share-modal'];
            const FOCUS_SEL = 'button, a[href], input:not([type="hidden"]), select, textarea, .deck-card, label.option-item, .tf-square-btn, .review-card, .fc-sec-pill, .quiz-part-tab, .nav-btn, .deck-filter-chip, .fm-chap-heading, .fm-subchap-heading, .fm-eq-box, .fm-fc-card, .fm-token-picked, .fm-unit-chip, .fm-pick-cb, .gp-fm-drawer-item, .gp-fm-unit-btn, .fm-xbox-tab-pill, .fm-xbox-hud-btn';
            const PREF_KEY = 'azota_gp_prefs';
            const DEFAULT_PREFS = {
                deadzone: 0.32, scrollSpeed: 1.0, cursorSpeed: 1.0, invertScrollY: false, hapticLevel: 0.75,
                abxyMode: false, abxyLayout: 'alpha', showContextBar: true,
                couchMode: false, couchScale: 1.25, autoOneQ: false, glyphStyle: 'xbox',
                formulaXboxAutoMode: true, formulaForceStandardUI: false
            };
            const GLYPHS = {
                xbox: {
                    label: 'Xbox', a: 'A', b: 'B', x: 'X', y: 'Y',
                    lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT',
                    menu: '☰', view: '⧉', l3: 'L3', r3: 'R3', home: 'Xbox'
                },
                ps: {
                    label: 'PlayStation', a: '✕', b: '○', x: '□', y: '△',
                    lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2',
                    menu: 'OPT', view: 'SHR', l3: 'L3', r3: 'R3', home: 'PS'
                }
            };
            function g() { return GLYPHS[prefs.glyphStyle === 'ps' ? 'ps' : 'xbox']; }
            function getBtnNames() {
                let gl = g();
                return [gl.a, gl.b, gl.x, gl.y, gl.lb, gl.rb, gl.lt, gl.rt, gl.view, gl.menu, gl.l3, gl.r3, 'D-Up', 'D-Down', 'D-Left', 'D-Right', gl.home];
            }
            let prefs = Object.assign({}, DEFAULT_PREFS);
            try {
                let raw = localStorage.getItem(PREF_KEY);
                if (raw) prefs = Object.assign({}, DEFAULT_PREFS, JSON.parse(raw));
                else if (localStorage.getItem('azota_gp_haptics') === '0') prefs.hapticLevel = 0;
            } catch(e) {}

            let connected = false, navActive = false, running = false, rafId = null, lastTs = 0;
            let preferredPadIndex = -1;
            let prevBtns = new Array(17).fill(false);
            let trigState = { lt: false, rt: false, ltDownAt: 0, rtDownAt: 0, ltComboUsed: false, rtComboUsed: false };
            let ltRtDownAt = 0, ltRtFired = false, mouseToggleCooldownUntil = 0;
            let bumperHold = { lb: { down: false, nextAt: 0, fast: false }, rb: { down: false, nextAt: 0, fast: false } };
            let stickDir = null;
            let dirState = {
                up: { active: false, nextAt: 0, count: 0 },
                down: { active: false, nextAt: 0, count: 0 },
                left: { active: false, nextAt: 0, count: 0 },
                right: { active: false, nextAt: 0, count: 0 }
            };
            let viewDownAt = 0, viewLongFired = false;
            let l3DownAt = 0, l3LongFired = false;
            let bDownAt = 0, bLongFired = false, bPressContext = '';
            let navGridMode = false;
            let savedQuizPos = null;
            let focusedEl = null;
            let rsScrollPassage = true;
            let saTargetInput = null;
            let saLayout = 'num', saShift = false, saViMode = true;
            let confirmCb = null;
            let lastMouseX = null, lastMouseY = null;
            let cursorHideGuardUntil = 0;
            let jumpToastTimer = null;
            let lastContextText = '';
            let mouseMode = false, cursorX = 0, cursorY = 0, lastHoverEl = null, isDispatchingVirtualClick = false;
            let fmLastFocusKey = '';
            let fmUnitTargetInp = null, fmUnitTab = 'quick', fmUnitDraft = '', fmUnitAbcShift = false;
            let fmReturnFocusEl = null;

            function isXboxGamepad(pad) {
                if (!pad || !pad.connected) return false;
                let id = String(pad.id || '').toLowerCase();
                if (/054c|057e|dualsense|dualshock|playstation|sony|nintendo|switch|joy-con|pro controller/.test(id)) return false;
                if (/xbox|xinput|microsoft|045e/.test(id)) return true;
                return pad.mapping === 'standard';
            }

            function isFormulaScreenVisible() {
                let fs = document.getElementById('formula-screen');
                return !!(fs && fs.style.display !== 'none');
            }

            function syncFormulaHud() {
                if (typeof fmState === 'undefined') return;
                let tEl = document.getElementById('fm-xbox-hud-title');
                let srcTitle = document.getElementById('fm-screen-title');
                if (tEl && srcTitle) tEl.textContent = srcTitle.textContent;
                document.querySelectorAll('#fm-xbox-hud .fm-xbox-tab-pill').forEach(b => {
                    b.classList.toggle('is-active', b.dataset.fmTab === fmState.tab);
                });
                let total = (fmState.items || []).length;
                let mastered = (fmState.items || []).filter((_, i) => typeof getFmProgress === 'function' && getFmProgress(i) === 'mastered').length;
                let selCnt = typeof getFmSelectedCount === 'function' ? getFmSelectedCount() : 0;
                let metaEl = document.getElementById('fm-xbox-hud-meta');
                if (metaEl) {
                    metaEl.textContent = `Đã thuộc: ${mastered}/${total}` + (selCnt > 0 ? ` · Đã chọn: ${selCnt}` : '');
                }
                let sumEl = document.getElementById('fm-xbox-filter-summary');
                if (sumEl) {
                    let parts = [];
                    if (fmState.onlySelected) parts.push(`Đã chọn (${selCnt})`);
                    else {
                        if (fmState.chapterFilter && fmState.chapterFilter !== 'all') parts.push(fmState.chapterFilter);
                        if (fmState.subchapterFilter && fmState.subchapterFilter !== 'all') parts.push(fmState.subchapterFilter);
                        if (fmState.groupFilter && fmState.groupFilter !== 'all') parts.push(fmState.groupFilter);
                        if (fmState.onlyNeedReview) parts.push('Cần ôn');
                        else if (fmState.onlyWeak) parts.push('Chưa thuộc');
                    }
                    sumEl.textContent = 'Bộ lọc: ' + (parts.length ? parts.join(' › ') : 'Tất cả');
                }
                let enterBtn = document.getElementById('fm-enter-xbox-btn');
                let pad = getActivePad();
                if (enterBtn) {
                    enterBtn.style.display = (connected && isXboxGamepad(pad) && prefs.formulaForceStandardUI) ? 'inline-flex' : 'none';
                }
            }

            function syncFormula10ftMode(opts) {
                let pad = getActivePad();
                let isXbox = !!(connected && isXboxGamepad(pad));
                let onFm = isFormulaScreenVisible();
                let shouldEnable = !!(onFm && isXbox && prefs.formulaXboxAutoMode && !prefs.formulaForceStandardUI);
                let wasOn = document.body.classList.contains('gp-fm-10ft');
                document.body.classList.toggle('gp-fm-10ft', shouldEnable);
                let cs = Math.max(1.25, Number(prefs.couchScale) || 1.35);
                document.body.style.setProperty('--gp-fm-scale', cs.toFixed(2));
                document.body.classList.toggle('gp-fm-scale-lg', cs >= 1.4);
                let nudge = document.getElementById('gp-fm-mouse-nudge');
                if (nudge && !shouldEnable) nudge.classList.remove('is-show');
                syncFormulaHud();
                if (shouldEnable && !wasOn) {
                    activateNavMode();
                    if (typeof fmState !== 'undefined' && fmState.tab === 'builder' && fmState.bldMode === 'type') {
                        let m = document.getElementById('fm-type-kbd-mount');
                        if (m && typeof renderFmCasioKeypad === 'function') m.innerHTML = renderFmCasioKeypad('fm-type-inp', 'updateFmTypePreview');
                    }
                    if (!(opts && opts.silent) && typeof showToast === 'function') {
                        showToast('Đã bật Giao diện Xbox ngồi xa (A chọn · ⧉ Bộ lọc · ☰ Tùy chọn)');
                    }
                    setTimeout(() => restoreFormulaFocus(), 30);
                } else if (!shouldEnable && wasOn) {
                    if (typeof fmState !== 'undefined' && fmState.tab === 'builder' && fmState.bldMode === 'type') {
                        let m = document.getElementById('fm-type-kbd-mount');
                        if (m && typeof renderFmCasioKeypad === 'function') m.innerHTML = renderFmCasioKeypad('fm-type-inp', 'updateFmTypePreview');
                    }
                }
                updateContextBar();
            }

            function exitFormula10ftToStandard() {
                prefs.formulaForceStandardUI = true;
                savePrefs();
                closeFormulaFilterDrawer(true);
                closeFormulaUnitPicker(true);
                closeFormulaQuickMenu(true);
                syncPrefsUI();
                syncFormula10ftMode({ silent: true });
                if (typeof showToast === 'function') showToast('Đã chuyển về Giao diện thường (bấm "🎮 Bật giao diện Xbox" để bật lại).');
            }

            function enterFormula10ftMode() {
                prefs.formulaForceStandardUI = false;
                prefs.formulaXboxAutoMode = true;
                savePrefs();
                syncPrefsUI();
                syncFormula10ftMode({ silent: false });
            }

            function cleanupFormula10ft() {
                document.body.classList.remove('gp-fm-10ft', 'gp-fm-scale-lg', 'gp-fm-quiz-abxy');
                closeFormulaFilterDrawer(true);
                closeFormulaUnitPicker(true);
                closeFormulaQuickMenu(true);
                let nudge = document.getElementById('gp-fm-mouse-nudge');
                if (nudge) nudge.classList.remove('is-show');
                updateContextBar();
            }

            function restoreFormulaFocus(preferredKey) {
                if (!connected || !navActive || !isFormulaScreenVisible()) return;
                let layer = getActiveLayer();
                if (layer.type !== 'formula') return;
                let key = preferredKey || fmLastFocusKey;
                if (key) {
                    let match = layer.root.querySelector(`[data-fm-focus-key="${CSS.escape(key)}"]`);
                    if (match && isVisibleEl(match)) { setFocus(match, true); return; }
                }
                let pane = document.getElementById('fm-pane-' + (typeof fmState !== 'undefined' ? fmState.tab : 'sheet'));
                let cands = getCandidates(pane || layer.root);
                if (cands.length) setFocus(cands[0], true);
            }

            function renderFormulaFilterDrawer() {
                let body = document.getElementById('gp-fm-filter-drawer-body');
                if (!body || typeof fmState === 'undefined') return;
                let prevKey = (focusedEl && focusedEl.dataset && focusedEl.dataset.fmFilterKey) ? focusedEl.dataset.fmFilterKey : '';
                let isDrawerActive = getActiveLayer().type === 'fm-filter-drawer';
                let chaps = [];
                fmState.items.forEach(it => { if (it.chapter && !chaps.includes(it.chapter)) chaps.push(it.chapter); });
                let subs = [];
                if (fmState.chapterFilter !== 'all') {
                    fmState.items.forEach(it => { if (it.chapter === fmState.chapterFilter && it.subchapter && !subs.includes(it.subchapter)) subs.push(it.subchapter); });
                }
                let grps = [];
                if (fmState.chapterFilter !== 'all' && fmState.subchapterFilter !== 'all') {
                    fmState.items.forEach(it => { if (it.chapter === fmState.chapterFilter && it.subchapter === fmState.subchapterFilter && it.group && !grps.includes(it.group)) grps.push(it.group); });
                }
                let col1 = `<button type="button" class="gp-fm-drawer-item${!fmState.onlySelected && fmState.chapterFilter === 'all' ? ' is-active' : ''}" data-fm-filter-key="chap:all" onclick="setFormulaChapter('all'); window.XboxGamepad.renderFormulaFilterDrawer();">Tất cả (${fmState.items.length})</button>`
                    + chaps.map(ch => {
                        let cnt = fmState.items.filter(it => it.chapter === ch).length;
                        return `<button type="button" class="gp-fm-drawer-item${!fmState.onlySelected && fmState.chapterFilter === ch ? ' is-active' : ''}" data-fm-filter-key="${escapeHtml('chap:' + ch)}" onclick="setFormulaChapter('${escapeHtml(ch).replace(/'/g, "\\'")}'); window.XboxGamepad.renderFormulaFilterDrawer();">${escapeHtml(ch)} (${cnt})</button>`;
                    }).join('');
                let col2 = fmState.chapterFilter === 'all'
                    ? `<div style="font-size:13.5px; color:var(--text-muted); padding:8px;">Chọn một Chương ở cột 1 để lọc Mục con.</div>`
                    : (`<button type="button" class="gp-fm-drawer-item${fmState.subchapterFilter === 'all' ? ' is-active' : ''}" data-fm-filter-key="sub:all" onclick="setFormulaSubchapter('all'); window.XboxGamepad.renderFormulaFilterDrawer();">Tất cả mục con</button>`
                        + subs.map(s => {
                            let cnt = fmState.items.filter(it => it.chapter === fmState.chapterFilter && it.subchapter === s).length;
                            return `<button type="button" class="gp-fm-drawer-item${fmState.subchapterFilter === s ? ' is-active' : ''}" data-fm-filter-key="${escapeHtml('sub:' + s)}" onclick="setFormulaSubchapter('${escapeHtml(s).replace(/'/g, "\\'")}'); window.XboxGamepad.renderFormulaFilterDrawer();">${escapeHtml(s)} (${cnt})</button>`;
                        }).join(''));
                let col3 = (fmState.chapterFilter === 'all' || fmState.subchapterFilter === 'all')
                    ? `<div style="font-size:13.5px; color:var(--text-muted); padding:8px;">Chọn Mục con ở cột 2 để lọc Trường hợp.</div>`
                    : (!grps.length
                        ? `<div style="font-size:13.5px; color:var(--text-muted); padding:8px;">Mục này không chia trường hợp nhỏ (${fmState.items.filter(it => it.chapter === fmState.chapterFilter && it.subchapter === fmState.subchapterFilter).length} công thức).</div>`
                        : (`<button type="button" class="gp-fm-drawer-item${fmState.groupFilter === 'all' ? ' is-active' : ''}" data-fm-filter-key="grp:all" onclick="setFormulaGroup('all'); window.XboxGamepad.renderFormulaFilterDrawer();">Tất cả trường hợp</button>`
                            + grps.map(gr => {
                                let cnt = fmState.items.filter(it => it.chapter === fmState.chapterFilter && it.subchapter === fmState.subchapterFilter && it.group === gr).length;
                                return `<button type="button" class="gp-fm-drawer-item${fmState.groupFilter === gr ? ' is-active' : ''}" data-fm-filter-key="${escapeHtml('grp:' + gr)}" onclick="setFormulaGroup('${escapeHtml(gr).replace(/'/g, "\\'")}'); window.XboxGamepad.renderFormulaFilterDrawer();">${escapeHtml(gr)} (${cnt})</button>`;
                            }).join('')));
                let selCnt = typeof getFmSelectedCount === 'function' ? getFmSelectedCount() : 0;
                let revCnt = fmState.items.filter((_, i) => typeof getFmProgress === 'function' && getFmProgress(i) === 'weak').length;
                let unmCnt = fmState.items.filter((_, i) => typeof getFmProgress === 'function' && getFmProgress(i) !== 'mastered').length;
                body.innerHTML = `<div class="gp-fm-filter-cols">
                    <div class="gp-fm-filter-col"><div class="gp-fm-filter-col-title">1. Chương</div>${col1}</div>
                    <div class="gp-fm-filter-col"><div class="gp-fm-filter-col-title">2. Mục con</div>${col2}</div>
                    <div class="gp-fm-filter-col"><div class="gp-fm-filter-col-title">3. Trường hợp</div>${col3}</div>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; padding-top:8px; border-top:1px solid var(--panel-border);">
                    ${selCnt > 0 ? `<button type="button" class="gp-fm-drawer-item${fmState.onlySelected ? ' is-active' : ''}" data-fm-filter-key="flag:selected" style="width:auto;" onclick="toggleFormulaSelectedFilter(); window.XboxGamepad.renderFormulaFilterDrawer();">★ Đã chọn (${selCnt})</button>` : ''}
                    ${revCnt > 0 ? `<button type="button" class="gp-fm-drawer-item${!fmState.onlySelected && fmState.onlyNeedReview ? ' is-active' : ''}" data-fm-filter-key="flag:review" style="width:auto;" onclick="toggleFormulaNeedReviewFilter(); window.XboxGamepad.renderFormulaFilterDrawer();">Cần ôn (${revCnt})</button>` : ''}
                    <button type="button" class="gp-fm-drawer-item${!fmState.onlySelected && fmState.onlyWeak && !fmState.onlyNeedReview ? ' is-active' : ''}" data-fm-filter-key="flag:weak" style="width:auto;" onclick="toggleFormulaWeakFilter(); window.XboxGamepad.renderFormulaFilterDrawer();">Chưa thuộc (${unmCnt})</button>
                    <button type="button" class="gp-fm-drawer-item" data-fm-filter-key="act:reset" style="width:auto; color:#fca5a5;" onclick="resetFormulaProgress(() => window.XboxGamepad && window.XboxGamepad.renderFormulaFilterDrawer());">Đặt lại tiến độ</button>
                </div>`;
                if (isDrawerActive) {
                    let target = null;
                    if (prevKey) {
                        let btns = Array.from(body.querySelectorAll('[data-fm-filter-key]'));
                        target = btns.find(b => b.dataset.fmFilterKey === prevKey) || null;
                    }
                    if (!target) target = body.querySelector('.gp-fm-drawer-item.is-active') || getCandidates(body)[0];
                    if (target) setFocus(target);
                }
            }

            function openFormulaFilterDrawer() {
                let el = document.getElementById('gp-fm-filter-drawer');
                if (!el) return;
                fmReturnFocusEl = focusedEl;
                renderFormulaFilterDrawer();
                el.style.display = 'flex';
                let first = getCandidates(el)[0];
                if (first) setFocus(first);
                updateContextBar();
            }

            function closeFormulaFilterDrawer(silent) {
                let el = document.getElementById('gp-fm-filter-drawer');
                if (!el || el.style.display === 'none') return;
                el.style.display = 'none';
                syncFormulaHud();
                if (!silent) {
                    if (fmReturnFocusEl && isVisibleEl(fmReturnFocusEl)) setFocus(fmReturnFocusEl);
                    else restoreFormulaFocus();
                }
                updateContextBar();
            }

            function renderFormulaUnitPicker() {
                let body = document.getElementById('gp-fm-unit-picker-body');
                let title = document.getElementById('gp-fm-unit-picker-title');
                if (!body) return;
                let curVal = fmUnitDraft || '';
                if (title) title.textContent = `Chọn đơn vị chuẩn — Hiện tại: "${curVal || 'trống'}"`;
                let tabBar = `<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px; align-items:center;">
                    <span class="gp-btn-glyph gp-g-s">LB</span>
                    <button type="button" class="gp-fm-drawer-item${fmUnitTab === 'quick' ? ' is-active' : ''}" style="width:auto; padding:7px 12px; font-size:13.5px;" onclick="window.XboxGamepad.setFormulaUnitTab('quick')">14 Đơn vị nhanh</button>
                    <button type="button" class="gp-fm-drawer-item${fmUnitTab === 'custom' ? ' is-active' : ''}" style="width:auto; padding:7px 12px; font-size:13.5px;" onclick="window.XboxGamepad.setFormulaUnitTab('custom')">Lưới tùy chỉnh</button>
                    <button type="button" class="gp-fm-drawer-item${fmUnitTab === 'abc' ? ' is-active' : ''}" style="width:auto; padding:7px 12px; font-size:13.5px;" onclick="window.XboxGamepad.setFormulaUnitTab('abc')">Bàn phím ABC</button>
                    <span class="gp-btn-glyph gp-g-s">RB</span>
                </div>`;
                let pane = '';
                if (fmUnitTab === 'quick') {
                    let units = (typeof FM_QUICK_UNITS !== 'undefined' ? FM_QUICK_UNITS : ['m', 's', 'kg', 'N', 'J', 'W', 'A', 'V', 'Ω', 'Hz', 'rad/s', 'm/s', 'm/s²', 'N/m']);
                    pane = `<div class="gp-fm-unit-grid">${units.map(u => `<button type="button" class="gp-fm-unit-btn" onclick="window.XboxGamepad.pickFormulaUnit('${u.replace(/'/g, "\\'")}', true)">${escapeHtml(u)}</button>`).join('')}</div>`;
                } else if (fmUnitTab === 'custom') {
                    let cKeys = ['cm', 'mm', 'km', 'g', 'ms', 'cm/s', 'cm/s²', 'rad', '°', 'μm', 'kW', 'mJ', 'c', 'm', 's', 'k', 'g', 'r', 'a', 'd', '/', '²', '³'];
                    pane = `<div style="padding:8px 12px; border-radius:10px; background:rgba(15,23,42,0.7); color:#f8fafc; border:1px solid var(--panel-border); font-size:18px; font-weight:800; margin-bottom:8px;">${escapeHtml(curVal) || '<span style="opacity:0.45;">Chọn ký tự đơn vị...</span>'}</div>
                        <div class="gp-fm-unit-grid">${cKeys.map(k => `<button type="button" class="gp-fm-unit-btn" onclick="window.XboxGamepad.appendFormulaUnitChar('${k.replace(/'/g, "\\'")}')">${escapeHtml(k)}</button>`).join('')}</div>`;
                } else {
                    let chars = 'abcdefghijklmnopqrstuvwxyz'.split('').map(c => fmUnitAbcShift ? c.toUpperCase() : c);
                    let extras = ['/', '²', '³', 'Ω', 'μ', '°', '%'];
                    pane = `<div style="padding:8px 12px; border-radius:10px; background:rgba(15,23,42,0.7); color:#f8fafc; border:1px solid var(--panel-border); font-size:18px; font-weight:800; margin-bottom:8px;">${escapeHtml(curVal) || '<span style="opacity:0.45;">Nhập đơn vị bất kỳ...</span>'}</div>
                        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
                            <button type="button" class="gp-fm-unit-btn" style="min-width:74px;" onclick="window.XboxGamepad.toggleFormulaUnitShift()">⇧ ${fmUnitAbcShift ? 'HOA' : 'thường'}</button>
                            ${[...chars, ...extras].map(k => `<button type="button" class="gp-fm-unit-btn" style="min-width:46px; min-height:44px; padding:6px;" onclick="window.XboxGamepad.appendFormulaUnitChar('${k.replace(/'/g, "\\'")}')">${escapeHtml(k)}</button>`).join('')}
                        </div>`;
                }
                let footer = `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; padding-top:8px; border-top:1px solid var(--panel-border);">
                    <button type="button" class="btn btn-secondary" style="padding:8px 14px;" onclick="window.XboxGamepad.bkspFormulaUnit()">⌫ Xóa lùi (X)</button>
                    <button type="button" class="btn btn-secondary" style="padding:8px 14px; color:#f87171;" onclick="window.XboxGamepad.clearFormulaUnit()">Xóa ô</button>
                    <button type="button" class="btn btn-pass" style="padding:8px 18px; margin-left:auto;" onclick="window.XboxGamepad.commitFormulaUnit()">✓ Xác nhận (☰)</button>
                </div>`;
                body.innerHTML = tabBar + pane + footer;
                let firstBtn = body.querySelector('.gp-fm-unit-btn') || getCandidates(body)[0];
                if (firstBtn) setFocus(firstBtn);
            }

            function openFormulaUnitPicker(inp) {
                if (!inp || inp.disabled) return;
                let el = document.getElementById('gp-fm-unit-picker');
                if (!el) return;
                fmUnitTargetInp = inp;
                fmReturnFocusEl = inp;
                fmUnitDraft = inp.value || '';
                fmUnitTab = 'quick';
                if (inp.dataset && inp.dataset.fmVarIdx !== undefined && typeof fmState !== 'undefined') {
                    fmState.lastFocusedVarIdx = parseInt(inp.dataset.fmVarIdx, 10);
                }
                el.style.display = 'flex';
                renderFormulaUnitPicker();
                updateContextBar();
            }

            function applyUnitValueAndAdvance(val) {
                if (!fmUnitTargetInp) return;
                fmUnitTargetInp.value = val;
                if (typeof fmState !== 'undefined' && fmState.bldCur) {
                    if (fmUnitTargetInp.dataset && fmUnitTargetInp.dataset.fmVarIdx !== undefined) {
                        let vi = parseInt(fmUnitTargetInp.dataset.fmVarIdx, 10);
                        fmState.bldCur.varUnits[vi] = val;
                        fmState.lastFocusedVarIdx = vi;
                    } else {
                        fmState.bldCur.userUnit = val;
                    }
                }
                let nextEmpty = Array.from(document.querySelectorAll('#fm-bld-body .fm-var-unit-inp:not(:disabled)')).find(el => !el.value.trim());
                closeFormulaUnitPicker(true);
                if (nextEmpty && isVisibleEl(nextEmpty)) setFocus(nextEmpty);
                else {
                    let chk = document.querySelector('#fm-bld-body .btn-pass');
                    if (chk && isVisibleEl(chk)) setFocus(chk);
                    else if (fmReturnFocusEl && isVisibleEl(fmReturnFocusEl)) setFocus(fmReturnFocusEl);
                }
                vibrate(20, 0.3, 0.1);
            }

            function closeFormulaUnitPicker(silent) {
                let el = document.getElementById('gp-fm-unit-picker');
                if (!el || el.style.display === 'none') return;
                el.style.display = 'none';
                fmUnitTargetInp = null;
                if (!silent && fmReturnFocusEl && isVisibleEl(fmReturnFocusEl)) setFocus(fmReturnFocusEl);
                updateContextBar();
            }

            function openFormulaQuickMenu() {
                let el = document.getElementById('gp-fm-quick-menu');
                let body = document.getElementById('gp-fm-quick-menu-body');
                if (!el || !body || typeof fmState === 'undefined') return;
                fmReturnFocusEl = focusedEl;
                let itemsHtml = [];
                itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); window.XboxGamepad.openFormulaFilterDrawer();">⧉ Mở Bộ lọc 3 tầng &amp; Trạng thái</button>`);
                if (fmState.tab === 'sheet') {
                    itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); toggleAllFormulaHide();">Che / Hiện toàn bộ công thức (L3)</button>`);
                    itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); toggleFormulaUnitsHide();">Che / Hiện toàn bộ đơn vị</button>`);
                    itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); toggleFormulaDetails();">Ẩn / Hiện chi tiết (R3)</button>`);
                } else if (fmState.tab === 'flashcard') {
                    itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); shuffleFormulaFlashcards();">Trộn thẻ ghi nhớ (R3)</button>`);
                    itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); markFormulaMastered(false);">Đánh dấu Cần ôn (L3)</button>`);
                    itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); markFormulaMastered(true);">Đánh dấu Đã thuộc (X)</button>`);
                } else if (fmState.tab === 'quiz') {
                    itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); startFormulaQuiz();">Tạo lượt Trắc nghiệm mới</button>`);
                    itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); window.XboxGamepad.setPref('abxyMode', !window.XboxGamepad.getPrefs().abxyMode);">Bật / Tắt chọn nhanh ABXY (L3)</button>`);
                } else if (fmState.tab === 'builder') {
                    itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); setFormulaBuilderMode(fmState.bldMode === 'type' ? 'tokens' : 'type');">Đổi Tự nhập ↔ Ghép thành phần (Y)</button>`);
                    itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); startFormulaBuilder();">Tạo lượt Tự điền mới</button>`);
                }
                itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); openFormulaEditor(-1);">+ Thêm công thức mới</button>`);
                itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); openFormulaShareModal();">Sao chép / Nhập bộ công thức</button>`);
                itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); window.XboxGamepad.exitFormula10ftToStandard();">🖥 Chuyển về Giao diện thường</button>`);
                itemsHtml.push(`<button type="button" class="gp-fm-drawer-item" style="color:#fca5a5;" onclick="window.XboxGamepad.closeFormulaQuickMenu(true); backToManager();">← Quay về Trang chủ</button>`);
                body.innerHTML = itemsHtml.join('');
                el.style.display = 'flex';
                let first = body.querySelector('.gp-fm-drawer-item');
                if (first) setFocus(first);
                updateContextBar();
            }

            function closeFormulaQuickMenu(silent) {
                let el = document.getElementById('gp-fm-quick-menu');
                if (!el || el.style.display === 'none') return;
                el.style.display = 'none';
                if (!silent && fmReturnFocusEl && isVisibleEl(fmReturnFocusEl)) setFocus(fmReturnFocusEl);
                updateContextBar();
            }

            function isFormulaAbxyContext() {
                let layer = getActiveLayer();
                let ok = !!(layer.type === 'formula' && typeof fmState !== 'undefined' && fmState.tab === 'quiz' && prefs.abxyMode && !fmState.quizAnswered && fmState.quizList && fmState.quizIdx < fmState.quizList.length);
                document.body.classList.toggle('gp-fm-quiz-abxy', ok);
                return ok;
            }

            function selectFormulaAbxyOption(btnIndex) {
                let opts = Array.from(document.querySelectorAll('#fm-quiz-body .fm-quiz-opt:not(:disabled)'));
                let idx = prefs.abxyLayout === 'pos' ? ([3, 2, 1, 0][btnIndex] ?? btnIndex) : btnIndex;
                if (opts[idx]) { opts[idx].click(); vibrate(22, 0.35, 0.12); }
            }

            function handleFormulaDirection(dir) {
                if (typeof fmState === 'undefined') return;
                let layer = getActiveLayer();
                if (fmState.tab === 'flashcard') {
                    if (!fmState.fcDone && focusedEl && focusedEl.id === 'fm-fc-card' && (dir === 'left' || dir === 'right')) {
                        if (typeof stepFormulaCard === 'function') { stepFormulaCard(dir === 'right' ? 1 : -1); vibrate(15, 0.2, 0.05); }
                        return;
                    }
                }
                let next = findNextFocusable2D(focusedEl, dir, layer.root);
                if (next) setFocus(next);
            }

            function savePrefs() {
                try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch(e) {}
            }

            function applyPrefsToDom() {
                let gl = g();
                let isPs = prefs.glyphStyle === 'ps';
                document.body.classList.toggle('gp-abxy-active', !!prefs.abxyMode);
                document.body.classList.toggle('gp-abxy-pos', prefs.abxyLayout === 'pos');
                document.body.classList.toggle('gp-hide-context-bar', !prefs.showContextBar);
                document.body.classList.toggle('gp-style-ps', isPs);
                document.body.classList.toggle('gp-couch-mode', !!prefs.couchMode);
                let cs = Number(prefs.couchScale) || 1.25;
                document.body.style.setProperty('--gp-couch-scale', cs.toFixed(2));

                let hud = document.getElementById('gp-hud-pill');
                if (hud) {
                    hud.innerHTML = `<span>🎮 ${gl.label}</span>`;
                    hud.title = `Tay cầm ${gl.label} đang kết nối — Bấm xem sơ đồ nút & hiệu chỉnh`;
                }
                let hintEl = document.getElementById('gp-hint-xbox');
                if (hintEl) {
                    hintEl.innerHTML = prefs.abxyMode
                        ? `${gl.label} (Nhanh): <span class="gp-btn-glyph gp-g-a">${gl.a}</span><span class="gp-btn-glyph gp-g-b">${gl.b}</span><span class="gp-btn-glyph gp-g-x">${gl.x}</span><span class="gp-btn-glyph gp-g-y">${gl.y}</span> chọn · <span class="gp-btn-glyph gp-g-s">↑</span> sao · <span class="gp-btn-glyph gp-g-s">↓</span> chưa làm · <span class="gp-btn-glyph gp-g-s">${gl.lb}/${gl.rb}</span> câu · <span class="gp-btn-glyph gp-g-s">${gl.menu}</span> nộp`
                        : `${gl.label}: <span class="gp-btn-glyph gp-g-a">${gl.a}</span> chọn · <span class="gp-btn-glyph gp-g-b">${gl.b}</span> lùi · <span class="gp-btn-glyph gp-g-x">${gl.x}</span> sao · <span class="gp-btn-glyph gp-g-y">${gl.y}</span> chưa làm · <span class="gp-btn-glyph gp-g-s">${gl.lb}/${gl.rb}</span> câu · <span class="gp-btn-glyph gp-g-s">${gl.lt}/${gl.rt}</span> phần · <span class="gp-btn-glyph gp-g-s">${gl.menu}</span> nộp`;
                }
                // Sync static dialog labels to selected glyph set
                let cc = document.getElementById('gp-confirm-cancel-btn'); if (cc) cc.textContent = `Hủy (${gl.b})`;
                let co = document.getElementById('gp-confirm-ok-btn'); if (co) co.textContent = `Đồng ý (${gl.a})`;
                let kpTitle = document.getElementById('gp-sa-keypad-title');
                if (kpTitle) kpTitle.innerHTML = `<span class="gp-btn-glyph gp-g-s">${gl.lb}/${gl.rb}</span> đổi · <span class="gp-btn-glyph gp-g-x">${gl.x}</span> xóa · <span class="gp-btn-glyph gp-g-y">${gl.y}</span> cách · <span class="gp-btn-glyph gp-g-s">${gl.menu}</span> xong`;
                let kpClose = document.getElementById('gp-sa-keypad-close'); if (kpClose) kpClose.textContent = `Đóng (${gl.b})`;
                let kpClear = document.getElementById('gp-sa-keypad-clear'); if (kpClear) kpClear.textContent = 'Xóa hết';
                let hpTitle = document.getElementById('gp-help-title'); if (hpTitle) hpTitle.textContent = `Điều khiển & Hiệu chỉnh Tay cầm ${gl.label}`;
                let hpClose = document.getElementById('gp-help-close-btn'); if (hpClose) hpClose.textContent = `Đóng (${gl.b})`;
                let hpGrid = document.getElementById('gp-help-grid');
                if (hpGrid) {
                    hpGrid.innerHTML = `
                        <div class="gp-help-row"><span>D-Pad / Cần trái</span><b>Di chuyển 2D / Chọn đáp án</b></div>
                        <div class="gp-help-row"><span>Cần phải (RS)</span><b>Cuộn trang / Đoạn văn</b></div>
                        <div class="gp-help-row"><span><span class="gp-btn-glyph gp-g-a">${gl.a}</span> / <span class="gp-btn-glyph gp-g-b">${gl.b}</span></span><b>Đồng ý / Quay lại an toàn</b></div>
                        <div class="gp-help-row"><span>Đúng-Sai: <span class="gp-btn-glyph gp-g-a">${gl.a}</span> / <span class="gp-btn-glyph gp-g-b">${gl.b}</span></span><b>Đúng / Sai (giữ ${gl.b} để thoát)</b></div>
                        <div class="gp-help-row"><span>Trả lời ngắn</span><b>Tự mở bàn phím ảo 123 / ABC</b></div>
                        <div class="gp-help-row"><span><span class="gp-btn-glyph gp-g-x">${gl.x}</span> / <span class="gp-btn-glyph gp-g-y">${gl.y}</span></span><b>Gắn sao / Câu chưa làm</b></div>
                        <div class="gp-help-row"><span><span class="gp-btn-glyph gp-g-s">${gl.lb}/${gl.rb}</span> (giữ: ±5)</span><b>Câu trước / tiếp · Đổi môn</b></div>
                        <div class="gp-help-row"><span><span class="gp-btn-glyph gp-g-s">${gl.lt}/${gl.rt}</span></span><b>Phần trước / tiếp · Đổi kỳ</b></div>
                        <div class="gp-help-row"><span><span class="gp-btn-glyph gp-g-s">${gl.l3}</span> (giữ: Lưới câu)</span><b>Từng câu / Duyệt bảng số câu</b></div>
                        <div class="gp-help-row"><span><span class="gp-btn-glyph gp-g-s">${gl.r3}</span> / <span class="gp-btn-glyph gp-g-s">${gl.menu}</span> / <span class="gp-btn-glyph gp-g-s">${gl.view}</span></span><b>Đoạn văn · Nộp · Tập trung</b></div>
                        <div class="gp-help-row"><span>Giữ <span class="gp-btn-glyph gp-g-s">${gl.lt}</span>+<span class="gp-btn-glyph gp-g-s">${gl.rt}</span></span><b>Bật / Tắt con trỏ chuột ảo</b></div>`;
                }
                let layOpt = document.getElementById('gp-abxy-layout');
                if (layOpt && layOpt.options.length >= 2) {
                    layOpt.options[0].text = `${gl.a}→A · ${gl.b}→B · ${gl.x}→C · ${gl.y}→D`;
                    layOpt.options[1].text = `Vị trí: ${gl.y}→A · ${gl.x}→B · ${gl.b}→C · ${gl.a}→D`;
                }
            }

            function syncPrefsUI() {
                let abxy = document.getElementById('gp-abxy-toggle'); if (abxy) abxy.checked = !!prefs.abxyMode;
                let lay = document.getElementById('gp-abxy-layout'); if (lay) lay.value = prefs.abxyLayout || 'alpha';
                let gs = document.getElementById('gp-glyph-style'); if (gs) gs.value = prefs.glyphStyle === 'ps' ? 'ps' : 'xbox';
                let cm = document.getElementById('gp-couch-toggle'); if (cm) cm.checked = !!prefs.couchMode;
                let cs = document.getElementById('gp-couch-scale'); if (cs) cs.value = String(Number(prefs.couchScale) || 1.25);
                let ao = document.getElementById('gp-auto1q-toggle'); if (ao) ao.checked = !!prefs.autoOneQ;
                let fa = document.getElementById('gp-fm-auto-toggle'); if (fa) fa.checked = prefs.formulaXboxAutoMode !== false;
                let fs = document.getElementById('gp-fm-std-toggle'); if (fs) fs.checked = !!prefs.formulaForceStandardUI;
                let dz = document.getElementById('gp-dz-range'); if (dz) dz.value = String(prefs.deadzone);
                let dzV = document.getElementById('gp-dz-val'); if (dzV) dzV.textContent = Number(prefs.deadzone).toFixed(2);
                let dzRing = document.getElementById('gp-test-ls-dz');
                if (dzRing) { let px = Math.round(prefs.deadzone * 42); dzRing.style.width = px + 'px'; dzRing.style.height = px + 'px'; }
                let sc = document.getElementById('gp-scroll-range'); if (sc) sc.value = String(prefs.scrollSpeed);
                let scV = document.getElementById('gp-scroll-val'); if (scV) scV.textContent = Number(prefs.scrollSpeed).toFixed(1) + '×';
                let curR = document.getElementById('gp-cursor-range'); if (curR) curR.value = String(Number(prefs.cursorSpeed) || 1.0);
                let curV = document.getElementById('gp-cursor-val'); if (curV) curV.textContent = (Number(prefs.cursorSpeed) || 1.0).toFixed(1) + '×';
                let mCb = document.getElementById('gp-mouse-mode-toggle'); if (mCb) mCb.checked = !!mouseMode;
                let inv = document.getElementById('gp-invert-y-toggle'); if (inv) inv.checked = !!prefs.invertScrollY;
                let hap = document.getElementById('gp-haptic-level'); if (hap) hap.value = String(prefs.hapticLevel);
                let ctx = document.getElementById('gp-ctxbar-toggle'); if (ctx) ctx.checked = !!prefs.showContextBar;
            }

            function showJumpToast(text) {
                let el = document.getElementById('gp-jump-toast');
                if (!el) return;
                el.textContent = text;
                el.style.display = 'block';
                if (jumpToastTimer) clearTimeout(jumpToastTimer);
                jumpToastTimer = setTimeout(() => { el.style.display = 'none'; }, 950);
            }

            function padHasInput(p) {
                if (!p || !p.connected) return false;
                let bs = p.buttons || [];
                for (let i = 0; i < Math.min(bs.length, 17); i++) {
                    if (bs[i] && (bs[i].pressed || bs[i].value > 0.5)) return true;
                }
                let ax = p.axes || [];
                return (ax.length >= 2 && Math.hypot(ax[0] || 0, ax[1] || 0) >= prefs.deadzone) || (ax.length >= 4 && (Math.abs(ax[3] || 0) >= 0.25 || Math.abs(ax[2] || 0) >= 0.25));
            }

            function getActivePad() {
                if (!navigator.getGamepads) return null;
                let pads = navigator.getGamepads();
                if (!pads) return null;
                // Lock to whichever standard/active pad just sent input
                for (let i = 0; i < pads.length; i++) {
                    if (pads[i] && pads[i].connected && padHasInput(pads[i])) {
                        preferredPadIndex = i;
                        return pads[i];
                    }
                }
                if (preferredPadIndex >= 0 && pads[preferredPadIndex] && pads[preferredPadIndex].connected) return pads[preferredPadIndex];
                // Prefer mapping === 'standard' over virtual/non-standard devices
                for (let i = 0; i < pads.length; i++) {
                    if (pads[i] && pads[i].connected && pads[i].mapping === 'standard') {
                        preferredPadIndex = i;
                        return pads[i];
                    }
                }
                for (let i = 0; i < pads.length; i++) {
                    if (pads[i] && pads[i].connected) {
                        preferredPadIndex = i;
                        return pads[i];
                    }
                }
                return null;
            }

            function vibrate(duration, weak, strong) {
                let lvl = Number(prefs.hapticLevel) || 0;
                if (lvl <= 0) return;
                let pad = getActivePad();
                if (!pad || !pad.vibrationActuator || typeof pad.vibrationActuator.playEffect !== 'function') return;
                try {
                    pad.vibrationActuator.playEffect('dual-rumble', {
                        startDelay: 0, duration: duration || 25,
                        weakMagnitude: Math.min(1, (weak !== undefined ? weak : 0.35) * lvl),
                        strongMagnitude: Math.min(1, (strong !== undefined ? strong : 0.15) * lvl)
                    }).catch(() => {});
                } catch(e) {}
            }

            function vibrateWarning() { vibrate(120, 0.35, 0.55); }

            function isAbxyQuizContext() {
                if (!prefs.abxyMode || navGridMode) return false;
                let layer = getActiveLayer();
                if (layer.type !== 'quiz') return false;
                let q = activeQuizQuestions && activeQuizQuestions[activeQuizFocusIdx];
                return !!(q && !q.isTrueFalse && !q.isShortAnswer && Array.isArray(q.options) && q.options.length === 4);
            }

            function isTfQuizContext() {
                if (navGridMode || mouseMode) return false;
                let layer = getActiveLayer();
                if (layer.type !== 'quiz') return false;
                if (document.body.classList.contains('mobile-nav-open') || document.body.classList.contains('mobile-marker-open')) return false;
                let q = activeQuizQuestions && activeQuizQuestions[activeQuizFocusIdx];
                if (!q || !q.isTrueFalse) return false;
                if (focusedEl && focusedEl.closest('#q_box_' + activeQuizFocusIdx) && !focusedEl.classList.contains('tf-item-row') && !focusedEl.closest('.tf-item-row')) return false;
                return true;
            }

            function selectTfAnswer(isTrue) {
                let qIdx = typeof activeQuizFocusIdx === 'number' ? activeQuizFocusIdx : 0;
                let box = document.getElementById('q_box_' + qIdx);
                if (!box) return;
                let rows = Array.from(box.querySelectorAll('.tf-item-row')).filter(isVisibleEl);
                if (!rows.length) return;
                let curRow = (focusedEl && focusedEl.closest) ? focusedEl.closest('.tf-item-row') : null;
                if (!curRow || !rows.includes(curRow)) {
                    curRow = rows.find(r => !r.querySelector('input[type="radio"]:checked')) || rows[0];
                }
                let rad = curRow.querySelector(`input[type="radio"][value="${isTrue ? 'true' : 'false'}"]`);
                if (rad && !rad.disabled) {
                    rad.checked = true;
                    rad.dispatchEvent(new Event('change', { bubbles: true }));
                    vibrate(18, 0.3, 0.1);
                    triggerInstantRumble(qIdx);
                    let ri = rows.indexOf(curRow);
                    if (ri >= 0 && ri < rows.length - 1) setFocus(rows[ri + 1]);
                    else setFocus(curRow);
                }
            }

            function selectAbxyOption(btnIdx) {
                let map = prefs.abxyLayout === 'pos' ? { 3: 0, 2: 1, 1: 2, 0: 3 } : { 0: 0, 1: 1, 2: 2, 3: 3 };
                let optIdx = map[btnIdx];
                if (optIdx === undefined) return;
                let qIdx = typeof activeQuizFocusIdx === 'number' ? activeQuizFocusIdx : 0;
                let rad = document.querySelector(`input[name="question_${qIdx}"][value="${optIdx}"]`);
                if (rad && !rad.disabled) {
                    rad.checked = true;
                    rad.dispatchEvent(new Event('change', { bubbles: true }));
                    let lbl = rad.closest('label.option-item');
                    if (lbl) setFocus(lbl);
                    vibrate(18, 0.3, 0.1);
                    triggerInstantRumble(qIdx);
                }
            }

            function enterNavGridMode() {
                let grid = document.getElementById('question-nav-grid');
                if (!grid) return;
                navGridMode = true;
                if (window.innerWidth < 900 && typeof toggleMobileNavDrawer === 'function') toggleMobileNavDrawer(true);
                let curBtn = document.getElementById('nav_btn_' + activeQuizFocusIdx) || grid.querySelector('.nav-btn');
                if (curBtn) setFocus(curBtn);
                showJumpToast('Đang duyệt Bảng số câu (A chọn · B đóng)');
                updateContextBar();
            }

            function exitNavGridMode() {
                if (!navGridMode) return;
                navGridMode = false;
                if (window.innerWidth < 900 && typeof toggleMobileNavDrawer === 'function') toggleMobileNavDrawer(false);
                focusQuizQuestionFirst(activeQuizFocusIdx);
                updateContextBar();
            }

            function renderVirtualCursor() {
                let el = document.getElementById('gp-virtual-cursor');
                if (!el) return;
                el.style.transform = `translate3d(${cursorX.toFixed(1)}px, ${cursorY.toFixed(1)}px, 0)`;
            }

            function setMouseMode(enable, silent) {
                let next = !!enable;
                if (mouseMode === next) return;
                mouseMode = next;
                document.body.classList.toggle('gp-mouse-active', mouseMode);
                if (mouseMode) {
                    cursorX = Math.max(4, Math.min(window.innerWidth - 4, cursorX || (window.innerWidth / 2)));
                    cursorY = Math.max(4, Math.min(window.innerHeight - 4, cursorY || (window.innerHeight / 2)));
                    renderVirtualCursor();
                    if (focusedEl) focusedEl.classList.remove('gp-focus');
                    if (!silent) {
                        vibrate(25, 0.4, 0.2);
                        showJumpToast(`Chuột ảo: Bật (${g().a} Click · Giữ ${g().lt}+${g().rt} Tắt)`);
                    }
                } else {
                    lastHoverEl = null;
                    let curEl = document.getElementById('gp-virtual-cursor');
                    if (curEl) curEl.classList.remove('is-precision', 'is-click');
                    if (!silent) {
                        vibrate(20, 0.3, 0.1);
                        showJumpToast('Đã tắt con trỏ chuột ảo');
                    }
                }
                updateContextBar();
            }

            function dispatchVirtualClick() {
                let curEl = document.getElementById('gp-virtual-cursor');
                if (curEl) {
                    curEl.classList.add('is-click');
                    setTimeout(() => curEl.classList.remove('is-click'), 120);
                }
                let target = document.elementFromPoint(cursorX, cursorY);
                if (!target) return;
                let opts = { bubbles: true, cancelable: true, view: window, clientX: cursorX, clientY: cursorY, button: 0 };
                isDispatchingVirtualClick = true;
                try {
                    try { target.dispatchEvent(new PointerEvent('pointerdown', opts)); } catch(e) {}
                    try { target.dispatchEvent(new MouseEvent('mousedown', opts)); } catch(e) {}
                    try { target.dispatchEvent(new PointerEvent('pointerup', opts)); } catch(e) {}
                    try { target.dispatchEvent(new MouseEvent('mouseup', opts)); } catch(e) {}
                    if (target.classList && target.classList.contains('sa-input') && !target.disabled) {
                        openSaKeypad(target);
                    } else if (typeof target.click === 'function') {
                        target.click();
                    } else {
                        try { target.dispatchEvent(new MouseEvent('click', opts)); } catch(e) {}
                    }
                    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
                        try { target.focus(); } catch(e) {}
                    }
                } finally {
                    isDispatchingVirtualClick = false;
                }
                vibrate(18, 0.3, 0.1);
            }

            function scrollUnderVirtualCursor(axY, dt) {
                if (Math.abs(axY) < 0.22) return;
                let mag = (Math.abs(axY) - 0.22) / 0.78;
                let dirSign = prefs.invertScrollY ? -Math.sign(axY) : Math.sign(axY);
                let speed = dirSign * Math.pow(mag, 1.8) * 18 * (Number(prefs.scrollSpeed) || 1) * (Math.min(dt, 50) / 16.67);
                let el = document.elementFromPoint(cursorX, cursorY);
                while (el && el !== document.body && el !== document.documentElement) {
                    let cs = getComputedStyle(el);
                    if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) {
                        let prevSt = el.scrollTop;
                        el.scrollTop += speed;
                        if (Math.abs(el.scrollTop - prevSt) > 0.2) return;
                    }
                    el = el.parentElement;
                }
                try { window.scrollBy({ top: speed, left: 0, behavior: 'instant' }); } catch(e) { window.scrollBy(0, speed); }
            }

            function updateContextBar() {
                let bar = document.getElementById('gp-context-bar');
                if (!bar || !connected) return;
                let gl = document.body.classList.contains('gp-fm-10ft') ? GLYPHS.xbox : g();
                let txt = '';
                if (mouseMode) {
                    txt = `Chuột ảo: LS/D-Pad Di chuyển · ${gl.a} Click · RS Cuộn · ${gl.lt} Chậm · ${gl.rt} Nhanh · Giữ ${gl.lt}+${gl.rt} Tắt`;
                    if (txt !== lastContextText) { lastContextText = txt; bar.textContent = txt; }
                    return;
                }
                let layer = getActiveLayer();
                if (layer.type === 'fm-unit-picker') txt = `Đơn vị: D-Pad/A chọn · LB/RB tab · X xóa · ☰ xong · B đóng`;
                else if (layer.type === 'fm-filter-drawer') txt = `Lọc 3 tầng: D-Pad/A chọn · B áp dụng & đóng`;
                else if (layer.type === 'fm-quick-menu') txt = `Tùy chọn nhanh: D-Pad/A chọn · B đóng`;
                else if (layer.type === 'formula' && typeof fmState !== 'undefined') {
                    if (fmState.tab === 'sheet') txt = `Tra cứu: A mở/che · X chọn · Y tìm · LT/RT chương · ⧉ lọc · LB/RB tab · RS cuộn`;
                    else if (fmState.tab === 'flashcard') txt = `Thẻ nhớ: A lật · Y gợi ý · X thuộc · L3 ôn · LT/RT thẻ · R3 trộn · LB/RB tab`;
                    else if (fmState.tab === 'quiz') {
                        let nextHint = fmState.quizAnswered ? ' · ☰ câu tiếp' : '';
                        txt = isFormulaAbxyContext()
                            ? `TN Nhanh: A/B/X/Y chọn · Giữ B thoát · LT/RT chế độ${nextHint} · LB/RB tab`
                            : `Trắc nghiệm: D-Pad/A chọn · LT/RT chế độ · X thuộc · L3 ABXY${nextHint} · LB/RB tab`;
                    } else {
                        txt = fmState.bldMode === 'type'
                            ? `Tự điền: A chèn · LT/RT nhóm · X xóa · Y ghép · R3 đơn vị · ☰ kiểm tra · LB/RB tab`
                            : `Ghép CT: A chọn · X xóa · Y tự nhập · R3 đơn vị · ☰ kiểm tra · LB/RB tab`;
                    }
                }
                else if (layer.type === 'nav-grid') txt = `Lưới câu: D-Pad chọn · ${gl.lb}/${gl.rb} lọc · ${gl.a} nhảy tới câu · ${gl.b} đóng`;
                else if (layer.type === 'keypad') {
                    let qs = document.getElementById('quiz-screen');
                    let inQuiz = !!(qs && qs.style.display !== 'none');
                    let shiftHint = saLayout === 'abc' ? ` · ${gl.l3} Shift` : '';
                    txt = `Bàn phím ${saLayout === 'abc' ? (saViMode ? 'ABC (VI)' : 'ABC (EN)') : '123'}: D-Pad/${gl.a} nhập · ${gl.lb}/${gl.rb} đổi 123/ABC${shiftHint}${inQuiz ? ` · ${gl.lt}/${gl.rt} phần` : ''} · ${gl.x} xóa · ${gl.y} cách · ${gl.menu} xong · ${gl.b} đóng`;
                }
                else if (layer.type === 'confirm' || layer.type === 'modal' || layer.type === 'help') txt = `Hộp thoại: D-Pad di chuyển · ${gl.a} đồng ý · ${gl.b} đóng`;
                else if (layer.type === 'flashcard') txt = `Flashcard: ${gl.a} Lật thẻ · ${gl.lb}/${gl.rb} Đổi thẻ · ${gl.x} Đã thuộc · ${gl.y} Trộn · ${gl.b} Trang chủ`;
                else if (layer.type === 'setup') txt = `Cài đặt: D-Pad/${gl.a} tùy chỉnh · ${gl.menu} Bắt đầu thi · ${gl.y} Flashcard · ${gl.b} Quay lại`;
                else if (layer.type === 'result') txt = `Kết quả: RS Cuộn · ${gl.lb}/${gl.rb} Lọc · ${gl.y} Làm câu sai · ${gl.menu} Làm lại · ${gl.b} Trang chủ`;
                else if (layer.type === 'manage') txt = `Trang chủ: ${gl.a} Mở đề · ${gl.y} Flashcard · ${gl.x} Chọn trộn · ${gl.lb}/${gl.rb} Môn · ${gl.lt}/${gl.rt} Kỳ`;
                else if (layer.type === 'quiz') {
                    let q = activeQuizQuestions && activeQuizQuestions[activeQuizFocusIdx];
                    if (isAbxyQuizContext()) txt = `MCQ Nhanh: ${gl.a}/${gl.b}/${gl.x}/${gl.y} = A/B/C/D · ↑ Sao · ↓ Chưa làm · ${gl.lb}/${gl.rb} Câu · ${gl.menu} Nộp`;
                    else if (q && q.isTrueFalse) txt = `Đúng/Sai: ${gl.a} Đúng · ${gl.b} Sai · ↑/↓ Chọn ý · Giữ ${gl.b} Thoát · ${gl.lb}/${gl.rb} Câu · ${gl.menu} Nộp`;
                    else if (q && q.isShortAnswer) txt = `Trả lời ngắn: ${gl.a} Mở bàn phím ảo · ${gl.lb}/${gl.rb} Câu · ${gl.menu} Nộp`;
                    else txt = `Thi: D-Pad Chọn · ${gl.a} Chốt · ${gl.x} Sao · ${gl.y} Chưa làm · ${gl.lb}/${gl.rb} Câu · Giữ ${gl.l3} Lưới`;
                }
                if (txt !== lastContextText) { lastContextText = txt; bar.textContent = txt; }
            }

            function updateAnalogTester(pad, btns) {
                let hp = document.getElementById('gp-help-popover');
                if (!hp || hp.style.display === 'none') return;
                let ax = pad.axes || [];
                let lsDot = document.getElementById('gp-test-ls-dot');
                let rsDot = document.getElementById('gp-test-rs-dot');
                if (lsDot) lsDot.style.transform = `translate(${((ax[0] || 0) * 16).toFixed(1)}px, ${((ax[1] || 0) * 16).toFixed(1)}px)`;
                if (rsDot) rsDot.style.transform = `translate(${((ax[2] || 0) * 16).toFixed(1)}px, ${((ax[3] || 0) * 16).toFixed(1)}px)`;
                let nameEl = document.getElementById('gp-test-pad-name');
                if (nameEl) nameEl.textContent = (pad.id || g().label + ' Gamepad').slice(0, 34);
                let btnEl = document.getElementById('gp-test-btn-label');
                if (btnEl) {
                    let bNames = getBtnNames();
                    let pressed = [];
                    for (let i = 0; i < Math.min(btns.length, 17); i++) {
                        if (btns[i] && (btns[i].pressed || btns[i].value > 0.5)) pressed.push(bNames[i] || ('B' + i));
                    }
                    if (pressed.length) btnEl.textContent = pressed.join(' + ');
                }
            }

            function setFocus(el, skipScroll) {
                if (focusedEl && focusedEl !== el) focusedEl.classList.remove('gp-focus');
                focusedEl = el || null;
                if (focusedEl) {
                    focusedEl.classList.add('gp-focus');
                    if (focusedEl.dataset && focusedEl.dataset.fmFocusKey) fmLastFocusKey = focusedEl.dataset.fmFocusKey;
                    if (!skipScroll) {
                        try { focusedEl.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch(e) {}
                    }
                }
            }

            function setCursorHidden(hidden) {
                document.documentElement.classList.toggle('gp-hide-cursor', !!hidden);
                document.body.classList.toggle('gp-hide-cursor', !!hidden);
            }

            function activateNavMode() {
                let wasHidden = document.body.classList.contains('gp-hide-cursor');
                setCursorHidden(true);
                if (!wasHidden) cursorHideGuardUntil = performance.now() + 250;
                if (!navActive) {
                    navActive = true;
                    document.body.classList.add('gp-nav-active');
                }
            }

            function deactivateNavMode() {
                setCursorHidden(false);
                if (navActive) {
                    navActive = false;
                    document.body.classList.remove('gp-nav-active');
                    if (focusedEl) focusedEl.classList.remove('gp-focus');
                }
            }

            function isVisibleEl(el) {
                if (!el || el.disabled) return false;
                if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return false;
                let cs = getComputedStyle(el);
                if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                let r = el.getBoundingClientRect();
                return r.width > 1 && r.height > 1;
            }

            function getActiveLayer() {
                let banEl = document.getElementById('ip-ban-screen');
                if (banEl && banEl.style.display !== 'none') return { type: 'locked', root: banEl };
                let lockEl = document.getElementById('site-lock-screen');
                if (lockEl && lockEl.style.display !== 'none') return { type: 'locked', root: lockEl };
                let lb = document.querySelector('.img-lightbox');
                if (lb && lb.style.display !== 'none') return { type: 'lightbox', root: lb };
                let cm = document.getElementById('gp-confirm-modal');
                if (cm && cm.style.display && cm.style.display !== 'none') return { type: 'confirm', root: cm };
                let up = document.getElementById('gp-fm-unit-picker');
                if (up && up.style.display && up.style.display !== 'none') return { type: 'fm-unit-picker', root: up };
                let fd = document.getElementById('gp-fm-filter-drawer');
                if (fd && fd.style.display && fd.style.display !== 'none') return { type: 'fm-filter-drawer', root: fd };
                let qm = document.getElementById('gp-fm-quick-menu');
                if (qm && qm.style.display && qm.style.display !== 'none') return { type: 'fm-quick-menu', root: qm };
                let hp = document.getElementById('gp-help-popover');
                if (hp && hp.style.display && hp.style.display !== 'none') return { type: 'help', root: hp };
                let kp = document.getElementById('gp-sa-keypad');
                if (kp && kp.style.display && kp.style.display !== 'none') return { type: 'keypad', root: kp };
                for (let i = 0; i < MODAL_IDS.length; i++) {
                    let m = document.getElementById(MODAL_IDS[i]);
                    if (m && m.style.display && m.style.display !== 'none') return { type: 'modal', id: MODAL_IDS[i], root: m };
                }
                let hlPop = document.getElementById('hl-note-popover');
                if (hlPop && hlPop.style.display && hlPop.style.display !== 'none') return { type: 'hl-popover', root: hlPop };
                let trPop = document.getElementById('translate-quick-popover');
                if (trPop && trPop.style.display && trPop.style.display !== 'none') return { type: 'trans-popover', root: trPop };
                let trW = document.getElementById('trans-floating-widget');
                if (trW && trW.style.display && trW.style.display !== 'none' && trW.classList.contains('is-open')) return { type: 'trans-widget', root: trW };
                let lt = document.getElementById('layout-tune-popover');
                if (lt && lt.classList.contains('is-open')) return { type: 'popover', id: 'layout-tune-popover', root: lt };
                let ps = document.getElementById('mobile-passage-sheet');
                if (ps && ps.classList.contains('is-open') && getComputedStyle(ps).display !== 'none') return { type: 'passage-sheet', root: ps };
                if (navGridMode) {
                    let ng = document.getElementById('question-nav-grid');
                    if (ng && isVisibleEl(ng)) return { type: 'nav-grid', root: ng };
                    navGridMode = false;
                }
                let screens = [
                    ['quiz', 'quiz-screen'], ['flashcard', 'flashcard-screen'], ['formula', 'formula-screen'],
                    ['setup', 'setup-screen'], ['result', 'result-screen'], ['manage', 'manage-screen']
                ];
                for (let i = 0; i < screens.length; i++) {
                    let s = document.getElementById(screens[i][1]);
                    if (s && s.style.display !== 'none') return { type: screens[i][0], root: s };
                }
                return { type: 'manage', root: document.body };
            }

            function getCandidates(root) {
                let list = Array.from((root || document.body).querySelectorAll(FOCUS_SEL));
                if (root && root.id === 'manage-screen') {
                    let tb = document.querySelector('.top-toolbar');
                    if (tb) list = [...Array.from(tb.querySelectorAll(FOCUS_SEL)), ...list];
                }
                return list.filter(el => {
                    if (!isVisibleEl(el)) return false;
                    if (el.closest('label.option-item') && el !== el.closest('label.option-item')) return false;
                    if (el.closest('.tf-square-btn') && el !== el.closest('.tf-square-btn')) return false;
                    if (root && root.id === 'manage-screen' && el.closest('.deck-card') && el !== el.closest('.deck-card')) return false;
                    if (el.id === 'fm-fc-card' && typeof fmState !== 'undefined' && (fmState.fcDone || (typeof getFmFlashcardIdxs === 'function' && !getFmFlashcardIdxs().length))) return false;
                    return true;
                });
            }

            function findNextFocusable2D(cur, dir, root) {
                let cands = getCandidates(root);
                if (!cands.length) return null;
                if (!cur || !cands.includes(cur)) return cands[0];
                let cr = cur.getBoundingClientRect();
                let cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
                let best = null, bestScore = Infinity;
                for (let i = 0; i < cands.length; i++) {
                    let el = cands[i];
                    if (el === cur) continue;
                    let r = el.getBoundingClientRect();
                    let ex = r.left + r.width / 2, ey = r.top + r.height / 2;
                    let dx = ex - cx, dy = ey - cy;
                    let primary = 0, cross = 0;
                    if (dir === 'up') { if (dy >= -4) continue; primary = -dy; cross = Math.abs(dx); }
                    else if (dir === 'down') { if (dy <= 4) continue; primary = dy; cross = Math.abs(dx); }
                    else if (dir === 'left') { if (dx >= -4) continue; primary = -dx; cross = Math.abs(dy); }
                    else if (dir === 'right') { if (dx <= 4) continue; primary = dx; cross = Math.abs(dy); }
                    let score = primary + cross * 2.6;
                    if (score < bestScore) { bestScore = score; best = el; }
                }
                if (best) return best;
                let idx = cands.indexOf(cur);
                if (dir === 'down' || dir === 'right') return cands[(idx + 1) % cands.length];
                return cands[(idx - 1 + cands.length) % cands.length];
            }

            function getQuizQuestionTargets(qIdx) {
                let box = document.getElementById('q_box_' + qIdx);
                if (!box || !isVisibleEl(box)) return [];
                let q = activeQuizQuestions && activeQuizQuestions[qIdx];
                if (!q) return [];
                if (q.isShortAnswer) {
                    let inp = box.querySelector('.sa-input');
                    return inp && isVisibleEl(inp) ? [inp] : [];
                }
                if (q.isTrueFalse) {
                    return Array.from(box.querySelectorAll('.tf-item-row')).filter(isVisibleEl);
                }
                return Array.from(box.querySelectorAll('label.option-item')).filter(isVisibleEl);
            }

            function focusQuizQuestionFirst(qIdx, opts) {
                let targets = getQuizQuestionTargets(qIdx);
                if (!targets.length) return;
                let first = targets[0];
                let skipScroll = !!((opts && opts.skipScroll) || (typeof focusOneQuestionMode !== 'undefined' && focusOneQuestionMode));
                setFocus(first, skipScroll);
            }

            function handleQuizDirection(dir) {
                let qIdx = typeof activeQuizFocusIdx === 'number' ? activeQuizFocusIdx : 0;
                let q = activeQuizQuestions && activeQuizQuestions[qIdx];
                let box = document.getElementById('q_box_' + qIdx);
                if (!q || !box) return;

                if (q.isTrueFalse) {
                    let rows = Array.from(box.querySelectorAll('.tf-item-row')).filter(isVisibleEl);
                    if (!rows.length) return;
                    let curRow = (focusedEl && focusedEl.closest) ? focusedEl.closest('.tf-item-row') : null;
                    let rIdx = curRow ? rows.indexOf(curRow) : -1;
                    if (dir === 'left' || dir === 'right') {
                        let nextQ = qIdx + (dir === 'right' ? 1 : -1);
                        if (nextQ >= 0 && nextQ < activeQuizQuestions.length) {
                            focusAndScrollQuizQuestion(nextQ, { center: true });
                            focusQuizQuestionFirst(nextQ, { skipScroll: true });
                        }
                        return;
                    }
                    if (dir === 'down') {
                        if (rIdx < 0) { setFocus(rows[0]); return; }
                        if (rIdx < rows.length - 1) setFocus(rows[rIdx + 1]);
                        else if (!focusOneQuestionMode && qIdx < activeQuizQuestions.length - 1) {
                            focusAndScrollQuizQuestion(qIdx + 1, { center: true });
                            focusQuizQuestionFirst(qIdx + 1, { skipScroll: true });
                        }
                        return;
                    }
                    if (dir === 'up') {
                        if (rIdx < 0) { setFocus(rows[rows.length - 1]); return; }
                        if (rIdx > 0) setFocus(rows[rIdx - 1]);
                        else if (!focusOneQuestionMode && qIdx > 0) {
                            focusAndScrollQuizQuestion(qIdx - 1, { center: true });
                            focusQuizQuestionFirst(qIdx - 1, { skipScroll: true });
                        }
                        return;
                    }
                }

                if (isAbxyQuizContext()) {
                    if (dir === 'up') {
                        let bBtn = document.querySelector(`#q_box_${qIdx} .bookmark-btn`);
                        if (bBtn && typeof toggleBookmark === 'function') { toggleBookmark(bBtn, qIdx); vibrate(18, 0.25, 0.1); }
                        return;
                    }
                    if (dir === 'down') {
                        if (typeof jumpToNextUnanswered === 'function') { jumpToNextUnanswered(); vibrate(18, 0.25, 0.1); }
                        return;
                    }
                }

                if (dir === 'left' || dir === 'right') {
                    let nextQ = qIdx + (dir === 'right' ? 1 : -1);
                    if (nextQ >= 0 && nextQ < activeQuizQuestions.length) {
                        focusAndScrollQuizQuestion(nextQ);
                        focusQuizQuestionFirst(nextQ);
                    }
                    return;
                }

                let targets = getQuizQuestionTargets(qIdx);
                if (!targets.length) return;
                let drawerEls = [];
                ['q_tip_drawer_' + qIdx, 'q_note_drawer_' + qIdx].forEach(did => {
                    let dr = document.getElementById(did);
                    if (dr && dr.style.display !== 'none' && isVisibleEl(dr)) {
                        drawerEls.push(...Array.from(dr.querySelectorAll('textarea, input:not([type="hidden"]), button')).filter(isVisibleEl));
                    }
                });
                let dIdx = drawerEls.indexOf(focusedEl);
                let idx = targets.indexOf(focusedEl);
                if (dir === 'down') {
                    if (dIdx >= 0) {
                        setFocus(dIdx < drawerEls.length - 1 ? drawerEls[dIdx + 1] : targets[0]);
                        return;
                    }
                    if (focusedEl && (focusedEl.classList.contains('q-tip-btn') || focusedEl.id === 'q_note_btn_' + qIdx)) {
                        setFocus(drawerEls.length ? drawerEls[0] : targets[0]);
                        return;
                    }
                    if (idx < 0) { setFocus(targets[0]); return; }
                    if (idx < targets.length - 1) { setFocus(targets[idx + 1]); return; }
                    if (!focusOneQuestionMode && qIdx < activeQuizQuestions.length - 1) {
                        focusAndScrollQuizQuestion(qIdx + 1);
                        focusQuizQuestionFirst(qIdx + 1);
                    }
                } else if (dir === 'up') {
                    if (dIdx >= 0) {
                        if (dIdx > 0) setFocus(drawerEls[dIdx - 1]);
                        else {
                            let tipBtn = document.getElementById('q_tip_btn_' + qIdx);
                            if (tipBtn && isVisibleEl(tipBtn)) setFocus(tipBtn);
                        }
                        return;
                    }
                    if (idx < 0) { setFocus(targets[targets.length - 1]); return; }
                    if (idx > 0) { setFocus(targets[idx - 1]); return; }
                    if (drawerEls.length) { setFocus(drawerEls[drawerEls.length - 1]); return; }
                    if (focusOneQuestionMode || qIdx === 0) {
                        let tipBtn = document.getElementById('q_tip_btn_' + qIdx);
                        if (tipBtn && isVisibleEl(tipBtn)) { setFocus(tipBtn); return; }
                    }
                    if (!focusOneQuestionMode && qIdx > 0) {
                        focusAndScrollQuizQuestion(qIdx - 1);
                        let prevT = getQuizQuestionTargets(qIdx - 1);
                        if (prevT.length) setFocus(prevT[prevT.length - 1]);
                    }
                }
            }

            function handleDirection(dir) {
                let layer = getActiveLayer();
                if (layer.type === 'keypad') {
                    handleKeypadDirection(dir);
                    return;
                }
                if (layer.type === 'quiz') {
                    handleQuizDirection(dir);
                    return;
                }
                if (layer.type === 'formula') {
                    handleFormulaDirection(dir);
                    return;
                }
                if (layer.type === 'flashcard' && (dir === 'left' || dir === 'right')) {
                    if (dir === 'right' && typeof nextFlashcard === 'function') nextFlashcard();
                    if (dir === 'left' && typeof prevFlashcard === 'function') prevFlashcard();
                    vibrate(15, 0.2, 0.05);
                    return;
                }
                if (focusedEl && (focusedEl.type === 'range' || focusedEl.type === 'number') && (dir === 'left' || dir === 'right')) {
                    let step = parseFloat(focusedEl.step) || 1;
                    let curV = parseFloat(focusedEl.value) || 0;
                    let minV = focusedEl.min !== '' ? parseFloat(focusedEl.min) : -Infinity;
                    let maxV = focusedEl.max !== '' ? parseFloat(focusedEl.max) : Infinity;
                    let nv = Math.max(minV, Math.min(maxV, curV + (dir === 'right' ? step : -step)));
                    focusedEl.value = String(nv);
                    focusedEl.dispatchEvent(new Event('input', { bubbles: true }));
                    focusedEl.dispatchEvent(new Event('change', { bubbles: true }));
                    return;
                }
                let next = findNextFocusable2D(focusedEl, dir, layer.root);
                if (next) setFocus(next);
            }

            function setSaShift(on) {
                saShift = !!on;
                let pane = document.getElementById('gp-sa-pane-abc');
                if (pane) {
                    pane.querySelectorAll('.gp-sa-key[data-gp-alpha="1"]').forEach(btn => {
                        let k = btn.dataset.gpKey || '';
                        btn.textContent = saShift ? k.toUpperCase() : k.toLowerCase();
                    });
                }
                let shBtn = document.getElementById('gp-sa-shift-btn');
                if (shBtn) shBtn.classList.toggle('is-shift-on', saShift);
            }

            function setSaViMode(on) {
                saViMode = !!on;
                let tVi = document.getElementById('gp-sa-tab-vi');
                let kVi = document.getElementById('gp-sa-key-vi');
                if (tVi) {
                    tVi.textContent = saViMode ? 'VI' : 'EN';
                    tVi.classList.toggle('is-active', saViMode);
                }
                if (kVi) {
                    kVi.textContent = saViMode ? 'VI' : 'EN';
                    kVi.classList.toggle('is-shift-on', saViMode);
                }
                updateContextBar();
            }

            function toggleSaVi() {
                setSaViMode(!saViMode);
            }

            function setSaLayout(mode) {
                saLayout = mode === 'abc' ? 'abc' : 'num';
                let kp = document.getElementById('gp-sa-keypad');
                let pNum = document.getElementById('gp-sa-pane-num');
                let pAbc = document.getElementById('gp-sa-pane-abc');
                let tNum = document.getElementById('gp-sa-tab-num');
                let tAbc = document.getElementById('gp-sa-tab-abc');
                if (kp) kp.classList.toggle('is-qwerty', saLayout === 'abc');
                if (pNum) pNum.classList.toggle('is-active', saLayout === 'num');
                if (pAbc) pAbc.classList.toggle('is-active', saLayout === 'abc');
                if (tNum) tNum.classList.toggle('is-active', saLayout === 'num');
                if (tAbc) tAbc.classList.toggle('is-active', saLayout === 'abc');
                let activePane = saLayout === 'abc' ? pAbc : pNum;
                if (activePane) {
                    let defKey = activePane.querySelector(saLayout === 'abc' ? '.gp-sa-key[data-gp-key="q"]' : '.gp-sa-key[data-gp-key="7"]') || activePane.querySelector('.gp-sa-key');
                    if (defKey) setFocus(defKey);
                }
                updateContextBar();
            }

            function isTextEntryInput(el) {
                if (!el) return false;
                if (el.tagName === 'TEXTAREA') return true;
                if (el.tagName === 'INPUT') {
                    return !/^(checkbox|radio|button|submit|reset|range|file|color|hidden)$/i.test(el.type || 'text');
                }
                return false;
            }
            let saPrevViMode = null;

            function handleKeypadDirection(dir) {
                let kp = document.getElementById('gp-sa-keypad');
                let pane = document.getElementById(saLayout === 'abc' ? 'gp-sa-pane-abc' : 'gp-sa-pane-num');
                if (!pane) return;
                let headBtns = kp ? Array.from(kp.querySelectorAll('.gp-sa-head button')).filter(isVisibleEl) : [];
                let keys = [...headBtns, ...Array.from(pane.querySelectorAll('.gp-sa-key')).filter(isVisibleEl)];
                if (!keys.length) return;
                if (!focusedEl || !keys.includes(focusedEl)) { setFocus(keys[0]); return; }
                let rows = [];
                keys.forEach(k => {
                    let r = k.getBoundingClientRect();
                    let cy = r.top + r.height / 2, cx = r.left + r.width / 2;
                    let row = rows.find(rw => Math.abs(rw.cy - cy) < 14);
                    if (!row) { row = { cy, items: [] }; rows.push(row); }
                    row.items.push({ el: k, cx });
                });
                rows.sort((a, b) => a.cy - b.cy);
                rows.forEach(rw => rw.items.sort((a, b) => a.cx - b.cx));
                let rIdx = -1, cIdx = -1;
                for (let ri = 0; ri < rows.length; ri++) {
                    let ci = rows[ri].items.findIndex(it => it.el === focusedEl);
                    if (ci >= 0) { rIdx = ri; cIdx = ci; break; }
                }
                if (rIdx < 0) { setFocus(keys[0]); return; }
                if (dir === 'left' || dir === 'right') {
                    let items = rows[rIdx].items;
                    let nextC = (cIdx + (dir === 'right' ? 1 : -1) + items.length) % items.length;
                    setFocus(items[nextC].el);
                } else {
                    let nextR = (rIdx + (dir === 'down' ? 1 : -1) + rows.length) % rows.length;
                    let curCx = rows[rIdx].items[cIdx].cx;
                    let best = rows[nextR].items[0], bestDist = Infinity;
                    rows[nextR].items.forEach(it => {
                        let d = Math.abs(it.cx - curCx);
                        if (d < bestDist) { bestDist = d; best = it; }
                    });
                    if (best) setFocus(best.el);
                }
            }

            function openSaKeypad(inp) {
                if (!inp || inp.disabled) return;
                saTargetInput = inp;
                let kp = document.getElementById('gp-sa-keypad');
                let prev = document.getElementById('gp-sa-preview-text');
                let isPw = inp.type === 'password';
                if (prev) prev.textContent = isPw ? '•'.repeat((inp.value || '').length) : (inp.value || '');
                let isSa = /^sa_\d+$/.test(String(inp.id || ''));
                let autoLayout = (inp.type === 'number' || isSa) ? 'num' : 'abc';
                if (isSa && typeof activeQuizQuestions !== 'undefined') {
                    let m = String(inp.id || '').match(/^sa_(\d+)$/);
                    let q = m ? activeQuizQuestions[parseInt(m[1], 10)] : null;
                    if (q && Array.isArray(q.answers) && q.answers.length) {
                        let fitsNum = q.answers.some(a => /^[0-9a-eA-E\s,.\-\/%;:()]+$/.test(String(a || '').trim()));
                        if (!fitsNum) autoLayout = 'abc';
                    }
                }
                if (isPw) {
                    if (saPrevViMode === null) saPrevViMode = saViMode;
                    saViMode = false;
                    let viBtn = document.getElementById('gp-sa-tab-vi');
                    if (viBtn) { viBtn.classList.remove('is-active'); viBtn.textContent = 'EN'; }
                } else if (saPrevViMode !== null) {
                    saViMode = saPrevViMode;
                    saPrevViMode = null;
                    let viBtn = document.getElementById('gp-sa-tab-vi');
                    if (viBtn) { viBtn.classList.toggle('is-active', !!saViMode); viBtn.textContent = saViMode ? 'VI' : 'EN'; }
                }
                setSaShift(false);
                if (kp) kp.style.display = 'block';
                setSaLayout(autoLayout);
            }

            function closeSaKeypad(commitAndCheck, opts) {
                let kp = document.getElementById('gp-sa-keypad');
                if (kp) kp.style.display = 'none';
                if (saPrevViMode !== null) {
                    saViMode = saPrevViMode;
                    saPrevViMode = null;
                    let viBtn = document.getElementById('gp-sa-tab-vi');
                    if (viBtn) { viBtn.classList.toggle('is-active', !!saViMode); viBtn.textContent = saViMode ? 'VI' : 'EN'; }
                }
                let target = saTargetInput;
                saTargetInput = null;
                if (target) {
                    // Always persist current typed value when closing or switching away
                    if (!target.disabled) {
                        try { target.dispatchEvent(new Event('input', { bubbles: true })); } catch(e) {}
                        try { target.dispatchEvent(new Event('change', { bubbles: true })); } catch(e) {}
                    }
                    if (!(opts && opts.skipFocusTarget)) {
                        setFocus(target);
                    }
                    if (commitAndCheck) {
                        let m = String(target.id || '').match(/^sa_(\d+)$/);
                        if (m) {
                            let qIdx = parseInt(m[1], 10);
                            if (quizInstantMode && typeof checkInstantShortAnswer === 'function') {
                                checkInstantShortAnswer(qIdx);
                                let info = instantCheckedMap && instantCheckedMap[qIdx];
                                if (info) vibrate(info.isFull ? 35 : 65, info.isFull ? 0.45 : 0.75, info.isFull ? 0.2 : 0.6);
                            } else if (focusOneQuestionMode && document.getElementById('focus-auto-next-cb')?.checked) {
                                stepFocusOneQuestion(1);
                            }
                        }
                    }
                }
                updateContextBar();
            }

            function applyTelexChar(text, ch) {
                const VOWEL_FAMILIES = {
                    a: ['aáàảãạ', 'ăắằẳẵặ', 'âấầẩẫậ'],
                    e: ['eéèẻẽẹ', 'êếềểễệ'],
                    i: ['iíìỉĩị'],
                    o: ['oóòỏõọ', 'ôốồổỗộ', 'ơớờởỡợ'],
                    u: ['uúùủũụ', 'ưứừửữự'],
                    y: ['yýỳỷỹỵ']
                };
                const TONE_MAP = { s: 1, f: 2, r: 3, x: 4, j: 5, z: 0 };
                const CHAR_INFO = {};
                Object.keys(VOWEL_FAMILIES).forEach(base => {
                    VOWEL_FAMILIES[base].forEach((row, shapeIdx) => {
                        for (let t = 0; t < row.length; t++) {
                            const c = row[t];
                            CHAR_INFO[c] = { base, shapeIdx, tone: t };
                        }
                    });
                });
                const isUpper = (c) => c === c.toUpperCase() && c !== c.toLowerCase();
                const matchCase = (orig, rep) => isUpper(orig) ? rep.toUpperCase() : rep;
                const getInfo = (c) => CHAR_INFO[c.toLowerCase()] || null;
                const makeChar = (base, shapeIdx, tone, orig) => {
                    const row = VOWEL_FAMILIES[base][shapeIdx];
                    return matchCase(orig, row[tone]);
                };

                const m = String(text || '').match(/([a-zA-Zà-ỹÀ-ỸđĐ]+)$/);
                if (!m) return String(text || '') + ch;
                const prefix = text.slice(0, m.index);
                const word = m[1];
                const chars = Array.from(word);
                const low = ch.toLowerCase();

                // Case 1: d -> đ (with undo)
                if (low === 'd') {
                    for (let i = chars.length - 1; i >= 0; i--) {
                        const cl = chars[i].toLowerCase();
                        if (cl === 'd' || cl === 'đ') {
                            if (cl === 'd') {
                                chars[i] = matchCase(chars[i], 'đ');
                                return prefix + chars.join('');
                            } else {
                                chars[i] = matchCase(chars[i], 'd');
                                return prefix + chars.join('') + ch;
                            }
                        }
                    }
                    return text + ch;
                }

                // Case 2: aa -> â, ee -> ê, oo -> ô (with undo & tone preservation)
                if (low === 'a' || low === 'e' || low === 'o') {
                    const circShape = low === 'a' ? 2 : 1;
                    for (let i = chars.length - 1; i >= 0; i--) {
                        const info = getInfo(chars[i]);
                        if (info && info.base === low) {
                            if (info.shapeIdx === circShape) {
                                chars[i] = makeChar(low, 0, info.tone, chars[i]);
                                return prefix + chars.join('') + ch;
                            } else {
                                chars[i] = makeChar(low, circShape, info.tone, chars[i]);
                                return prefix + chars.join('');
                            }
                        }
                    }
                    return text + ch;
                }

                // Case 3: w -> ă / ơ / ư / ươ (with undo & tone preservation)
                if (low === 'w') {
                    for (let i = chars.length - 2; i >= 0; i--) {
                        const i1 = getInfo(chars[i]);
                        const i2 = getInfo(chars[i + 1]);
                        if (i1 && i1.base === 'u' && i2 && i2.base === 'o') {
                            if (i1.shapeIdx === 1 && i2.shapeIdx === 2) {
                                chars[i] = makeChar('u', 0, i1.tone, chars[i]);
                                chars[i + 1] = makeChar('o', 0, i2.tone, chars[i + 1]);
                                return prefix + chars.join('') + ch;
                            } else {
                                chars[i] = makeChar('u', 1, i1.tone, chars[i]);
                                chars[i + 1] = makeChar('o', 2, i2.tone, chars[i + 1]);
                                return prefix + chars.join('');
                            }
                        }
                    }
                    for (let i = chars.length - 1; i >= 0; i--) {
                        const info = getInfo(chars[i]);
                        if (!info) continue;
                        if (info.base === 'a') {
                            const targetShape = info.shapeIdx === 1 ? 0 : 1;
                            chars[i] = makeChar('a', targetShape, info.tone, chars[i]);
                            return prefix + chars.join('') + (targetShape === 0 ? ch : '');
                        }
                        if (info.base === 'o') {
                            const targetShape = info.shapeIdx === 2 ? 0 : 2;
                            chars[i] = makeChar('o', targetShape, info.tone, chars[i]);
                            return prefix + chars.join('') + (targetShape === 0 ? ch : '');
                        }
                        if (info.base === 'u') {
                            const targetShape = info.shapeIdx === 1 ? 0 : 1;
                            chars[i] = makeChar('u', targetShape, info.tone, chars[i]);
                            return prefix + chars.join('') + (targetShape === 0 ? ch : '');
                        }
                    }
                    return text + ch;
                }

                // Case 4: Tone marks (s, f, r, x, j, z)
                if (Object.prototype.hasOwnProperty.call(TONE_MAP, low)) {
                    const targetTone = TONE_MAP[low];
                    let vIdxs = [];
                    for (let i = 0; i < chars.length; i++) {
                        if (getInfo(chars[i])) vIdxs.push(i);
                    }
                    if (!vIdxs.length) return text + ch;

                    // Skip leading u in qu+vowel and i in gi+vowel
                    if (vIdxs.length >= 2) {
                        const firstV = vIdxs[0];
                        const firstC = chars[firstV].toLowerCase();
                        const prevC = firstV > 0 ? chars[firstV - 1].toLowerCase() : '';
                        if ((prevC === 'q' && getInfo(firstC) && getInfo(firstC).base === 'u') ||
                            (prevC === 'g' && getInfo(firstC) && getInfo(firstC).base === 'i')) {
                            vIdxs = vIdxs.slice(1);
                        }
                    }

                    if (targetTone === 0) {
                        let changed = false;
                        for (let i = 0; i < chars.length; i++) {
                            const info = getInfo(chars[i]);
                            if (info && info.tone > 0) {
                                chars[i] = makeChar(info.base, info.shapeIdx, 0, chars[i]);
                                changed = true;
                            }
                        }
                        return changed ? prefix + chars.join('') : text + ch;
                    }

                    // If any vowel already has targetTone, undo it and append ch
                    const existingIdx = vIdxs.find(i => {
                        const info = getInfo(chars[i]);
                        return info && info.tone === targetTone;
                    });
                    if (existingIdx !== undefined) {
                        const info = getInfo(chars[existingIdx]);
                        chars[existingIdx] = makeChar(info.base, info.shapeIdx, 0, chars[existingIdx]);
                        return prefix + chars.join('') + ch;
                    }

                    // Pick target vowel index for tone placement
                    let pickIdx = vIdxs[0];
                    const shaped = vIdxs.filter(i => {
                        const info = getInfo(chars[i]);
                        return info && info.shapeIdx > 0;
                    });
                    if (shaped.length) {
                        pickIdx = shaped[shaped.length - 1];
                    } else if (vIdxs.length === 1) {
                        pickIdx = vIdxs[0];
                    } else if (vIdxs.length === 2) {
                        const lastV = vIdxs[1];
                        const hasTrailingConsonant = lastV < chars.length - 1;
                        const pair = getInfo(chars[vIdxs[0]]).base + getInfo(chars[vIdxs[1]]).base;
                        if (hasTrailingConsonant || pair === 'oa' || pair === 'oe' || pair === 'uy') {
                            pickIdx = vIdxs[1];
                        } else {
                            pickIdx = vIdxs[0];
                        }
                    } else {
                        pickIdx = vIdxs[1];
                    }

                    // Clear existing tone on all vowels in cluster, then apply new tone
                    for (let i = 0; i < vIdxs.length; i++) {
                        const info = getInfo(chars[vIdxs[i]]);
                        if (info && info.tone > 0) {
                            chars[vIdxs[i]] = makeChar(info.base, info.shapeIdx, 0, chars[vIdxs[i]]);
                        }
                    }
                    const pInfo = getInfo(chars[pickIdx]);
                    chars[pickIdx] = makeChar(pInfo.base, pInfo.shapeIdx, targetTone, chars[pickIdx]);
                    return prefix + chars.join('');
                }

                return text + ch;
            }

            function applySaKey(k) {
                if (k === 'MODE_ABC') { setSaLayout('abc'); vibrate(15, 0.2, 0.05); return; }
                if (k === 'MODE_NUM') { setSaLayout('num'); vibrate(15, 0.2, 0.05); return; }
                if (k === 'SHIFT') { setSaShift(!saShift); vibrate(15, 0.2, 0.05); return; }
                if (k === 'TOGGLE_VI') { toggleSaVi(); vibrate(15, 0.2, 0.05); return; }
                if (!saTargetInput || saTargetInput.disabled) return;
                if (k === 'BACK') saTargetInput.value = saTargetInput.value.slice(0, -1);
                else if (k === 'CLEAR') saTargetInput.value = '';
                else if (k === 'DONE') { closeSaKeypad(true); return; }
                else {
                    let ch = (saLayout === 'abc' && saShift && /^[a-z]$/.test(k)) ? k.toUpperCase() : k;
                    if (saLayout === 'abc' && saViMode && /^[a-zA-Z]$/.test(ch)) {
                        saTargetInput.value = applyTelexChar(saTargetInput.value, ch);
                    } else {
                        saTargetInput.value += ch;
                    }
                }
                saTargetInput.dispatchEvent(new Event('input', { bubbles: true }));
                let prev = document.getElementById('gp-sa-preview-text');
                if (prev) prev.textContent = saTargetInput.type === 'password' ? '•'.repeat((saTargetInput.value || '').length) : saTargetInput.value;
                vibrate(15, 0.2, 0.05);
            }

            let helpReturnFocusEl = null, confirmReturnFocusEl = null;
            function openConfirm(titleOrMsg, msgOrCb, maybeCb) {
                let msg = titleOrMsg, cb = msgOrCb;
                if (typeof maybeCb === 'function') {
                    msg = [titleOrMsg, msgOrCb].filter(Boolean).join('\n');
                    cb = maybeCb;
                }
                confirmReturnFocusEl = focusedEl;
                confirmCb = typeof cb === 'function' ? cb : null;
                let m = document.getElementById('gp-confirm-modal');
                let msgEl = document.getElementById('gp-confirm-msg');
                if (msgEl) msgEl.textContent = msg || 'Xác nhận thao tác?';
                if (m) m.style.display = 'flex';
                let cancelBtn = document.getElementById('gp-confirm-cancel-btn');
                if (cancelBtn) setFocus(cancelBtn);
            }

            function closeConfirm(accepted) {
                let m = document.getElementById('gp-confirm-modal');
                if (m) m.style.display = 'none';
                let cb = confirmCb;
                let retEl = confirmReturnFocusEl;
                confirmCb = null;
                confirmReturnFocusEl = null;
                if (accepted && cb) cb();
                else if (retEl && retEl.isConnected && isVisibleEl(retEl)) setFocus(retEl);
            }

            function toggleHelp(force) {
                let hp = document.getElementById('gp-help-popover');
                if (!hp) return;
                let willOpen = typeof force === 'boolean' ? force : (hp.style.display === 'none' || !hp.style.display);
                if (willOpen) helpReturnFocusEl = focusedEl;
                hp.style.display = willOpen ? 'flex' : 'none';
                syncPrefsUI();
                if (willOpen) {
                    let closeBtn = document.getElementById('gp-help-close-btn') || hp.querySelector('select, input, button');
                    if (closeBtn) setFocus(closeBtn);
                } else if (helpReturnFocusEl && helpReturnFocusEl.isConnected && isVisibleEl(helpReturnFocusEl)) {
                    setFocus(helpReturnFocusEl);
                    helpReturnFocusEl = null;
                }
            }

            function closeHelp() { toggleHelp(false); }

            function triggerInstantRumble(qIdx) {
                if (!quizInstantMode || !instantCheckedMap || !instantCheckedMap[qIdx]) return;
                let ok = !!instantCheckedMap[qIdx].isFull;
                if (ok) vibrate(35, 0.45, 0.2);
                else {
                    vibrate(60, 0.75, 0.6);
                    setTimeout(() => vibrate(60, 0.75, 0.6), 110);
                }
            }

            function handlePressA() {
                let layer = getActiveLayer();
                if (layer.type === 'nav-grid') {
                    if (focusedEl && focusedEl.classList.contains('nav-btn')) {
                        focusedEl.click();
                        exitNavGridMode();
                        vibrate(20, 0.3, 0.1);
                    }
                    return;
                }
                if (layer.type === 'confirm' || layer.type === 'help' || layer.type === 'modal' || layer.type === 'popover' || layer.type === 'fm-filter-drawer' || layer.type === 'fm-unit-picker' || layer.type === 'fm-quick-menu') {
                    if (!focusedEl || !layer.root.contains(focusedEl)) {
                        let first = getCandidates(layer.root)[0];
                        if (first) setFocus(first);
                    }
                    if (focusedEl && isTextEntryInput(focusedEl) && !focusedEl.disabled && !focusedEl.readOnly) {
                        openSaKeypad(focusedEl);
                        vibrate(18, 0.25, 0.08);
                        return;
                    }
                    if (focusedEl) { focusedEl.click(); vibrate(20, 0.3, 0.1); }
                    return;
                }
                if (layer.type === 'formula') {
                    if (!focusedEl || !layer.root.contains(focusedEl)) { restoreFormulaFocus(); }
                    if (!focusedEl) return;
                    if (focusedEl.classList.contains('fm-var-unit-inp') || focusedEl.id === 'fm-unit-inp') {
                        openFormulaUnitPicker(focusedEl);
                        vibrate(18, 0.25, 0.08);
                        return;
                    }
                    if (focusedEl.id === 'fm-search-inp') {
                        openSaKeypad(focusedEl);
                        vibrate(18, 0.25, 0.08);
                        return;
                    }
                    if (focusedEl.id === 'fm-type-inp' && document.body.classList.contains('gp-fm-10ft')) {
                        let firstKey = document.querySelector('#fm-type-kbd-mount .fm-sym-btn');
                        if (firstKey) setFocus(firstKey);
                        return;
                    }
                    focusedEl.click();
                    vibrate(20, 0.3, 0.1);
                    return;
                }
                if (layer.type === 'keypad') {
                    if (focusedEl && focusedEl.dataset && focusedEl.dataset.gpKey) applySaKey(focusedEl.dataset.gpKey);
                    else if (focusedEl && typeof focusedEl.click === 'function') { focusedEl.click(); vibrate(18, 0.25, 0.08); }
                    return;
                }
                if (layer.type === 'flashcard') {
                    if (focusedEl && focusedEl.closest && !focusedEl.closest('#fc-card') && typeof focusedEl.click === 'function') {
                        focusedEl.click();
                        vibrate(20, 0.3, 0.1);
                        return;
                    }
                    if (typeof flipFlashcard === 'function') flipFlashcard();
                    vibrate(20, 0.3, 0.1);
                    return;
                }
                if (layer.type === 'manage') {
                    if (!focusedEl || (!layer.root.contains(focusedEl) && !(focusedEl.closest && focusedEl.closest('.top-toolbar')))) {
                        let firstCard = layer.root.querySelector('.deck-card');
                        if (firstCard && isVisibleEl(firstCard)) setFocus(firstCard);
                    }
                    if (focusedEl && focusedEl.classList.contains('deck-card')) {
                        let sid = focusedEl.getAttribute('data-set-id');
                        if (sid && typeof openSet === 'function') { openSet(sid); vibrate(22, 0.35, 0.12); }
                        return;
                    }
                    if (focusedEl && isTextEntryInput(focusedEl) && !focusedEl.disabled && !focusedEl.readOnly) {
                        openSaKeypad(focusedEl);
                        vibrate(18, 0.25, 0.08);
                        return;
                    }
                    if (focusedEl) { focusedEl.click(); vibrate(20, 0.3, 0.1); }
                    return;
                }
                if (layer.type === 'quiz') {
                    let qIdx = typeof activeQuizFocusIdx === 'number' ? activeQuizFocusIdx : 0;
                    if (!focusedEl || !layer.root.contains(focusedEl)) focusQuizQuestionFirst(qIdx);
                    if (!focusedEl) return;
                    if (focusedEl.classList.contains('option-item')) {
                        let rad = focusedEl.querySelector('input[type="radio"]');
                        if (rad && !rad.disabled) {
                            rad.checked = true;
                            rad.dispatchEvent(new Event('change', { bubbles: true }));
                            vibrate(20, 0.3, 0.1);
                            triggerInstantRumble(qIdx);
                        }
                        return;
                    }
                    if (focusedEl.classList.contains('tf-square-btn')) {
                        let rad = focusedEl.querySelector('input[type="radio"]');
                        if (rad && !rad.disabled) {
                            rad.checked = true;
                            rad.dispatchEvent(new Event('change', { bubbles: true }));
                            vibrate(20, 0.3, 0.1);
                            triggerInstantRumble(qIdx);
                            let row = focusedEl.closest('.tf-item-row');
                            let box = document.getElementById('q_box_' + qIdx);
                            if (row && box) {
                                let rows = Array.from(box.querySelectorAll('.tf-item-row')).filter(isVisibleEl);
                                let ri = rows.indexOf(row);
                                if (ri >= 0 && ri < rows.length - 1) {
                                    let nextBtn = rows[ri + 1].querySelector('.tf-square-btn');
                                    if (nextBtn) setFocus(nextBtn);
                                }
                            }
                        }
                        return;
                    }
                    if (isTextEntryInput(focusedEl) && !focusedEl.disabled && !focusedEl.readOnly) {
                        openSaKeypad(focusedEl);
                        vibrate(18, 0.25, 0.08);
                        return;
                    }
                    focusedEl.click();
                    vibrate(20, 0.3, 0.1);
                    return;
                }
                if (focusedEl && isTextEntryInput(focusedEl) && !focusedEl.disabled && !focusedEl.readOnly) {
                    openSaKeypad(focusedEl);
                    vibrate(18, 0.25, 0.08);
                    return;
                }
                if (focusedEl) { focusedEl.click(); vibrate(20, 0.3, 0.1); }
            }

            function handlePressB() {
                let layer = getActiveLayer();
                if (layer.type === 'lightbox') { layer.root.remove(); return; }
                if (layer.type === 'confirm') { closeConfirm(false); return; }
                if (layer.type === 'fm-unit-picker') { closeFormulaUnitPicker(); return; }
                if (layer.type === 'fm-filter-drawer') { closeFormulaFilterDrawer(); return; }
                if (layer.type === 'fm-quick-menu') { closeFormulaQuickMenu(); return; }
                if (layer.type === 'help') { closeHelp(); return; }
                if (layer.type === 'keypad') { closeSaKeypad(false); return; }
                if (layer.type === 'hl-popover') { if (typeof closeHlNotePopover === 'function') closeHlNotePopover(); else layer.root.style.display = 'none'; return; }
                if (layer.type === 'trans-popover') { layer.root.style.display = 'none'; return; }
                if (layer.type === 'trans-widget') { layer.root.classList.remove('is-open'); layer.root.style.display = 'none'; return; }
                if (layer.type === 'nav-grid') { exitNavGridMode(); return; }
                if (layer.type === 'modal') {
                    if (layer.id === 'fm-editor-modal' && typeof closeFormulaEditor === 'function') closeFormulaEditor();
                    else if (layer.id === 'fm-share-modal' && typeof closeFormulaShareModal === 'function') closeFormulaShareModal();
                    else if (layer.id === 'smart-submit-modal' && typeof closeSmartSubmitModal === 'function') closeSmartSubmitModal();
                    else if (layer.id === 'mixed-quiz-modal' && typeof closeMixedQuizConfigModal === 'function') closeMixedQuizConfigModal();
                    else if (layer.id === 'leaderboard-modal' && typeof closeLeaderboardModal === 'function') closeLeaderboardModal();
                    else if (layer.id === 'app-update-modal' && typeof closeAppUpdateModal === 'function') closeAppUpdateModal(true);
                    else if (layer.id === 'auth-modal' && typeof closeAuthModal === 'function') closeAuthModal();
                    else layer.root.style.display = 'none';
                    return;
                }
                if (layer.type === 'formula' && typeof fmState !== 'undefined') {
                    if (fmState.tab === 'flashcard' && fmState.fcFlipped && !fmState.fcDone && typeof flipFormulaCard === 'function') {
                        flipFormulaCard(); vibrate(15, 0.2, 0.05); return;
                    }
                    let inProgressQuiz = fmState.tab === 'quiz' && fmState.quizList.length > 0 && fmState.quizIdx < fmState.quizList.length && (fmState.quizIdx > 0 || fmState.quizAnswered);
                    let inProgressBld = fmState.tab === 'builder' && fmState.bldOrder.length > 0 && fmState.bldIdx < fmState.bldOrder.length && (fmState.bldIdx > 0 || fmState.bldAnswered || (fmState.bldCur && (fmState.bldCur.userVal || (fmState.bldPicked && fmState.bldPicked.length))));
                    if (inProgressQuiz || inProgressBld) {
                        openConfirm('Thoát luyện công thức?', 'Bạn đang làm dở lượt luyện tập. Thoát về Trang chủ?', () => { if (typeof backToManager === 'function') backToManager(); });
                        return;
                    }
                    openConfirm('Quay về Trang chủ?', 'Đóng màn hình học công thức và quay về Trang chủ?', () => { if (typeof backToManager === 'function') backToManager(); });
                    return;
                }
                if (layer.type === 'popover') { layer.root.classList.remove('is-open'); return; }
                if (layer.type === 'passage-sheet') { if (typeof toggleMobilePassageSheet === 'function') toggleMobilePassageSheet(false); return; }
                if (layer.type === 'quiz') {
                    if (document.body.classList.contains('mobile-nav-open') || document.body.classList.contains('mobile-marker-open')) {
                        if (typeof closeMobileQuizPanels === 'function') closeMobileQuizPanels(false);
                        return;
                    }
                    if (document.body.classList.contains('focus-mode')) { toggleFocusMode(false); return; }
                    if (typeof exitQuiz === 'function') exitQuiz();
                    return;
                }
                if (layer.type === 'setup' || layer.type === 'flashcard' || layer.type === 'result') {
                    if (typeof backToManager === 'function') backToManager();
                    return;
                }
                if (layer.type === 'manage') {
                    let openMenus = Array.from(document.querySelectorAll('.deck-overflow-menu.is-open'));
                    if (openMenus.length) { openMenus.forEach(m => m.classList.remove('is-open')); return; }
                    let formBox = document.getElementById('new-set-form-box');
                    if (formBox && formBox.style.display && formBox.style.display !== 'none') {
                        formBox.style.display = 'none';
                        return;
                    }
                }
            }

            function handlePressX() {
                let layer = getActiveLayer();
                if (layer.type === 'keypad') { applySaKey('BACK'); return; }
                if (layer.type === 'quiz') {
                    let bBtn = document.querySelector(`#q_box_${activeQuizFocusIdx} .bookmark-btn`);
                    if (bBtn && typeof toggleBookmark === 'function') { toggleBookmark(bBtn, activeQuizFocusIdx); vibrate(18, 0.25, 0.1); }
                    return;
                }
                if (layer.type === 'manage' && focusedEl && focusedEl.classList.contains('deck-card')) {
                    let sid = focusedEl.getAttribute('data-set-id');
                    let cb = focusedEl.querySelector('input[type="checkbox"]');
                    if (sid && cb && typeof toggleDeckMultiSelect === 'function') {
                        cb.checked = !cb.checked;
                        toggleDeckMultiSelect(sid, cb.checked);
                        vibrate(18, 0.25, 0.1);
                    }
                    return;
                }
                if (layer.type === 'flashcard' && typeof toggleFcMastered === 'function') {
                    toggleFcMastered(); vibrate(18, 0.25, 0.1);
                }
                if (layer.type === 'fm-unit-picker') {
                    fmUnitDraft = fmUnitDraft.slice(0, -1);
                    renderFormulaUnitPicker();
                    vibrate(15, 0.2, 0.05);
                    return;
                }
                if (layer.type === 'formula' && typeof fmState !== 'undefined') {
                    if (fmState.tab === 'sheet') {
                        let card = focusedEl && focusedEl.closest ? focusedEl.closest('.fm-card') : null;
                        let cb = card ? card.querySelector('.fm-pick-cb') : null;
                        if (cb) {
                            cb.checked = !cb.checked;
                            cb.dispatchEvent(new Event('change', { bubbles: true }));
                            vibrate(18, 0.25, 0.1);
                            return;
                        }
                        if (typeof togglePickVisibleFormulas === 'function') { togglePickVisibleFormulas(); vibrate(18, 0.25, 0.1); }
                        return;
                    }
                    if (fmState.tab === 'flashcard' && typeof markFormulaMastered === 'function') {
                        markFormulaMastered(true); vibrate(18, 0.25, 0.1); return;
                    }
                    if (fmState.tab === 'quiz' && fmState.quizAnswered) {
                        let mb = document.querySelector('#fm-quiz-fb button:not(#fm-quiz-next-btn):not(:disabled)');
                        if (mb) { mb.click(); vibrate(18, 0.25, 0.1); }
                        return;
                    }
                    if (fmState.tab === 'builder' && !fmState.bldAnswered) {
                        if (focusedEl && (focusedEl.classList.contains('fm-var-unit-inp') || focusedEl.id === 'fm-unit-inp')) {
                            focusedEl.value = '';
                            focusedEl.dispatchEvent(new Event('input', { bubbles: true }));
                            vibrate(15, 0.2, 0.05);
                            return;
                        }
                        if (fmState.bldMode === 'type' && typeof bkspFmInput === 'function') {
                            bkspFmInput('fm-type-inp', 'updateFmTypePreview'); vibrate(15, 0.2, 0.05); return;
                        }
                        if (fmState.bldMode === 'tokens' && typeof undoFmBldToken === 'function') {
                            undoFmBldToken(); vibrate(15, 0.2, 0.05); return;
                        }
                    }
                }
            }

            function handlePressY() {
                let layer = getActiveLayer();
                if (layer.type === 'keypad') { applySaKey(' '); return; }
                if (layer.type === 'quiz' && typeof jumpToNextUnanswered === 'function') {
                    jumpToNextUnanswered();
                    focusQuizQuestionFirst(activeQuizFocusIdx);
                    vibrate(18, 0.25, 0.1);
                    return;
                }
                if (layer.type === 'manage' && focusedEl && focusedEl.classList.contains('deck-card')) {
                    let sid = focusedEl.getAttribute('data-set-id');
                    if (sid && typeof startFlashcardMode === 'function') { startFlashcardMode(sid); vibrate(20, 0.3, 0.1); }
                    return;
                }
                if (layer.type === 'setup' && typeof startFlashcardMode === 'function') { startFlashcardMode(currentActiveSetId); return; }
                if (layer.type === 'flashcard' && typeof shuffleFlashcards === 'function') { shuffleFlashcards(); vibrate(20, 0.3, 0.1); return; }
                if (layer.type === 'formula' && typeof fmState !== 'undefined') {
                    if (fmState.tab === 'sheet') {
                        let sInp = document.getElementById('fm-search-inp');
                        if (fmState.searchQuery && typeof updateFmSearchQuery === 'function') {
                            updateFmSearchQuery(''); showJumpToast('Đã xóa tìm kiếm'); vibrate(15, 0.2, 0.05);
                        } else if (sInp) {
                            openSaKeypad(sInp); vibrate(18, 0.25, 0.08);
                        }
                        return;
                    }
                    if (fmState.tab === 'flashcard' && !fmState.fcDone) {
                        if (!fmState.fcFlipped) {
                            fmState.fcShowHint = !fmState.fcShowHint;
                            if (typeof renderFormulaFlashcard === 'function') renderFormulaFlashcard();
                            vibrate(15, 0.2, 0.05);
                        } else if (typeof shuffleFormulaFlashcards === 'function') {
                            shuffleFormulaFlashcards(); vibrate(20, 0.3, 0.1);
                        }
                        return;
                    }
                    if (fmState.tab === 'quiz') {
                        let limits = [0, 10, 20];
                        let nextLim = limits[(limits.indexOf(fmState.sessionLimit || 0) + 1) % limits.length];
                        if (typeof setFormulaSessionLimit === 'function') { setFormulaSessionLimit(nextLim); showJumpToast('Giới hạn: ' + (nextLim ? nextLim + ' câu' : 'Tất cả')); vibrate(18, 0.25, 0.08); }
                        return;
                    }
                    if (fmState.tab === 'builder' && typeof setFormulaBuilderMode === 'function') {
                        setFormulaBuilderMode(fmState.bldMode === 'type' ? 'tokens' : 'type');
                        showJumpToast(fmState.bldMode === 'type' ? 'Chế độ: Tự nhập' : 'Chế độ: Ghép thành phần');
                        vibrate(18, 0.25, 0.08);
                        return;
                    }
                }
                if (layer.type === 'result') {
                    let rb = document.getElementById('retry-incorrect-btn');
                    if (rb && rb.style.display !== 'none' && typeof startRetryIncorrect === 'function') startRetryIncorrect();
                }
            }

            function cycleButtons(selector, delta) {
                let btns = Array.from(document.querySelectorAll(selector)).filter(isVisibleEl);
                if (btns.length <= 1) return;
                let ci = btns.findIndex(b => b.classList.contains('active'));
                let ni = ((ci < 0 ? 0 : ci) + delta + btns.length) % btns.length;
                btns[ni].click();
                vibrate(15, 0.2, 0.05);
            }

            function handleBumper(delta, stepSize) {
                let layer = getActiveLayer();
                if (layer.type === 'fm-unit-picker') {
                    const uTabs = ['quick', 'custom', 'abc'];
                    fmUnitTab = uTabs[(uTabs.indexOf(fmUnitTab) + delta + uTabs.length) % uTabs.length];
                    renderFormulaUnitPicker();
                    vibrate(15, 0.2, 0.05);
                    return;
                }
                if (layer.type === 'modal' && layer.id === 'fm-editor-modal' && typeof FM_KBD_TABS !== 'undefined' && typeof setFmKbdTab === 'function') {
                    let ks = Object.keys(FM_KBD_TABS);
                    let ci = ks.indexOf(fmState.kbdTab);
                    setFmKbdTab(ks[((ci < 0 ? 0 : ci) + delta + ks.length) % ks.length], 'fm-ed-eq', 'updateFormulaEditorPreview');
                    vibrate(15, 0.2, 0.05);
                    return;
                }
                if (layer.type === 'formula' && typeof fmState !== 'undefined') {
                    const fmTabs = ['sheet', 'flashcard', 'quiz', 'builder'];
                    let ci = fmTabs.indexOf(fmState.tab);
                    let ni = ((ci < 0 ? 0 : ci) + delta + fmTabs.length) % fmTabs.length;
                    if (typeof switchFormulaTab === 'function') {
                        switchFormulaTab(fmTabs[ni]);
                        vibrate(15, 0.2, 0.05);
                        setTimeout(() => restoreFormulaFocus(), 30);
                    }
                    return;
                }
                if (layer.type === 'keypad') {
                    setSaLayout(saLayout === 'num' ? 'abc' : 'num');
                    vibrate(15, 0.2, 0.05);
                    return;
                }
                if (layer.type === 'nav-grid') {
                    cycleButtons('#nav-filter-bar .nav-filter-btn[data-filter]', delta);
                    return;
                }
                if (layer.type === 'quiz') {
                    let step = stepSize || 1;
                    let total = activeQuizQuestions ? activeQuizQuestions.length : 1;
                    let nextQ = Math.max(0, Math.min(total - 1, activeQuizFocusIdx + delta * step));
                    focusAndScrollQuizQuestion(nextQ, { center: true });
                    focusQuizQuestionFirst(nextQ, { skipAutoKeypad: step > 1, skipScroll: true });
                    if (step > 1) showJumpToast(`Câu ${nextQ + 1} / ${total}`);
                    vibrate(15, 0.2, 0.05);
                } else if (layer.type === 'manage') {
                    cycleButtons('#deck-filter-bar .deck-filter-chip', delta);
                } else if (layer.type === 'flashcard') {
                    if (delta > 0 && typeof nextFlashcard === 'function') nextFlashcard();
                    if (delta < 0 && typeof prevFlashcard === 'function') prevFlashcard();
                    vibrate(15, 0.2, 0.05);
                } else if (layer.type === 'result') {
                    cycleButtons('#review-filter-bar .review-filter-btn', delta);
                }
            }

            function handleTrigger(delta) {
                let layer = getActiveLayer();
                if (layer.type === 'keypad') {
                    let quizScreen = document.getElementById('quiz-screen');
                    if (quizScreen && quizScreen.style.display !== 'none' && typeof stepQuizSectionTab === 'function') {
                        closeSaKeypad(false, { skipFocusTarget: true });
                        if (stepQuizSectionTab(delta, true)) {
                            focusQuizQuestionFirst(activeQuizFocusIdx);
                            vibrate(18, 0.25, 0.08);
                        } else {
                            focusQuizQuestionFirst(activeQuizFocusIdx);
                        }
                    }
                    return;
                }
                if (layer.type === 'formula' && typeof fmState !== 'undefined') {
                    if (fmState.tab === 'sheet') {
                        let chaps = ['all'];
                        fmState.items.forEach(it => { if (it.chapter && !chaps.includes(it.chapter)) chaps.push(it.chapter); });
                        let ci = chaps.indexOf(fmState.chapterFilter);
                        let nextCh = chaps[((ci < 0 ? 0 : ci) + delta + chaps.length) % chaps.length];
                        if (typeof setFormulaChapter === 'function') { setFormulaChapter(nextCh); showJumpToast(nextCh === 'all' ? 'Tất cả chương' : nextCh); vibrate(15, 0.2, 0.05); }
                        return;
                    }
                    if (fmState.tab === 'flashcard' && typeof stepFormulaCard === 'function') {
                        stepFormulaCard(delta); vibrate(15, 0.2, 0.05); return;
                    }
                    if (fmState.tab === 'quiz' && typeof setFormulaQuizMode === 'function') {
                        const qModes = ['mixed', 'forward', 'reverse', 'derive', 'unit'];
                        let ci = qModes.indexOf(fmState.quizMode);
                        let nm = qModes[((ci < 0 ? 0 : ci) + delta + qModes.length) % qModes.length];
                        setFormulaQuizMode(nm); vibrate(15, 0.2, 0.05); return;
                    }
                    if (fmState.tab === 'builder' && fmState.bldMode === 'type' && typeof setFmKbdTab === 'function') {
                        let kTabs = document.body.classList.contains('gp-fm-10ft') ? ['basic', 'greek', 'func', 'alpha'] : ['basic', 'greek', 'func'];
                        let ci = kTabs.indexOf(fmState.kbdTab);
                        let nk = kTabs[((ci < 0 ? 0 : ci) + delta + kTabs.length) % kTabs.length];
                        setFmKbdTab(nk, 'fm-type-inp', 'updateFmTypePreview');
                        vibrate(15, 0.2, 0.05);
                        return;
                    }
                }
                if (layer.type === 'quiz' && typeof stepQuizSectionTab === 'function') {
                    if (stepQuizSectionTab(delta, true)) {
                        focusQuizQuestionFirst(activeQuizFocusIdx);
                        vibrate(18, 0.25, 0.08);
                    }
                } else if (layer.type === 'manage') {
                    cycleButtons('#deck-term-bar .deck-filter-chip', delta);
                } else if (layer.type === 'flashcard') {
                    cycleButtons('#fc-section-bar .fc-sec-pill', delta);
                }
            }

            function handleMenuPress() {
                let layer = getActiveLayer();
                if (layer.type === 'fm-unit-picker') { applyUnitValueAndAdvance(fmUnitDraft); return; }
                if (layer.type === 'modal' && layer.id === 'fm-editor-modal' && typeof saveFormulaFromEditor === 'function') { saveFormulaFromEditor(); return; }
                if (layer.type === 'formula' && typeof fmState !== 'undefined') {
                    if (fmState.tab === 'builder') {
                        if (fmState.bldAnswered) {
                            let nb = document.getElementById('fm-bld-next-btn');
                            if (nb) { nb.click(); vibrate(20, 0.3, 0.1); return; }
                        } else {
                            if (fmState.bldMode === 'type' && typeof checkFmTypeAnswer === 'function') { checkFmTypeAnswer(); vibrate(22, 0.35, 0.12); return; }
                            if (fmState.bldMode === 'tokens' && typeof checkFmBuilder === 'function') { checkFmBuilder(); vibrate(22, 0.35, 0.12); return; }
                        }
                    }
                    if (fmState.tab === 'quiz' && fmState.quizAnswered) {
                        let nb = document.getElementById('fm-quiz-next-btn');
                        if (nb) { nb.click(); vibrate(20, 0.3, 0.1); return; }
                    }
                    openFormulaQuickMenu();
                    vibrate(18, 0.25, 0.08);
                    return;
                }
                if (layer.type === 'keypad') { closeSaKeypad(true); return; }
                if (layer.type === 'quiz' && typeof requestSubmitQuiz === 'function') {
                    requestSubmitQuiz();
                    let sm = document.getElementById('smart-submit-modal');
                    if (sm && sm.style.display !== 'none') {
                        let subBtn = sm.querySelector('.btn-pass') || sm.querySelector('.btn');
                        if (subBtn) setFocus(subBtn);
                    }
                    return;
                }
                if (layer.type === 'manage') {
                    if (typeof selectedMixedSetIds !== 'undefined' && selectedMixedSetIds.size >= 2 && typeof openMixedQuizConfigModal === 'function') {
                        openMixedQuizConfigModal();
                    } else {
                        let rb = document.querySelector('#resume-banner button');
                        if (rb && isVisibleEl(rb)) rb.click();
                    }
                    return;
                }
                if (layer.type === 'setup' && typeof startQuiz === 'function') { startQuiz(); return; }
                if (layer.type === 'result' && typeof restartCurrentQuiz === 'function') { restartCurrentQuiz(); }
            }

            function handleRightStickScroll(axY, dt, axX) {
                let hasY = Math.abs(axY || 0) >= 0.22;
                let hasX = Math.abs(axX || 0) >= 0.25;
                if (!hasY && !hasX) return;
                let mult = 18 * (Number(prefs.scrollSpeed) || 1) * (Math.min(dt, 50) / 16.67);
                let speedY = hasY ? ((prefs.invertScrollY ? -Math.sign(axY) : Math.sign(axY)) * Math.pow((Math.abs(axY) - 0.22) / 0.78, 1.8) * mult) : 0;
                let speedX = hasX ? (Math.sign(axX) * Math.pow((Math.abs(axX) - 0.25) / 0.75, 1.8) * mult) : 0;
                let layer = getActiveLayer();
                if (layer.type === 'formula' && typeof fmState !== 'undefined') {
                    if (hasX) {
                        let hTarget = (focusedEl && focusedEl.closest && focusedEl.closest('.fm-eq-box, .fm-sym-table-wrap, .fm-fc-eq, .fm-preview-box'))
                            || (focusedEl && focusedEl.closest && focusedEl.closest('.fm-card') && focusedEl.closest('.fm-card').querySelector('.fm-eq-box, .fm-sym-table-wrap'))
                            || document.querySelector('#fm-pane-' + fmState.tab + ' .fm-fc-eq, #fm-pane-' + fmState.tab + ' .fm-sym-table-wrap');
                        if (hTarget && hTarget.scrollWidth > hTarget.clientWidth + 4) { hTarget.scrollLeft += speedX; }
                    }
                    if (hasY) {
                        if (fmState.tab === 'flashcard') {
                            let sc = document.querySelector('#fm-fc-card .fm-fc-back-scroll');
                            if (sc && sc.scrollHeight > sc.clientHeight + 4) { sc.scrollTop += speedY; return; }
                        } else if (fmState.tab === 'quiz') {
                            let fb = document.getElementById('fm-quiz-fb');
                            if (fb && fb.style.display !== 'none' && fb.scrollHeight > fb.clientHeight + 4) { fb.scrollTop += speedY; return; }
                        }
                        try { window.scrollBy({ top: speedY, left: 0, behavior: 'instant' }); } catch(e) { window.scrollBy(0, speedY); }
                    }
                    return;
                }
                if (!hasY) return;
                let speed = speedY;
                if (layer.type === 'quiz') {
                    let qScreen = document.getElementById('quiz-screen');
                    if (qScreen && qScreen.classList.contains('split-view-active')) {
                        let box = document.getElementById('q_box_' + activeQuizFocusIdx);
                        let grp = box ? box.closest('.quiz-section-group') : null;
                        let target = rsScrollPassage
                            ? (grp ? (Array.from(grp.querySelectorAll('.passage-box-body, .passage-box, .quiz-sec-passage-col')).find(el => el.scrollHeight > el.clientHeight + 4) || null) : null)
                            : (grp ? grp.querySelector('.quiz-sec-questions-col') : null);
                        if (target && target.scrollHeight > target.clientHeight + 4) { target.scrollTop += speed; return; }
                    }
                } else if (layer.type === 'flashcard') {
                    let card = document.getElementById('fc-card');
                    let face = card && card.classList.contains('flipped') ? document.getElementById('fc-back-content') : document.getElementById('fc-front-title');
                    let sc = face ? (face.querySelector('div[style*="overflow-y"]') || face) : null;
                    if (sc && sc.scrollHeight > sc.clientHeight + 4) { sc.scrollTop += speed; return; }
                } else if (layer.type === 'modal' || layer.type === 'passage-sheet') {
                    let sc = layer.root.querySelector('.lb-list-container, #mobile-passage-sheet-body, .mixed-modal-box') || layer.root;
                    if (sc && sc.scrollHeight > sc.clientHeight + 4) { sc.scrollTop += speed; return; }
                }
                try { window.scrollBy({ top: speed, left: 0, behavior: 'instant' }); } catch(e) { window.scrollBy(0, speed); }
            }

            function tickOnce(now) {
                let ts = typeof now === 'number' ? now : performance.now();
                let dt = lastTs ? Math.max(1, ts - lastTs) : 16.67;
                lastTs = ts;
                let pad = getActivePad();
                if (!pad) {
                    if (connected) onDisconnected();
                    return;
                }
                let btns = pad.buttons || [];
                let axes = pad.axes || [];
                let isDown = i => !!(btns[i] && (btns[i].pressed || btns[i].value > 0.5));
                let ltVal = btns[6] ? (btns[6].value || (btns[6].pressed ? 1 : 0)) : 0;
                let rtVal = btns[7] ? (btns[7].value || (btns[7].pressed ? 1 : 0)) : 0;
                let ltOn = ltVal >= 0.55, rtOn = rtVal >= 0.55;
                // Hold LT + RT together (>= 350ms) toggles Virtual Mouse with 1000ms cooldown; zero A/B/section conflict
                if (ltOn && rtOn) {
                    trigState.lt = true;
                    trigState.rt = true;
                    trigState.ltComboUsed = true;
                    trigState.rtComboUsed = true;
                    if (!ltRtDownAt) { ltRtDownAt = ts; ltRtFired = false; }
                    else if (!ltRtFired && ts - ltRtDownAt >= 350 && ts >= mouseToggleCooldownUntil) {
                        ltRtFired = true;
                        mouseToggleCooldownUntil = ts + 1000;
                        activateNavMode();
                        setMouseMode(!mouseMode, false);
                    }
                    for (let i = 0; i < 17; i++) prevBtns[i] = isDown(i);
                    updateAnalogTester(pad, btns);
                    return;
                } else {
                    ltRtDownAt = 0;
                    ltRtFired = false;
                }

                if (mouseMode) {
                    if (ltVal < 0.35) { trigState.lt = false; trigState.ltComboUsed = false; }
                    if (rtVal < 0.35) { trigState.rt = false; trigState.rtComboUsed = false; }
                    let dz = Math.max(0.15, Math.min(0.45, Number(prefs.deadzone) || 0.32));
                    let mx = 0, my = 0;
                    let ax0 = axes[0] || 0, ax1 = axes[1] || 0;
                    let mag = Math.hypot(ax0, ax1);
                    if (mag >= dz) {
                        let norm = (mag - dz) / (1 - dz);
                        let curved = Math.pow(Math.min(1, norm), 1.7);
                        mx = (ax0 / mag) * curved;
                        my = (ax1 / mag) * curved;
                    }
                    if (isDown(14)) mx = -0.75; else if (isDown(15)) mx = 0.75;
                    if (isDown(12)) my = -0.75; else if (isDown(13)) my = 0.75;

                    let isPrec = ltOn && !rtOn;
                    let mult = isPrec ? 0.4 : (rtOn && !ltOn ? 1.8 : 1.0);
                    let curEl = document.getElementById('gp-virtual-cursor');
                    if (curEl) curEl.classList.toggle('is-precision', isPrec);

                    if (mx !== 0 || my !== 0) {
                        activateNavMode();
                        let baseSpd = 12 * (Number(prefs.cursorSpeed) || 1.0) * mult * (Math.min(dt, 50) / 16.67);
                        cursorX = Math.max(4, Math.min(window.innerWidth - 4, cursorX + mx * baseSpd));
                        cursorY = Math.max(4, Math.min(window.innerHeight - 4, cursorY + my * baseSpd));
                        renderVirtualCursor();
                        let hEl = document.elementFromPoint(cursorX, cursorY);
                        if (hEl && hEl !== lastHoverEl) {
                            lastHoverEl = hEl;
                            try { hEl.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: cursorX, clientY: cursorY })); } catch(e) {}
                        }
                    }

                    if (isDown(0) && !prevBtns[0]) dispatchVirtualClick();
                    if (isDown(1) && !prevBtns[1]) handlePressB();
                    if (isDown(9) && !prevBtns[9]) handleMenuPress();
                    if (axes.length >= 4) scrollUnderVirtualCursor(axes[3] || 0, dt);

                    for (let i = 0; i < 17; i++) prevBtns[i] = isDown(i);
                    updateAnalogTester(pad, btns);
                    updateContextBar();
                    return;
                }

                let anyInput = false;
                for (let i = 0; i < Math.min(btns.length, 17); i++) {
                    if (btns[i] && (btns[i].pressed || btns[i].value > 0.5)) { anyInput = true; break; }
                }
                if (!anyInput && axes.length >= 2 && Math.hypot(axes[0] || 0, axes[1] || 0) >= prefs.deadzone) anyInput = true;
                if (!anyInput && axes.length >= 4 && (Math.abs(axes[3] || 0) >= 0.22 || Math.abs(axes[2] || 0) >= 0.25)) anyInput = true;
                if (anyInput) {
                    activateNavMode();
                    if (isFormulaScreenVisible() && !document.body.classList.contains('gp-fm-10ft') && isXboxGamepad(pad) && prefs.formulaXboxAutoMode && !prefs.formulaForceStandardUI) {
                        syncFormula10ftMode({ silent: true });
                    }
                    let nudge = document.getElementById('gp-fm-mouse-nudge');
                    if (nudge) nudge.classList.remove('is-show');
                    if (savedQuizPos && quizActive && getActiveLayer().type === 'quiz') {
                        let sp = savedQuizPos; savedQuizPos = null;
                        focusAndScrollQuizQuestion(sp.qIdx);
                        if (sp.subRow >= 0) {
                            let rRow = document.getElementById(`tf_row_${sp.qIdx}_${sp.subRow}`);
                            if (rRow) setFocus(rRow);
                            else focusQuizQuestionFirst(sp.qIdx);
                        } else focusQuizQuestionFirst(sp.qIdx);
                    }
                }

                let dzEngage = Math.max(0.15, Math.min(0.45, Number(prefs.deadzone) || 0.32));
                let dzRelease = Math.max(0.08, dzEngage - 0.10);
                let ax0 = axes[0] || 0, ax1 = axes[1] || 0;
                let mag = Math.hypot(ax0, ax1);
                if (mag < dzRelease) stickDir = null;
                else if (mag >= dzEngage) {
                    if (Math.abs(ax0) > Math.abs(ax1) * 1.25) stickDir = ax0 > 0 ? 'right' : 'left';
                    else if (Math.abs(ax1) > Math.abs(ax0) * 1.25) stickDir = ax1 > 0 ? 'down' : 'up';
                }

                let curDirs = {
                    up: !!(btns[12] && btns[12].pressed) || stickDir === 'up',
                    down: !!(btns[13] && btns[13].pressed) || stickDir === 'down',
                    left: !!(btns[14] && btns[14].pressed) || stickDir === 'left',
                    right: !!(btns[15] && btns[15].pressed) || stickDir === 'right'
                };
                ['up', 'down', 'left', 'right'].forEach(d => {
                    let st = dirState[d];
                    if (curDirs[d]) {
                        if (!st.active) {
                            st.active = true; st.count = 0; st.nextAt = ts + 300;
                            handleDirection(d);
                        } else if (ts >= st.nextAt) {
                            st.count++;
                            st.nextAt = ts + (st.count >= 8 ? 75 : 110);
                            handleDirection(d);
                        }
                    } else {
                        st.active = false; st.count = 0;
                    }
                });

                if (!trigState.lt && ltVal >= 0.55) { trigState.lt = true; trigState.ltDownAt = ts; trigState.ltComboUsed = rtOn; }
                else if (trigState.lt && ltVal < 0.35) {
                    if (!trigState.ltComboUsed && ts - trigState.ltDownAt < 450) handleTrigger(-1);
                    trigState.lt = false; trigState.ltComboUsed = false;
                }
                if (!trigState.rt && rtVal >= 0.55) { trigState.rt = true; trigState.rtDownAt = ts; trigState.rtComboUsed = ltOn; }
                else if (trigState.rt && rtVal < 0.35) {
                    if (!trigState.rtComboUsed && ts - trigState.rtDownAt < 450) handleTrigger(1);
                    trigState.rt = false; trigState.rtComboUsed = false;
                }

                let abxyNow = isAbxyQuizContext();
                let fmAbxyNow = !abxyNow && isFormulaAbxyContext();
                let tfNow = !abxyNow && !fmAbxyNow && isTfQuizContext();
                if (!isDown(1)) {
                    if (prevBtns[1] && !bLongFired) {
                        if (abxyNow && bPressContext === 'abxy') selectAbxyOption(1);
                        else if (fmAbxyNow && bPressContext === 'fmabxy') selectFormulaAbxyOption(1);
                        else if (tfNow && bPressContext === 'tf') selectTfAnswer(false);
                    }
                    bPressContext = '';
                    bLongFired = false;
                }
                if (abxyNow) {
                    if (isDown(0) && !prevBtns[0]) selectAbxyOption(0);
                    if (isDown(2) && !prevBtns[2]) selectAbxyOption(2);
                    if (isDown(3) && !prevBtns[3]) selectAbxyOption(3);
                    if (isDown(1)) {
                        if (!prevBtns[1]) { bPressContext = 'abxy'; bDownAt = ts; bLongFired = false; }
                        else if (bPressContext === 'abxy' && !bLongFired && ts - bDownAt >= 600) { bLongFired = true; if (typeof exitQuiz === 'function') exitQuiz(); }
                    }
                } else if (fmAbxyNow) {
                    if (isDown(0) && !prevBtns[0]) selectFormulaAbxyOption(0);
                    if (isDown(1)) {
                        if (!prevBtns[1]) { bPressContext = 'fmabxy'; bDownAt = ts; bLongFired = false; }
                        else if (bPressContext === 'fmabxy' && !bLongFired && ts - bDownAt >= 600) { bLongFired = true; handlePressB(); }
                    }
                    if (isDown(2) && !prevBtns[2]) selectFormulaAbxyOption(2);
                    if (isDown(3) && !prevBtns[3]) selectFormulaAbxyOption(3);
                } else if (tfNow) {
                    if (isDown(0) && !prevBtns[0]) selectTfAnswer(true);
                    if (isDown(1)) {
                        if (!prevBtns[1]) { bPressContext = 'tf'; bDownAt = ts; bLongFired = false; }
                        else if (bPressContext === 'tf' && !bLongFired && ts - bDownAt >= 600) { bLongFired = true; handlePressB(); }
                    }
                    if (isDown(2) && !prevBtns[2]) handlePressX();
                    if (isDown(3) && !prevBtns[3]) handlePressY();
                } else {
                    if (isDown(0) && !prevBtns[0]) handlePressA();
                    if (isDown(1) && !prevBtns[1]) { bPressContext = 'other'; bDownAt = ts; bLongFired = false; handlePressB(); }
                    if (isDown(2) && !prevBtns[2]) handlePressX();
                    if (isDown(3) && !prevBtns[3]) handlePressY();
                }

                // LB (4) / RB (5): short tap ±1, hold (>= 320ms) fast-skip ±5 every 180ms in quiz
                [['lb', 4, -1], ['rb', 5, 1]].forEach(([k, bi, delta]) => {
                    let st = bumperHold[k];
                    if (isDown(bi)) {
                        if (!st.down) {
                            st.down = true; st.fast = false; st.nextAt = ts + 320;
                            handleBumper(delta, 1);
                        } else if (getActiveLayer().type === 'quiz' && ts >= st.nextAt) {
                            st.fast = true; st.nextAt = ts + 180;
                            handleBumper(delta, 5);
                        }
                    } else {
                        st.down = false; st.fast = false;
                    }
                });

                if (isDown(9) && !prevBtns[9]) handleMenuPress();

                // L3 (10): short press -> One-Question mode; hold (>= 400ms) -> 2D Nav-Grid mode
                if (isDown(10)) {
                    if (!prevBtns[10]) { l3DownAt = ts; l3LongFired = false; }
                    else if (!l3LongFired && ts - l3DownAt >= 400 && getActiveLayer().type === 'quiz') {
                        l3LongFired = true;
                        enterNavGridMode();
                    }
                } else if (prevBtns[10] && !l3LongFired) {
                    let curL = getActiveLayer();
                    if (curL.type === 'keypad') { if (saLayout === 'abc') setSaShift(!saShift); }
                    else if (navGridMode) exitNavGridMode();
                    else if (curL.type === 'quiz' && typeof toggleFocusOneQuestionMode === 'function') toggleFocusOneQuestionMode();
                    else if (curL.type === 'formula' && typeof fmState !== 'undefined') {
                        if (fmState.tab === 'sheet' && typeof toggleAllFormulaHide === 'function') { toggleAllFormulaHide(); vibrate(18, 0.25, 0.08); }
                        else if (fmState.tab === 'flashcard' && typeof markFormulaMastered === 'function') { markFormulaMastered(false); vibrate(18, 0.25, 0.08); }
                        else if (fmState.tab === 'quiz') { prefs.abxyMode = !prefs.abxyMode; savePrefs(); applyPrefsToDom(); showJumpToast(prefs.abxyMode ? 'Chọn nhanh ABXY: Bật' : 'Chọn nhanh ABXY: Tắt'); vibrate(18, 0.25, 0.08); }
                        else if (fmState.tab === 'builder' && fmState.bldMode === 'type' && typeof toggleFmKbdCollapse === 'function') { toggleFmKbdCollapse('fm-type-inp', 'updateFmTypePreview'); vibrate(15, 0.2, 0.05); }
                    }
                }

                if (isDown(11) && !prevBtns[11]) {
                    let curL11 = getActiveLayer();
                    if (curL11.type === 'result') {
                        let wrongCards = Array.from(document.querySelectorAll('#review-container .review-card[data-status="incorrect"]')).filter(isVisibleEl);
                        if (wrongCards.length) {
                            let ci = wrongCards.indexOf(focusedEl);
                            let ni = (ci + 1) % wrongCards.length;
                            setFocus(wrongCards[ni], true);
                            try { wrongCards[ni].scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch(e) {}
                            showJumpToast(`Câu sai ${ni + 1} / ${wrongCards.length}`);
                            vibrate(18, 0.25, 0.08);
                        } else {
                            showJumpToast('Không có câu sai');
                        }
                    } else if (curL11.type === 'formula' && typeof fmState !== 'undefined') {
                        if (fmState.tab === 'sheet' && typeof toggleFormulaDetails === 'function') { toggleFormulaDetails(); vibrate(15, 0.2, 0.05); }
                        else if (fmState.tab === 'flashcard' && typeof shuffleFormulaFlashcards === 'function') { shuffleFormulaFlashcards(); vibrate(18, 0.25, 0.08); }
                        else if (fmState.tab === 'quiz') {
                            let fb = document.getElementById('fm-quiz-fb');
                            if (fb && fb.style.display !== 'none') {
                                let nb = document.getElementById('fm-quiz-next-btn');
                                if (nb) setFocus(nb);
                            }
                        } else if (fmState.tab === 'builder' && !fmState.bldAnswered && typeof toggleFmCheckAllUnits === 'function') {
                            toggleFmCheckAllUnits(!fmState.checkAllVarUnits);
                            showJumpToast(fmState.checkAllVarUnits ? 'Kiểm tra đơn vị: Bật' : 'Kiểm tra đơn vị: Tắt');
                            vibrate(18, 0.25, 0.08);
                        }
                    } else if (curL11.type === 'quiz') {
                        if (window.innerWidth < 900 && typeof toggleMobilePassageSheet === 'function') toggleMobilePassageSheet();
                        else {
                            let sb = document.getElementById('split-view-toggle-btn');
                            let qs = document.getElementById('quiz-screen');
                            if (qs && qs.classList.contains('split-view-active')) {
                                rsScrollPassage = !rsScrollPassage;
                                showJumpToast(rsScrollPassage ? 'Cần phải: Đoạn văn' : 'Cần phải: Câu hỏi');
                            } else if (sb && isVisibleEl(sb) && typeof toggleQuizSplitView === 'function') {
                                toggleQuizSplitView();
                            }
                        }
                    }
                }
                if (isDown(8)) {
                    if (!prevBtns[8]) { viewDownAt = ts; viewLongFired = false; }
                    else if (!viewLongFired && ts - viewDownAt >= 450) { viewLongFired = true; toggleHelp(); }
                } else if (prevBtns[8] && !viewLongFired) {
                    let curL8 = getActiveLayer();
                    if (curL8.type === 'fm-filter-drawer') closeFormulaFilterDrawer();
                    else if (curL8.type === 'formula') openFormulaFilterDrawer();
                    else if (curL8.type === 'quiz' && typeof toggleFocusMode === 'function') toggleFocusMode();
                    else toggleHelp();
                }

                for (let i = 0; i < 17; i++) prevBtns[i] = isDown(i);

                if (axes.length >= 4) handleRightStickScroll(axes[3] || 0, dt, axes[2] || 0);
                updateAnalogTester(pad, btns);
                updateContextBar();
            }

            function loop(ts) {
                if (!running) return;
                tickOnce(ts);
                if (running) rafId = requestAnimationFrame(loop);
            }

            function startLoop() {
                if (running || document.hidden) return;
                running = true;
                lastTs = 0;
                rafId = requestAnimationFrame(loop);
            }

            function stopLoop() {
                running = false;
                if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
            }

            function onConnected() {
                connected = true;
                document.body.classList.add('gp-connected');
                setCursorHidden(true);
                cursorHideGuardUntil = performance.now() + 400;
                applyPrefsToDom();
                syncFormula10ftMode({ silent: false });
                updateContextBar();
                startLoop();
            }

            function resetTransientInputs() {
                prevBtns.fill(false);
                trigState.lt = false; trigState.rt = false; trigState.ltDownAt = 0; trigState.rtDownAt = 0; trigState.ltComboUsed = false; trigState.rtComboUsed = false;
                ltRtDownAt = 0; ltRtFired = false;
                bumperHold.lb.down = false; bumperHold.lb.fast = false; bumperHold.lb.nextAt = 0;
                bumperHold.rb.down = false; bumperHold.rb.fast = false; bumperHold.rb.nextAt = 0;
                stickDir = null;
                ['up', 'down', 'left', 'right'].forEach(d => { dirState[d].active = false; dirState[d].count = 0; dirState[d].nextAt = 0; });
                viewDownAt = 0; viewLongFired = false;
                l3DownAt = 0; l3LongFired = false;
                bDownAt = 0; bLongFired = false; bPressContext = '';
            }

            function onDisconnected() {
                if (getActivePad()) return;
                if (quizActive) {
                    let subRow = -1;
                    let rEl = focusedEl && focusedEl.closest ? focusedEl.closest('.tf-item-row') : null;
                    if (rEl && rEl.id) {
                        let m = rEl.id.match(/^tf_row_\d+_(\d+)$/);
                        if (m) subRow = parseInt(m[1], 10);
                    }
                    savedQuizPos = { qIdx: typeof activeQuizFocusIdx === 'number' ? activeQuizFocusIdx : 0, subRow };
                    if (typeof showToast === 'function') showToast('Tay cầm Xbox đã ngắt kết nối — Bài làm vẫn được giữ nguyên.');
                }
                preferredPadIndex = -1;
                navGridMode = false;
                if (mouseMode) setMouseMode(false, true);
                connected = false;
                resetTransientInputs();
                cleanupFormula10ft();
                document.body.classList.remove('gp-connected');
                deactivateNavMode();
                stopLoop();
            }

            window.addEventListener('gamepadconnected', () => {
                onConnected();
                if (typeof showToast === 'function') showToast(`Đã kết nối tay cầm ${g().label}! Bấm giữ nút ${g().view} để xem sơ đồ nút.`);
            });
            window.addEventListener('gamepaddisconnected', onDisconnected);
            window.addEventListener('blur', resetTransientInputs);
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) { resetTransientInputs(); stopLoop(); }
                else if (connected && getActivePad()) startLoop();
            });
            document.addEventListener('mousemove', e => {
                if (lastMouseX === null || lastMouseY === null) {
                    lastMouseX = e.clientX; lastMouseY = e.clientY;
                    return;
                }
                if (performance.now() < cursorHideGuardUntil) {
                    lastMouseX = e.clientX; lastMouseY = e.clientY;
                    return;
                }
                if (Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY) > 6) {
                    lastMouseX = e.clientX; lastMouseY = e.clientY;
                    deactivateNavMode();
                    if (document.body.classList.contains('gp-fm-10ft')) {
                        let nudge = document.getElementById('gp-fm-mouse-nudge');
                        if (nudge) nudge.classList.add('is-show');
                    }
                }
            }, { passive: true });
            document.addEventListener('mousedown', () => {
                if (!isDispatchingVirtualClick) deactivateNavMode();
            }, { passive: true });
            document.addEventListener('touchstart', deactivateNavMode, { passive: true });

            document.addEventListener('click', e => {
                let kBtn = e.target && e.target.closest ? e.target.closest('#gp-sa-keypad .gp-sa-key[data-gp-key]') : null;
                if (kBtn) applySaKey(kBtn.dataset.gpKey);
            });

            document.addEventListener('keydown', e => {
                if (e.key === 'Escape' && mouseMode) setMouseMode(false, false);
            });

            applyPrefsToDom();
            if (getActivePad()) onConnected();

            window.XboxGamepad = {
                isRunning: () => running,
                isConnected: () => connected,
                isActive: () => connected && navActive,
                isNavGridMode: () => navGridMode,
                isMouseMode: () => mouseMode,
                setMouseMode,
                getCursorPos: () => ({ x: cursorX, y: cursorY }),
                getPreferredPadIndex: () => preferredPadIndex,
                getFocusedEl: () => focusedEl,
                setFocus,
                toggleHelp, closeHelp, openConfirm, closeConfirm, openSaKeypad, closeSaKeypad, setSaLayout, toggleSaVi, focusQuestion: focusQuizQuestionFirst, tickOnce,
                vibrateWarning,
                isXboxGamepad,
                onFormulaScreenOpen: () => syncFormula10ftMode({ silent: true }),
                syncFormula10ftMode,
                syncFormulaHud,
                exitFormula10ftToStandard,
                enterFormula10ftMode,
                cleanupFormula10ft,
                restoreFormulaFocus,
                openFormulaFilterDrawer,
                closeFormulaFilterDrawer,
                renderFormulaFilterDrawer,
                openFormulaUnitPicker,
                closeFormulaUnitPicker,
                setFormulaUnitTab: (t) => { fmUnitTab = t; renderFormulaUnitPicker(); },
                pickFormulaUnit: (u, immediate) => { if (immediate) applyUnitValueAndAdvance(u); else { fmUnitDraft = u; renderFormulaUnitPicker(); } },
                appendFormulaUnitChar: (c) => { fmUnitDraft += c; renderFormulaUnitPicker(); },
                toggleFormulaUnitShift: () => { fmUnitAbcShift = !fmUnitAbcShift; renderFormulaUnitPicker(); },
                bkspFormulaUnit: () => { fmUnitDraft = fmUnitDraft.slice(0, -1); renderFormulaUnitPicker(); },
                clearFormulaUnit: () => { fmUnitDraft = ''; renderFormulaUnitPicker(); },
                commitFormulaUnit: () => applyUnitValueAndAdvance(fmUnitDraft),
                openFormulaQuickMenu,
                closeFormulaQuickMenu,
                shouldAutoOneQ: () => connected && !!prefs.autoOneQ,
                getPrefs: () => Object.assign({}, prefs),
                setPref: (k, v) => {
                    if (!(k in DEFAULT_PREFS)) return;
                    prefs[k] = v;
                    savePrefs();
                    applyPrefsToDom();
                    syncPrefsUI();
                    if (k === 'formulaXboxAutoMode' || k === 'formulaForceStandardUI' || k === 'couchScale') syncFormula10ftMode({ silent: true });
                    updateContextBar();
                },
                resetPrefs: () => {
                    prefs = Object.assign({}, DEFAULT_PREFS);
                    savePrefs();
                    applyPrefsToDom();
                    syncPrefsUI();
                    updateContextBar();
                    if (typeof showToast === 'function') showToast('Đã đặt lại cài đặt tay cầm Xbox về mặc định.');
                },
                getHapticsEnabled: () => (Number(prefs.hapticLevel) || 0) > 0,
                setHapticsEnabled: (v) => {
                    prefs.hapticLevel = v ? 0.75 : 0;
                    savePrefs();
                    syncPrefsUI();
                }
            };
        })();

