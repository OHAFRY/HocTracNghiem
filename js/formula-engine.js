        /* === FORMULA LEARNING ENGINE (== syntax + Chapters + Smart Traps + Builder + Visual Editor) === */
        let fmState = {
            setId: null, items: [], tab: 'sheet',
            chapterFilter: 'all', subchapterFilter: 'all', groupFilter: 'all', onlyWeak: false, onlyNeedReview: false, onlySelected: false, selectedKeys: new Set(), searchQuery: '',
            hideAll: false, hideUnits: false, showDetails: true, hiddenMap: {}, collapsedChaps: {}, collapsedSubchaps: {},
            fcIdx: 0, fcFlipped: false, fcShowHint: false, fcOrder: null, fcDone: false, progress: {},
            quizMode: 'mixed', quizIdx: 0, quizScore: 0, quizList: [], quizWrongIdxs: [], quizAnswered: false, quizFilterSig: '',
            bldMode: 'type', bldIdx: 0, bldScore: 0, bldOrder: [], bldWrongIdxs: [], bldCur: null, bldPicked: [], bldAnswered: false, bldFilterSig: '',
            kbdTab: 'basic', kbdCollapsed: false, hideSystemKbd: (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false),
            lastCursorPos: null, lastFocusedVarIdx: -1, bldShowTip: false,
            sessionLimit: 0, checkAllVarUnits: true, bldShowTable: false,
            editIdx: -1, edActiveInput: null
        };

        function getFmItemKey(it) {
            if(!it) return '';
            return normalizeViText((it.chapter || 'Chung') + '::' + (it.title || ''));
        }
        function getFmProgress(idx) {
            let it = fmState.items[idx];
            if(!it) return undefined;
            let k = getFmItemKey(it);
            return fmState.progress[k] !== undefined ? fmState.progress[k] : fmState.progress[idx];
        }
        function setFmProgress(idx, val) {
            let it = fmState.items[idx];
            if(!it) return;
            let k = getFmItemKey(it);
            delete fmState.progress[idx];
            if(val) fmState.progress[k] = val;
            else delete fmState.progress[k];
        }

        function stripMathDelims(s) {
            return String(s || '').trim().replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim();
        }
        function wrapDisplayMath(s) {
            let t = stripMathDelims(s);
            return t ? ('$$' + t + '$$') : '';
        }
        function splitFormulaPipeList(raw) {
            let s = String(raw || '').trim();
            if(!s) return [];
            if(s.includes('$')) {
                let parts = [], cur = '', braceDepth = 0, i = 0, inDouble = false, inSingle = false;
                while(i < s.length) {
                    if(s[i] === '$' && s[i + 1] === '$' && !inSingle) { inDouble = !inDouble; cur += '$$'; i += 2; continue; }
                    if(s[i] === '$' && !inDouble) { inSingle = !inSingle; cur += '$'; i++; continue; }
                    if(s[i] === '{') braceDepth++;
                    else if(s[i] === '}' && braceDepth > 0) braceDepth--;
                    if(s[i] === '|' && !inDouble && !inSingle && braceDepth === 0) {
                        if(cur.trim()) parts.push(cur.trim());
                        cur = ''; i++; continue;
                    }
                    cur += s[i++];
                }
                if(cur.trim()) parts.push(cur.trim());
                return parts;
            }
            return s.split(/\s+\|\s+/).map(x => x.trim()).filter(Boolean);
        }
        function renderFormulaNoteHtml(gtText) {
            let raw = String(gtText || '').trim();
            if(!raw) return '';
            // Split clauses on ';' outside $...$ math delimiters
            let parts = [], cur = '', inMath = false;
            for(let i = 0; i < raw.length; i++) {
                let ch = raw[i];
                if(ch === '$' && raw[i - 1] !== '\\') {
                    inMath = !inMath;
                    cur += ch;
                } else if(ch === ';' && !inMath) {
                    if(cur.trim()) parts.push(cur.trim());
                    cur = '';
                } else {
                    cur += ch;
                }
            }
            if(cur.trim()) parts.push(cur.trim());
            const capFirst = (s) => s ? (s[0] === '$' ? s : s[0].toUpperCase() + s.slice(1)) : '';
            const renderItem = (clause) => escapeHtml(capFirst(clause));
            if(parts.length <= 1) {
                return `<div class="fm-note-box"><div class="fm-note-title">Lưu ý</div><div>${renderItem(parts[0] || raw)}</div></div>`;
            }
            return `<div class="fm-note-box"><div class="fm-note-title">Lưu ý</div><ul class="fm-note-list">${parts.map(p => `<li>${renderItem(p)}</li>`).join('')}</ul></div>`;
        }
        function parseFormulaSet(rawText) {
            let linesAll = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
            let items = [], curChap = 'Chung', curSub = '', curGroup = '', cur = null;
            function toMath(x) {
                let c = stripMathDelims(x);
                if(!c) return '';
                let converted = (typeof formatNaturalToPreviewTex === 'function') ? formatNaturalToPreviewTex(c) : c;
                return wrapDisplayMath(converted);
            }
            function flushCur() {
                if(cur && cur.title && cur.eq) items.push(cur);
                cur = null;
            }
            for(let i = 0; i < linesAll.length; i++) {
                let l = linesAll[i].trim();
                if(!l) continue;
                let isChapLine = /^\\\s+/.test(l) || (!cur && /^\\/.test(l)) || (/^\\[A-ZÀ-Ỹ]/.test(l) && !/^\\(Delta|Phi|Omega|Sigma)\b/.test(l));
                if(isChapLine) {
                    flushCur();
                    curChap = l.replace(/^\\\s*/, '').trim() || 'Chung';
                    curSub = '';
                    curGroup = '';
                } else if(/^###\s*/.test(l) && l.replace(/^###\s*/, '').trim()) {
                    flushCur();
                    curGroup = l.replace(/^###\s*/, '').trim();
                } else if(/^##\s*/.test(l) && l.replace(/^##\s*/, '').trim()) {
                    flushCur();
                    curSub = l.replace(/^##\s*/, '').trim();
                    curGroup = '';
                } else if(/^==\s*/.test(l) && l.replace(/^==\s*/, '').trim()) {
                    flushCur();
                    cur = { chapter: curChap, subchapter: curSub, group: curGroup, title: l.replace(/^==\s*/, '').trim(), eq: '', dv: '', unit: '', sr: [], traps: [], gt: '' };
                } else if(cur) {
                    if(/^ĐV:/i.test(l)) cur.dv = l.replace(/^ĐV:\s*/i, '');
                    else if(/^UNIT:/i.test(l)) cur.unit = l.replace(/^UNIT:\s*/i, '').trim();
                    else if(/^GT:/i.test(l)) cur.gt = l.replace(/^GT:\s*/i, '');
                    else if(/^SR:/i.test(l)) cur.sr = splitFormulaPipeList(l.replace(/^SR:\s*/i, '')).map(toMath).filter(Boolean);
                    else if(/^(BẪY|NHIỄU):/i.test(l)) cur.traps = splitFormulaPipeList(l.replace(/^(BẪY|NHIỄU):\s*/i, '')).map(toMath).filter(Boolean);
                    else if(!cur.eq) cur.eq = toMath(l);
                }
            }
            flushCur();
            return items;
        }
        function serializeFormulaItems(items) {
            let out = [], lastChap = null, lastSub = null, lastGroup = null;
            items.forEach(it => {
                let ch = (it.chapter || 'Chung').trim();
                let sub = (it.subchapter || '').trim();
                let grp = (it.group || '').trim();
                if(ch !== lastChap) {
                    if(out.length) out.push('');
                    out.push('\\ ' + ch);
                    lastChap = ch;
                    lastSub = '';
                    lastGroup = '';
                }
                if(sub && sub !== lastSub) {
                    out.push('## ' + sub);
                    lastSub = sub;
                    lastGroup = '';
                } else if(!sub && lastSub) {
                    lastSub = '';
                    lastGroup = '';
                }
                if(grp && grp !== lastGroup) {
                    out.push('### ' + grp);
                    lastGroup = grp;
                } else if(!grp && lastGroup) {
                    lastGroup = '';
                }
                out.push('== ' + it.title);
                out.push(wrapDisplayMath(it.eq));
                if(it.dv) out.push('ĐV: ' + it.dv);
                if(it.unit) out.push('UNIT: ' + it.unit);
                if(it.sr && it.sr.length) out.push('SR: ' + it.sr.map(wrapDisplayMath).join(' | '));
                if(it.traps && it.traps.length) out.push('BẪY: ' + it.traps.map(wrapDisplayMath).join(' | '));
                if(it.gt) out.push('GT: ' + it.gt);
                out.push('');
            });
            return out.join('\n').trim();
        }
        function saveFormulaSetChanges() {
            if(!fmState.setId || !appData.sets[fmState.setId]) return;
            appData.sets[fmState.setId].rawText = serializeFormulaItems(fmState.items);
            try {
                let edited = JSON.parse(localStorage.getItem('azota_edited_base_sets') || '[]');
                if(Array.isArray(edited) && !edited.includes(fmState.setId)) {
                    edited.push(fmState.setId);
                    localStorage.setItem('azota_edited_base_sets', JSON.stringify(edited));
                }
            } catch(e) {}
            fmState.quizFilterSig = '';
            fmState.bldFilterSig = '';
            saveAppData();
            renderFormulaChapterBar();
            if(fmState.tab === 'sheet') renderFormulaSheet();
            else if(fmState.tab === 'flashcard') renderFormulaFlashcard();
            else if(fmState.tab === 'quiz') startFormulaQuiz();
            else startFormulaBuilder();
        }
        function saveFmProgress() {
            try { localStorage.setItem(getScopedStorageKey('azota_fm_progress_' + fmState.setId), JSON.stringify(fmState.progress)); } catch(e) {}
        }
        function saveFmSelected() {
            try { localStorage.setItem(getScopedStorageKey('azota_fm_selected_' + fmState.setId), JSON.stringify(Array.from(fmState.selectedKeys || []))); } catch(e) {}
        }
        function isFmItemSelected(idx) {
            let it = fmState.items[idx];
            return !!(it && fmState.selectedKeys && fmState.selectedKeys.has(getFmItemKey(it)));
        }
        function getFmSelectedCount() {
            let cnt = 0;
            for(let i = 0; i < fmState.items.length; i++) if(isFmItemSelected(i)) cnt++;
            return cnt;
        }
        function getFmSelectedSig() {
            if(!fmState.onlySelected) return '0';
            let keys = [];
            for(let i = 0; i < fmState.items.length; i++) if(isFmItemSelected(i)) keys.push(i);
            return '1:' + keys.join(',');
        }
        function isFmWeak(idx) {
            return getFmProgress(idx) !== 'mastered';
        }
        function getFilteredFormulaIndices() {
            let res = [];
            for(let i = 0; i < fmState.items.length; i++) {
                let it = fmState.items[i];
                if(fmState.onlySelected) {
                    if(!isFmItemSelected(i)) continue;
                } else {
                    if(fmState.chapterFilter !== 'all' && it.chapter !== fmState.chapterFilter) continue;
                    if(fmState.subchapterFilter !== 'all' && (it.subchapter || '') !== fmState.subchapterFilter) continue;
                    if(fmState.groupFilter !== 'all' && (it.group || '') !== fmState.groupFilter) continue;
                    if(fmState.onlyNeedReview && getFmProgress(i) !== 'weak') continue;
                    else if(fmState.onlyWeak && getFmProgress(i) === 'mastered') continue;
                }
                res.push(i);
            }
            return res;
        }

        // Balanced-brace helper to swap \frac{A}{B} -> \frac{B}{A} (skips constant fractions like 1/2 or 1/(2\pi))
        function readBraceGroup(str, startIdx) {
            if(str[startIdx] !== '{') return null;
            let depth = 0;
            for(let i = startIdx; i < str.length; i++) {
                if(str[i] === '{') depth++;
                else if(str[i] === '}') {
                    depth--;
                    if(depth === 0) return { content: str.slice(startIdx + 1, i), end: i + 1 };
                }
            }
            return null;
        }
        function swapFirstFrac(tex) {
            let searchFrom = 0;
            while(searchFrom < tex.length) {
                let idx = tex.indexOf('\\frac{', searchFrom);
                if(idx < 0) return null;
                let g1 = readBraceGroup(tex, idx + 5);
                if(!g1) return null;
                let g2 = readBraceGroup(tex, g1.end);
                if(!g2) return null;
                let n = g1.content.trim(), d = g2.content.trim();
                let isConstFrac = (/^1$/.test(n) && /^(2|2\\pi|2\s*\\pi)$/.test(d)) || (/^(2|2\\pi)$/.test(n) && /^1$/.test(d));
                if(!isConstFrac && n !== d) {
                    return tex.slice(0, idx) + '\\frac{' + d + '}{' + n + '}' + tex.slice(g2.end);
                }
                searchFrom = g2.end;
            }
            return null;
        }
        function unwrapFirstSqrt(tex) {
            let idx = tex.indexOf('\\sqrt{');
            if(idx < 0) return null;
            let g1 = readBraceGroup(tex, idx + 5);
            if(!g1) return null;
            return tex.slice(0, idx) + g1.content + tex.slice(g1.end);
        }
        function hasBalancedBraces(str) {
            let depth = 0;
            for(let i = 0; i < str.length; i++) {
                if(str[i] === '{') depth++;
                else if(str[i] === '}') { depth--; if(depth < 0) return false; }
            }
            return depth === 0;
        }
        function generateFormulaDistractors(eq, customTraps, fallbackEqs) {
            let core = stripMathDelims(eq);
            let norm = s => stripMathDelims(s).replace(/\s+/g, '');
            let eqPos = core.indexOf('=');
            let lhs = eqPos >= 0 ? core.slice(0, eqPos + 1).trim() : '';
            let rhs = eqPos >= 0 ? core.slice(eqPos + 1).trim() : core;
            let seen = new Set([norm(core)]);
            let out = [];
            function isValidCand(c) {
                if(!c || !hasBalancedBraces(c)) return false;
                if(/\\frac\{\\frac\{/.test(c) || /\\frac\{2\\pi\}\{1\}/.test(c) || /\\frac\{2\}\{1\}/.test(c)) return false;
                if(/\\frac\{[^{}]+\}\{[^{}]+\}\^2|\\sqrt\{[^{}]+\}\^2/.test(c)) return false;
                return true;
            }
            function addCand(tex) {
                let c = stripMathDelims(tex);
                if(!isValidCand(c)) return;
                let k = norm(c);
                if(seen.has(k)) return;
                seen.add(k);
                out.push('$$' + c + '$$');
            }
            (customTraps || []).forEach(addCand);
            if(out.length < 3) {
                let swapped = swapFirstFrac(core);
                if(swapped) addCand(swapped);
            }
            if(out.length < 3) {
                if(/\+/.test(rhs)) addCand(lhs + ' ' + rhs.replace(/\+/, '-'));
                else if(/-/.test(rhs)) addCand(lhs + ' ' + rhs.replace(/-/, '+'));
            }
            if(out.length < 3) {
                if(/\\frac\{1\}\{2\}/.test(rhs)) addCand(lhs + ' ' + rhs.replace(/\\frac\{1\}\{2\}/, ''));
                else if(/\\frac\{1\}\{2\\pi\}/.test(rhs)) addCand(lhs + ' ' + rhs.replace(/\\frac\{1\}\{2\\pi\}/, '2\\pi'));
                else if(/2\\pi/.test(rhs) && !/\\frac\{[^}]*2\\pi/.test(rhs) && !/\{2\\pi\}/.test(rhs)) addCand(lhs + ' ' + rhs.replace(/2\\pi/, '\\frac{1}{2\\pi}'));
                else if(/\^2/.test(rhs)) addCand(lhs + ' ' + rhs.replace(/\^2/, ''));
                else if(/\\cos/.test(rhs)) addCand(lhs + ' ' + rhs.replace(/\\cos/, '\\sin'));
                else if(/\\sin/.test(rhs)) addCand(lhs + ' ' + rhs.replace(/\\sin/, '\\cos'));
            }
            if(out.length < 3 && rhs && !/\^2/.test(rhs)) {
                let unwrapped = unwrapFirstSqrt(rhs);
                if(unwrapped) addCand(lhs + ' ' + unwrapped);
                else if(/\\frac\{/.test(rhs)) addCand(lhs + ' 2' + rhs);
                else addCand(lhs + ' ' + rhs + '^2');
            }
            if(out.length < 3 && rhs && !/\\frac\{1\}\{2\}/.test(rhs)) {
                if(rhs.startsWith('\\frac{')) {
                    let g1 = readBraceGroup(rhs, 5);
                    let g2 = g1 ? readBraceGroup(rhs, g1.end) : null;
                    if(g1 && g2 && g2.end === rhs.length) {
                        let dInner = /[+\-]/.test(g2.content) ? `2(${g2.content})` : `2${g2.content}`;
                        addCand(lhs + ' \\frac{' + g1.content + '}{' + dInner + '}');
                    } else {
                        addCand(lhs + ' \\frac{1}{2}' + rhs);
                    }
                } else {
                    addCand(lhs + ' \\frac{1}{2}' + rhs);
                }
            }
            if(out.length < 3 && rhs && !/^2/.test(rhs)) addCand(lhs + ' 2' + rhs);
            let fb = (fallbackEqs || []).slice();
            for(let i = fb.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [fb[i], fb[j]] = [fb[j], fb[i]]; }
            for(let i = 0; i < fb.length && out.length < 3; i++) {
                let fc = stripMathDelims(fb[i]);
                let fPos = fc.indexOf('=');
                let fRhs = fPos >= 0 ? fc.slice(fPos + 1).trim() : fc;
                addCand(lhs ? (lhs + ' ' + fRhs) : fRhs);
            }
            return out.slice(0, 3);
        }

        function splitRhsTokens(rhs) {
            let s = rhs.trim().replace(/\\left|\\right/g, '');
            if(s.startsWith('\\frac{')) {
                let g1 = readBraceGroup(s, 5);
                let g2 = g1 ? readBraceGroup(s, g1.end) : null;
                if(g1 && g2 && g2.end === s.length) {
                    let n = g1.content.trim(), d = g2.content.trim();
                    let nComplex = /[+\-]|\\pm|\\sqrt|\\cdot|\\times/.test(n);
                    let dComplex = /[+\-]|\\pm|\\sqrt|\\cdot|\\times/.test(d);
                    if(!nComplex && !dComplex) return [n, '\\div', d];
                    let nToks = nComplex ? ['(', ...splitRhsTokens(n), ')'] : [n];
                    let dToks = dComplex ? ['(', ...splitRhsTokens(d), ')'] : [d];
                    return [...nToks, '\\div', ...dToks];
                }
            }
            let tokens = [], i = 0;
            while(i < s.length) {
                if(/\s/.test(s[i])) { i++; continue; }
                if(s[i] === '(') {
                    let depth = 0, j = i;
                    while(j < s.length) {
                        if(s[j] === '(') depth++;
                        else if(s[j] === ')') { depth--; if(depth === 0) { j++; break; } }
                        j++;
                    }
                    tokens.push(s.slice(i, j)); i = j; continue;
                }
                if(s[i] === '\\') {
                    let m = s.slice(i).match(/^\\[a-zA-Z]+/);
                    let cmd = m ? m[0] : s[i];
                    let j = i + cmd.length;
                    if(cmd === '\\frac') {
                        let g1 = readBraceGroup(s, j);
                        let g2 = g1 ? readBraceGroup(s, g1.end) : null;
                        if(g2) j = g2.end;
                    } else if(cmd === '\\sqrt') {
                        if(s[j] === '[') {
                            let endBr = s.indexOf(']', j);
                            if(endBr > j) j = endBr + 1;
                        }
                        let g1 = readBraceGroup(s, j);
                        if(g1) j = g1.end;
                    } else if(cmd === '\\vec') {
                        let g1 = readBraceGroup(s, j);
                        if(g1) j = g1.end;
                    } else if(['\\cos', '\\sin', '\\tan', '\\cot', '\\log', '\\ln'].includes(cmd)) {
                        let rest = s.slice(j);
                        let ws = rest.match(/^\s*/)[0].length;
                        if(rest.slice(ws).startsWith('\\frac{')) {
                            let g1 = readBraceGroup(s, j + ws + 5);
                            let g2 = g1 ? readBraceGroup(s, g1.end) : null;
                            if(g2) j = g2.end;
                        } else {
                            let mArg = rest.match(/^\s*(\([^)]+\)|\\[a-zA-Z]+|[a-zA-Z])/);
                            if(mArg) j += mArg[0].length;
                        }
                    } else if(cmd === '\\lfloor' || cmd === '\\lceil') {
                        let closeCmd = cmd === '\\lfloor' ? '\\rfloor' : '\\rceil';
                        let eIdx = s.indexOf(closeCmd, j);
                        if(eIdx > j) j = eIdx + closeCmd.length;
                    }
                    while(j < s.length && (s[j] === '^' || s[j] === '_')) {
                        j++;
                        if(s[j] === '{') { let g = readBraceGroup(s, j); j = g ? g.end : j + 1; }
                        else j++;
                    }
                    tokens.push(s.slice(i, j)); i = j; continue;
                }
                if(/[+-]/.test(s[i])) { tokens.push(s[i]); i++; continue; }
                let j = i + 1;
                if(/[0-9]/.test(s[i])) {
                    while(j < s.length && /[0-9.,]/.test(s[j])) j++;
                    if(s.slice(j, j + 3) === '\\pi') j += 3;
                }
                while(j < s.length && (s[j] === '^' || s[j] === '_')) {
                    j++;
                    if(s[j] === '{') { let g = readBraceGroup(s, j); j = g ? g.end : j + 1; }
                    else j++;
                }
                tokens.push(s.slice(i, j)); i = j;
            }
            return tokens.filter(t => t && t !== '\\cdot');
        }
        function makeTokenDistractors(tokens) {
            let seen = new Set(tokens.map(t => t.replace(/\s+/g, '')));
            let extras = [];
            function addE(t) {
                let k = t.replace(/\s+/g, '');
                if(t && !seen.has(k)) { seen.add(k); extras.push(t); }
            }
            tokens.forEach(t => {
                if(t.includes('\\frac{')) { let sw = swapFirstFrac(t); if(sw) addE(sw); }
                if(t === '+') addE('-');
                else if(t === '-') addE('+');
                else if(t === '\\pm') addE('+');
                else if(t === '2\\pi') addE('\\frac{1}{2\\pi}');
                else if(t === '\\frac{1}{2}') addE('2');
                else if(t.includes('\\cos')) addE(t.replace('\\cos', '\\sin'));
                else if(t.includes('^2')) addE(t.replace('^2', ''));
                else if(t === '(n-1)') addE('n');
                else if(t.includes('^{n-1}')) addE(t.replace('^{n-1}', '^n'));
            });
            const OP_CMDS = new Set(['\\div', '\\pm', '\\cdot', '\\times', '\\le', '\\ge', '\\ne']);
            let firstVar = tokens.find(t => !OP_CMDS.has(t) && /^[a-zA-Z\\][a-zA-Z0-9_]*$/.test(t) && !t.includes('^'));
            let fallbacks = [firstVar ? (firstVar + '^2') : '2', '\\frac{1}{2}', '2', '-', '+'];
            fallbacks.forEach(fb => { if(extras.length < 2) addE(fb); });
            return extras.slice(0, 3);
        }

        function getLocalFormulaVisits() {
            try { return JSON.parse(localStorage.getItem('azota_fm_visits') || '{}') || {}; } catch(e) { return {}; }
        }
        function recordFormulaClick(setId, setName, tab) {
            let user = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
            let uName = (user && user.username) ? String(user.username).trim() : '';
            if(!uName) return;
            let visits = getLocalFormulaVisits();
            let entry = visits[uName] || { total: 0, bySet: {}, lastAt: '' };
            entry.total = (parseInt(entry.total, 10) || 0) + 1;
            if(setId) {
                entry.bySet = entry.bySet || {};
                entry.bySet[setId] = (parseInt(entry.bySet[setId], 10) || 0) + 1;
            }
            entry.lastAt = new Date().toISOString();
            visits[uName] = entry;
            try { localStorage.setItem('azota_fm_visits', JSON.stringify(visits)); } catch(e) {}
            if(typeof APPS_SCRIPT_URL === 'string' && APPS_SCRIPT_URL) {
                fetch(APPS_SCRIPT_URL, {
                    method: 'POST',
                    mode: 'no-cors',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({
                        action: 'trackFormulaClick',
                        username: uName,
                        setId: setId || '',
                        setName: setName || '',
                        tab: tab || 'sheet',
                        localTotal: entry.total,
                        ip: (typeof clientIpCache === 'string' && clientIpCache) ? clientIpCache : 'Unknown'
                    })
                }).catch(() => {});
            }
        }
        function getFormulaClickCountForUser(u) {
            if(u && u.formulaClicks !== undefined && u.formulaClicks !== null && u.formulaClicks !== '') {
                return { count: parseInt(u.formulaClicks, 10) || 0, source: 'server' };
            }
            let visits = getLocalFormulaVisits();
            let uName = (u && u.username) ? String(u.username).trim() : '';
            let localTotal = (uName && visits[uName]) ? (parseInt(visits[uName].total, 10) || 0) : 0;
            return { count: localTotal, source: 'local' };
        }

        function openFormulaDemo(id, tab) {
            if(!requireAuth()) return;
            let s = appData.sets[id];
            if(!s || !canCurrentUserViewSet(s)) {
                if(typeof showToast === 'function') showToast('Bạn không có quyền truy cập bộ đề này.');
                return;
            }
            recordFormulaClick(id, s.name || '', tab || 'sheet');
            fmState.setId = id;
            fmState.items = parseFormulaSet(s.rawText || '');
            fmState.chapterFilter = 'all';
            fmState.subchapterFilter = 'all';
            fmState.groupFilter = 'all';
            fmState.onlyWeak = false;
            fmState.onlyNeedReview = false;
            fmState.onlySelected = false;
            fmState.selectedKeys = new Set();
            try {
                let savedSel = JSON.parse(readScopedStorage('azota_fm_selected_' + id) || '[]');
                if(Array.isArray(savedSel)) savedSel.forEach(k => fmState.selectedKeys.add(k));
            } catch(e) {}
            fmState.searchQuery = '';
            fmState.hideAll = false;
            fmState.hideUnits = false;
            fmState.showDetails = true;
            fmState.hiddenMap = {};
            fmState.collapsedSubchaps = {};
            fmState.fcIdx = 0;
            fmState.fcFlipped = false;
            fmState.fcShowHint = false;
            fmState.fcOrder = null;
            fmState.fcDone = false;
            fmState.quizList = [];
            fmState.quizWrongIdxs = [];
            fmState.quizFilterSig = '';
            fmState.bldOrder = [];
            fmState.bldWrongIdxs = [];
            fmState.bldFilterSig = '';
            let sInp = document.getElementById('fm-search-inp');
            if(sInp) sInp.value = '';
            let sClr = document.getElementById('fm-search-clear-btn');
            if(sClr) sClr.style.display = 'none';
            let ql = document.getElementById('fm-quiz-limit');
            if(ql) ql.value = String(fmState.sessionLimit || 0);
            let bl = document.getElementById('fm-bld-limit');
            if(bl) bl.value = String(fmState.sessionLimit || 0);
            fmState.progress = {};
            try {
                let saved = readScopedStorage('azota_fm_progress_' + id);
                let rawProg = saved ? (JSON.parse(saved) || {}) : {};
                if(!saved) {
                    let oldM = JSON.parse(localStorage.getItem('azota_fm_mastered_' + id) || '{}');
                    Object.keys(oldM).forEach(k => { if(oldM[k]) rawProg[k] = 'mastered'; });
                }
                let migrated = false;
                Object.keys(rawProg).forEach(k => {
                    if(/^\d+$/.test(k)) {
                        let idx = parseInt(k, 10);
                        if(fmState.items[idx]) {
                            fmState.progress[getFmItemKey(fmState.items[idx])] = rawProg[k];
                            migrated = true;
                        }
                    } else {
                        fmState.progress[k] = rawProg[k];
                    }
                });
                if(migrated) saveFmProgress();
            } catch(e) { fmState.progress = {}; }
            let tEl = document.getElementById('fm-screen-title');
            if(tEl) tEl.textContent = '∑ ' + s.name;
            ['manage-screen', 'setup-screen', 'quiz-screen', 'result-screen', 'flashcard-screen'].forEach(sid => {
                let el = document.getElementById(sid); if(el) el.style.display = 'none';
            });
            let fs = document.getElementById('formula-screen');
            if(fs) fs.style.display = 'block';
            renderFormulaChapterBar();
            switchFormulaTab(tab || 'sheet');
            if(window.XboxGamepad && typeof window.XboxGamepad.onFormulaScreenOpen === 'function') {
                window.XboxGamepad.onFormulaScreenOpen();
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function setFormulaSessionLimit(val) {
            fmState.sessionLimit = Number(val) || 0;
            let ql = document.getElementById('fm-quiz-limit');
            if(ql) ql.value = String(fmState.sessionLimit);
            let bl = document.getElementById('fm-bld-limit');
            if(bl) bl.value = String(fmState.sessionLimit);
            fmState.quizFilterSig = '';
            fmState.bldFilterSig = '';
            if(fmState.tab === 'quiz') startFormulaQuiz();
            else if(fmState.tab === 'builder') startFormulaBuilder();
        }
        function resetFormulaProgress(onDone) {
            askAppConfirm('Đặt lại toàn bộ trạng thái Đã thuộc / Chưa thuộc của bộ công thức này?', () => {
                fmState.progress = {};
                saveFmProgress();
                fmState.quizFilterSig = '';
                fmState.bldFilterSig = '';
                renderFormulaChapterBar();
                if(fmState.tab === 'sheet') renderFormulaSheet();
                else if(fmState.tab === 'flashcard') renderFormulaFlashcard();
                else if(fmState.tab === 'quiz') startFormulaQuiz();
                else startFormulaBuilder();
                if(typeof onDone === 'function') onDone();
                if(typeof showToast === 'function') showToast('Đã đặt lại tiến độ học.');
            });
        }
        function renderFormulaChapterBar() {
            let bar = document.getElementById('fm-chapter-bar');
            if(!bar) return;
            let chaps = [];
            fmState.items.forEach(it => { if(it.chapter && !chaps.includes(it.chapter)) chaps.push(it.chapter); });
            let masteredCount = fmState.items.filter((_, i) => getFmProgress(i) === 'mastered').length;
            let reviewCount = fmState.items.filter((_, i) => getFmProgress(i) === 'weak').length;
            let unmasteredCount = fmState.items.length - masteredCount;
            let selCount = getFmSelectedCount();
            if(selCount === 0 && fmState.onlySelected) fmState.onlySelected = false;
            function matchStatus(i) {
                if(fmState.onlyNeedReview) return getFmProgress(i) === 'weak';
                if(fmState.onlyWeak) return getFmProgress(i) !== 'mastered';
                return true;
            }
            let totalMatched = fmState.items.filter((_, i) => matchStatus(i)).length;
            let html = `<button type="button" class="fm-chip${!fmState.onlySelected && fmState.chapterFilter === 'all' ? ' is-active' : ''}" onclick="setFormulaChapter('all')">Tất cả (${totalMatched})</button>`;
            chaps.forEach(ch => {
                let cnt = fmState.items.filter((it, i) => it.chapter === ch && matchStatus(i)).length;
                html += `<button type="button" class="fm-chip${!fmState.onlySelected && fmState.chapterFilter === ch ? ' is-active' : ''}" style="${cnt === 0 ? 'opacity:0.45;' : ''}" onclick="setFormulaChapter('${escapeHtml(ch).replace(/'/g, "\\'")}')">${escapeHtml(ch)} (${cnt})</button>`;
            });
            html += `<span style="margin-left:auto; display:inline-flex; align-items:center; gap:6px; flex-shrink:0;">
                <span style="font-size:12px; font-weight:700; color:#10b981; white-space:nowrap;">Đã thuộc ${masteredCount}/${fmState.items.length}</span>
                ${selCount > 0 ? `<button type="button" class="fm-chip is-picked-chip${fmState.onlySelected ? ' is-active' : ''}" onclick="toggleFormulaSelectedFilter()" title="Chỉ ôn và kiểm tra các công thức đã tích chọn">Đã chọn (${selCount})</button>` : ''}
                ${reviewCount > 0 ? `<button type="button" class="fm-chip is-weak${!fmState.onlySelected && fmState.onlyNeedReview ? ' is-active' : ''}" onclick="toggleFormulaNeedReviewFilter()" title="Lọc riêng các câu vừa làm sai hoặc đánh dấu Cần ôn">Cần ôn (${reviewCount})</button>` : ''}
                <button type="button" class="fm-chip is-weak${!fmState.onlySelected && fmState.onlyWeak && !fmState.onlyNeedReview ? ' is-active' : ''}" onclick="toggleFormulaWeakFilter()">Chưa thuộc (${unmasteredCount})</button>
                ${Object.keys(fmState.progress).length ? `<button type="button" class="fm-chip" style="color:var(--text-muted);" onclick="resetFormulaProgress()" title="Đặt lại tiến độ">Đặt lại</button>` : ''}
            </span>`;
            bar.innerHTML = html;
            renderFmSelectedBar();
            let subBar = document.getElementById('fm-subchapter-bar');
            if(subBar) {
                if(fmState.onlySelected || fmState.chapterFilter === 'all') {
                    subBar.style.display = 'none';
                    subBar.innerHTML = '';
                } else {
                    let subs = [];
                    fmState.items.forEach(it => {
                        if(it.chapter === fmState.chapterFilter && it.subchapter && !subs.includes(it.subchapter)) subs.push(it.subchapter);
                    });
                    if(!subs.length) {
                        subBar.style.display = 'none';
                        subBar.innerHTML = '';
                    } else {
                        let chapMatched = fmState.items.filter((it, i) => it.chapter === fmState.chapterFilter && matchStatus(i)).length;
                        let sHtml = `<span style="font-size:11.5px; font-weight:800; color:var(--text-muted); margin-right:2px; white-space:nowrap;">Mục con:</span>`;
                        sHtml += `<button type="button" class="fm-chip${fmState.subchapterFilter === 'all' ? ' is-active' : ''}" onclick="setFormulaSubchapter('all')">Tất cả (${chapMatched})</button>`;
                        subs.forEach(sub => {
                            let sCnt = fmState.items.filter((it, i) => it.chapter === fmState.chapterFilter && it.subchapter === sub && matchStatus(i)).length;
                            sHtml += `<button type="button" class="fm-chip${fmState.subchapterFilter === sub ? ' is-active' : ''}" style="${sCnt === 0 ? 'opacity:0.45;' : ''}" onclick="setFormulaSubchapter('${escapeHtml(sub).replace(/'/g, "\\'")}')">${escapeHtml(sub)} (${sCnt})</button>`;
                        });
                        subBar.innerHTML = sHtml;
                        subBar.style.display = 'flex';
                    }
                }
            }
            let grpBar = document.getElementById('fm-group-bar');
            if(grpBar) {
                if(fmState.onlySelected || fmState.chapterFilter === 'all' || fmState.subchapterFilter === 'all') {
                    grpBar.style.display = 'none';
                    grpBar.innerHTML = '';
                } else {
                    let grps = [];
                    fmState.items.forEach(it => {
                        if(it.chapter === fmState.chapterFilter && it.subchapter === fmState.subchapterFilter && it.group && !grps.includes(it.group)) grps.push(it.group);
                    });
                    if(!grps.length) {
                        grpBar.style.display = 'none';
                        grpBar.innerHTML = '';
                    } else {
                        let subMatched = fmState.items.filter((it, i) => it.chapter === fmState.chapterFilter && it.subchapter === fmState.subchapterFilter && matchStatus(i)).length;
                        let gHtml = `<span style="font-size:11px; font-weight:800; color:var(--text-muted); margin-right:2px; white-space:nowrap;">Trường hợp:</span>`;
                        gHtml += `<button type="button" class="fm-chip${fmState.groupFilter === 'all' ? ' is-active' : ''}" onclick="setFormulaGroup('all')">Tất cả (${subMatched})</button>`;
                        grps.forEach(grp => {
                            let gCnt = fmState.items.filter((it, i) => it.chapter === fmState.chapterFilter && it.subchapter === fmState.subchapterFilter && it.group === grp && matchStatus(i)).length;
                            gHtml += `<button type="button" class="fm-chip${fmState.groupFilter === grp ? ' is-active' : ''}" style="${gCnt === 0 ? 'opacity:0.45;' : ''}" onclick="setFormulaGroup('${escapeHtml(grp).replace(/'/g, "\\'")}')">${escapeHtml(grp)} (${gCnt})</button>`;
                        });
                        grpBar.innerHTML = gHtml;
                        grpBar.style.display = 'flex';
                    }
                }
            }
            if(window.XboxGamepad && typeof window.XboxGamepad.syncFormulaHud === 'function') window.XboxGamepad.syncFormulaHud();
        }
        function renderFmSelectedBar() {
            let sBar = document.getElementById('fm-selected-bar');
            if(!sBar) return;
            let selCount = getFmSelectedCount();
            if(selCount === 0) {
                sBar.style.display = 'none';
                sBar.innerHTML = '';
                return;
            }
            let statusText = fmState.onlySelected
                ? `Đang ôn riêng <b>${selCount} công thức đã chọn</b>`
                : `Đã chọn <b>${selCount} công thức</b> để ôn riêng`;
            sBar.innerHTML = `<span style="font-size:12.5px; color:var(--text-color);">${statusText}</span>
                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    <button type="button" class="btn btn-secondary" style="padding:5px 10px; font-size:12px;" onclick="practiceSelectedFormulas('flashcard')">Thẻ nhớ (${selCount})</button>
                    <button type="button" class="btn" style="padding:5px 10px; font-size:12px;" onclick="practiceSelectedFormulas('quiz')">Trắc nghiệm (${selCount})</button>
                    <button type="button" class="btn btn-pass" style="padding:5px 10px; font-size:12px;" onclick="practiceSelectedFormulas('builder')">Tự điền (${selCount})</button>
                    ${fmState.onlySelected ? `<button type="button" class="btn btn-secondary" style="padding:5px 10px; font-size:12px;" onclick="toggleFormulaSelectedFilter()">Xem tất cả</button>` : ''}
                    <button type="button" class="fm-sel-clear-btn" onclick="clearFmSelected()">Bỏ chọn hết</button>
                </div>`;
            sBar.style.display = 'flex';
        }
        function toggleFmSelectItem(idx, checked, cbEl) {
            let it = fmState.items[idx];
            if(!it) return;
            let k = getFmItemKey(it);
            if(checked) fmState.selectedKeys.add(k);
            else fmState.selectedKeys.delete(k);
            saveFmSelected();
            if(cbEl) {
                let card = cbEl.closest('.fm-card');
                if(card) card.classList.toggle('is-picked', !!checked);
            }
            if(fmState.onlySelected && !checked) {
                if(getFmSelectedCount() === 0) fmState.onlySelected = false;
                renderFormulaChapterBar();
                switchFormulaTab(fmState.tab);
                return;
            }
            renderFormulaChapterBar();
            updateFmPickVisibleBtn();
        }
        function getVisibleFmPickCheckboxes() {
            return Array.from(document.querySelectorAll('#fm-sheet-list .fm-pick-cb')).filter(c => {
                let card = c.closest('.fm-card');
                return !card || card.style.display !== 'none';
            });
        }
        function updateFmPickVisibleBtn() {
            let btn = document.getElementById('fm-pick-visible-btn');
            if(!btn) return;
            let cbs = getVisibleFmPickCheckboxes();
            let allPicked = cbs.length > 0 && cbs.every(c => c.checked);
            btn.textContent = allPicked ? 'Bỏ chọn đang hiện' : 'Chọn đang hiện';
        }
        function togglePickVisibleFormulas() {
            let cbs = getVisibleFmPickCheckboxes();
            if(!cbs.length) return;
            let allPicked = cbs.every(c => c.checked);
            cbs.forEach(c => {
                let idx = parseInt(c.dataset.fmPickIdx, 10);
                let it = fmState.items[idx];
                if(!it) return;
                let k = getFmItemKey(it);
                if(allPicked) fmState.selectedKeys.delete(k);
                else fmState.selectedKeys.add(k);
                c.checked = !allPicked;
                let card = c.closest('.fm-card');
                if(card) card.classList.toggle('is-picked', !allPicked);
            });
            saveFmSelected();
            if(fmState.onlySelected && getFmSelectedCount() === 0) fmState.onlySelected = false;
            renderFormulaChapterBar();
            if(fmState.onlySelected) renderFormulaSheet();
            else updateFmPickVisibleBtn();
        }
        function clearFmSelected() {
            fmState.selectedKeys.clear();
            fmState.onlySelected = false;
            saveFmSelected();
            renderFormulaChapterBar();
            switchFormulaTab(fmState.tab);
        }
        function practiceSelectedFormulas(tab) {
            if(getFmSelectedCount() === 0) return;
            fmState.onlySelected = true;
            fmState.fcIdx = 0; fmState.fcFlipped = false; fmState.fcShowHint = false; fmState.fcOrder = null; fmState.fcDone = false;
            renderFormulaChapterBar();
            switchFormulaTab(tab || 'quiz');
        }
        function toggleFormulaSelectedFilter() {
            if(!fmState.onlySelected && getFmSelectedCount() === 0) return;
            fmState.onlySelected = !fmState.onlySelected;
            fmState.fcIdx = 0; fmState.fcFlipped = false; fmState.fcShowHint = false; fmState.fcOrder = null; fmState.fcDone = false;
            renderFormulaChapterBar();
            switchFormulaTab(fmState.tab);
        }
        function setFormulaChapter(ch) {
            fmState.onlySelected = false;
            fmState.chapterFilter = ch;
            fmState.subchapterFilter = 'all';
            fmState.groupFilter = 'all';
            fmState.fcIdx = 0; fmState.fcFlipped = false; fmState.fcShowHint = false; fmState.fcOrder = null; fmState.fcDone = false;
            renderFormulaChapterBar();
            switchFormulaTab(fmState.tab);
        }
        function setFormulaSubchapter(sub) {
            fmState.onlySelected = false;
            fmState.subchapterFilter = sub || 'all';
            fmState.groupFilter = 'all';
            fmState.fcIdx = 0; fmState.fcFlipped = false; fmState.fcShowHint = false; fmState.fcOrder = null; fmState.fcDone = false;
            renderFormulaChapterBar();
            switchFormulaTab(fmState.tab);
        }
        function setFormulaGroup(grp) {
            fmState.onlySelected = false;
            fmState.groupFilter = grp || 'all';
            fmState.fcIdx = 0; fmState.fcFlipped = false; fmState.fcShowHint = false; fmState.fcOrder = null; fmState.fcDone = false;
            renderFormulaChapterBar();
            switchFormulaTab(fmState.tab);
        }
        function toggleFormulaWeakFilter() {
            fmState.onlySelected = false;
            fmState.onlyNeedReview = false;
            fmState.onlyWeak = !fmState.onlyWeak;
            fmState.fcIdx = 0; fmState.fcFlipped = false; fmState.fcShowHint = false; fmState.fcOrder = null; fmState.fcDone = false;
            renderFormulaChapterBar();
            switchFormulaTab(fmState.tab);
        }
        function toggleFormulaNeedReviewFilter() {
            fmState.onlySelected = false;
            fmState.onlyNeedReview = !fmState.onlyNeedReview;
            fmState.onlyWeak = false;
            fmState.fcIdx = 0; fmState.fcFlipped = false; fmState.fcShowHint = false; fmState.fcOrder = null; fmState.fcDone = false;
            renderFormulaChapterBar();
            switchFormulaTab(fmState.tab);
        }

        function switchFormulaTab(tab) {
            fmState.tab = tab || 'sheet';
            document.querySelectorAll('#formula-screen .fm-tab, #fm-xbox-hud .fm-xbox-tab-pill').forEach(b => b.classList.toggle('is-active', b.dataset.fmTab === fmState.tab));
            ['sheet', 'flashcard', 'quiz', 'builder'].forEach(t => {
                let p = document.getElementById('fm-pane-' + t);
                if(p) p.style.display = (t === fmState.tab) ? 'block' : 'none';
            });
            document.body.classList.toggle('fm-hide-scroll-fab', fmState.tab !== 'sheet');
            let baseSig = fmState.chapterFilter + '|' + fmState.subchapterFilter + '|' + fmState.groupFilter + '|' + (fmState.onlyWeak ? '1' : '0') + '|' + (fmState.onlyNeedReview ? '1' : '0') + '|' + getFmSelectedSig() + '|' + (fmState.sessionLimit || 0);
            if(fmState.tab === 'sheet') renderFormulaSheet();
            else if(fmState.tab === 'flashcard') renderFormulaFlashcard();
            else if(fmState.tab === 'quiz') {
                let qSig = baseSig + '|' + fmState.quizMode;
                if(fmState.quizFilterSig === qSig && fmState.quizList.length && fmState.quizIdx < fmState.quizList.length) renderFormulaQuizQ();
                else startFormulaQuiz();
            } else {
                let bSig = baseSig + '|' + fmState.bldMode;
                if(fmState.bldFilterSig === bSig && fmState.bldOrder.length && fmState.bldIdx < fmState.bldOrder.length && fmState.bldCur) renderFormulaBuilderQ();
                else startFormulaBuilder();
            }
            if(window.XboxGamepad && typeof window.XboxGamepad.syncFormulaHud === 'function') window.XboxGamepad.syncFormulaHud();
        }

        // === STRUCTURED SYMBOL TABLE (ĐV -> 3-col) & UNIT MATCHER ===
        const FM_QUICK_UNITS = ['m', 's', 'kg', 'N', 'J', 'W', 'A', 'V', 'Ω', 'Hz', 'rad/s', 'm/s', 'm/s²', 'N/m'];
        const FM_KBD_TABS = {
            basic: {
                label: 'Cơ bản',
                keys: [
                    ['a/b', '()/()', 1], ['√( )', '√()', 2], ['<sup>3</sup>√( )', '∛()', 2], ['x²', '²', 1], ['x³', '³', 1],
                    ['^( )', '^()', 2], ['_( )', '_()', 2], ['( )', '()', 1], ['| |', '||', 1],
                    ['+', '+', 1], ['-', '-', 1], ['·', '·', 1], ['÷', '÷', 1], ['±', '±', 1], ['=', '=', 1]
                ]
            },
            greek: {
                label: 'Hy Lạp & Chỉ số',
                keys: [
                    ['π', 'π', 1], ['ω', 'ω', 1], ['α', 'α', 1], ['φ', 'φ', 1], ['Δ', 'Δ', 1],
                    ['λ', 'λ', 1], ['θ', 'θ', 1], ['ρ', 'ρ', 1], ['μ', 'μ', 1], ['η', 'η', 1],
                    ['ε', 'ε', 1], ['Φ', 'Φ', 1], ['Ω', 'Ω', 1], ['°', '°', 1],
                    ['₀', '₀', 1], ['₁', '₁', 1], ['₂', '₂', 1], ['ₙ', 'ₙ', 1]
                ]
            },
            func: {
                label: 'Hàm & Toán tử',
                keys: [
                    ['sin', 'sin()', 4], ['cos', 'cos()', 4], ['tan', 'tan()', 4], ['cot', 'cot()', 4],
                    ['log', 'log()', 4], ['ln', 'ln()', 3], ['⌊ ⌋', 'floor()', 6], ['⌈ ⌉', 'ceil()', 5],
                    ['Σ', 'Σ', 1], ['∞', '∞', 1],
                    ['→', '→', 1], ['≈', '≈', 1], ['≤', '≤', 1], ['≥', '≥', 1], ['≠', '≠', 1]
                ]
            }
        };
        function isFormula10ftActive() {
            return !!(document.body && document.body.classList.contains('gp-fm-10ft'));
        }
        let fmAlphaShift = false;
        function toggleFmAlphaShift(targetId, onUpdateName) {
            fmAlphaShift = !fmAlphaShift;
            setFmKbdTab('alpha', targetId, onUpdateName);
        }

        function formatSymToTex(sym) {
            let s = String(sym || '').trim();
            if(!s) return '';
            let t = s.replace(/ω/g, '\\omega ').replace(/α/g, '\\alpha ').replace(/φ/g, '\\varphi ')
                     .replace(/Δ/g, '\\Delta ').replace(/δ/g, '\\delta ').replace(/π/g, '\\pi ').replace(/λ/g, '\\lambda ')
                     .replace(/θ/g, '\\theta ').replace(/ρ/g, '\\rho ').replace(/μ/g, '\\mu ')
                     .replace(/η/g, '\\eta ').replace(/ε/g, '\\varepsilon ').replace(/Φ/g, '\\Phi ').replace(/Ω/g, '\\Omega ')
                     .replace(/_max\b/gi, '_{\\max}').replace(/_min\b/gi, '_{\\min}');
            return '$' + t.trim() + '$';
        }
        function parseSymbolTable(dvText) {
            let raw = String(dvText || '').trim();
            if(!raw) return [];
            let parts = raw.split(';').map(p => p.trim()).filter(Boolean);
            let rows = [];
            parts.forEach(p => {
                let unit = '';
                let body = p;
                let mUnit = body.match(/\(([^()]+)\)\s*$/);
                if(mUnit) {
                    let cand = mUnit[1].trim();
                    if(!/[≠=<>∈ℕℝℤ]|chia/i.test(cand)) {
                        unit = cand;
                        body = body.slice(0, mUnit.index).trim();
                    }
                }
                let colonIdx = body.indexOf(':');
                let approxIdx = body.indexOf('≈');
                let condMatch = body.match(/^([a-zA-Z][a-zA-Z0-9_]{0,4})\s*([∈≠<>≤≥].+)$/);
                if(colonIdx > 0 && colonIdx <= 14) {
                    rows.push({ sym: body.slice(0, colonIdx).trim(), name: body.slice(colonIdx + 1).trim(), unit });
                } else if(approxIdx > 0 && approxIdx <= 8) {
                    rows.push({ sym: body.slice(0, approxIdx).trim(), name: 'Giá trị ' + body.slice(approxIdx).trim(), unit });
                } else if(condMatch) {
                    rows.push({ sym: condMatch[1].trim(), name: condMatch[2].trim(), unit });
                } else {
                    rows.push({ sym: '—', name: body, unit });
                }
            });
            return rows;
        }
        function getFormulaMainUnit(item) {
            if(item && item.unit) return item.unit.trim();
            let rows = parseSymbolTable(item ? item.dv : '');
            if(!rows.length) return '';
            let core = stripMathDelims(item.eq || '');
            let lhsRaw = core.includes('=') ? core.slice(0, core.indexOf('=')).trim() : '';
            if(!lhsRaw || /[+\-*\/^()]/.test(lhsRaw)) return '';
            let lhsNorm = canonicalizeFormulaRhs('=' + lhsRaw, /\\omega|ω/i.test(lhsRaw));
            let matched = rows.find(r => r.unit && r.sym !== '—' && canonicalizeFormulaRhs('=' + r.sym, /\\omega|ω/i.test(r.sym)) === lhsNorm);
            if(matched) return matched.unit;
            return '';
        }
        function normalizeUnit(u) {
            let s = String(u || '').trim().toLowerCase();
            if(!s) return '';
            s = s.replace(/\s+/g, '')
                 .replace(/⁻/g, '^-').replace(/¹/g, '1')
                 .replace(/²/g, '^2').replace(/³/g, '^3')
                 .replace(/₀/g, '0').replace(/₁/g, '1').replace(/₂/g, '2').replace(/ₙ/g, 'n')
                 .replace(/μ/g, 'u')
                 .replace(/÷/g, '/')
                 .replace(/[·*]/g, '.')
                 .replace(/\^-\^/g, '^-')
                 .replace(/\/\(([^()]+)\)/g, '/$1')
                 .replace(/m\.?s\^-?2|m\/s\^?2/g, 'm/s^2')
                 .replace(/cm\.?s\^-?2|cm\/s\^?2/g, 'cm/s^2')
                 .replace(/m\.?s\^-?1/g, 'm/s')
                 .replace(/cm\.?s\^-?1/g, 'cm/s')
                 .replace(/rad\.?s\^-?1/g, 'rad/s')
                 .replace(/n\.?m\^-?1/g, 'n/m')
                 .replace(/^n\.?m$/g, 'n.m')
                 .replace(/^s-([12])$/, 's^-$1')
                 .replace(/^ohm$|^ôm$|^ω$/g, 'ohm')
                 .replace(/^niutơn$|^newton$/g, 'n')
                 .replace(/^jun$|^joule$/g, 'j')
                 .replace(/^oát$|^watt$/g, 'w')
                 .replace(/^ampe$|^ampere$/g, 'a')
                 .replace(/^vôn$|^volt$/g, 'v')
                 .replace(/^giây$/g, 's')
                 .replace(/^mét$/g, 'm')
                 .replace(/^héc$|^hertz$/g, 'hz');
            return s;
        }
        function isUnitMatch(userUnit, expectedUnitStr) {
            let u = normalizeUnit(userUnit);
            if(!u) return false;
            let alts = String(expectedUnitStr || '').split(/\s+hoặc\s+|\||,/i).map(x => normalizeUnit(x)).filter(Boolean);
            return alts.includes(u);
        }
        function renderSymbolTableHtml(rows, opts) {
            if(!rows || !rows.length) return '';
            let o = opts || {};
            let bodyRows = rows.map((r, ri) => {
                if(r.sym === '—' && !r.unit && o.mode !== 'input') {
                    return `<tr><td colspan="3" style="text-align:left; font-weight:600; color:var(--text-muted); white-space:normal;"><b>Điều kiện:</b> ${escapeHtml(r.name)}</td></tr>`;
                }
                let unitCls = (o.hideUnits && r.unit) ? 'fm-unit-chip is-unit-hidden' : 'fm-unit-chip';
                let unitClick = (o.hideUnits && r.unit) ? ' onclick="this.classList.toggle(\'is-unit-hidden\')" title="Chạm để hiện/ẩn đơn vị"' : '';
                let unitCell = r.unit ? `<span class="${unitCls}"${unitClick}>${escapeHtml(r.unit)}</span>` : '<span style="opacity:0.45;">—</span>';
                if(o.mode === 'input' && r.unit) {
                    let val = (o.values && o.values[ri] !== undefined) ? o.values[ri] : '';
                    let resCls = o.results ? (o.results[ri] ? ' is-right' : ' is-wrong') : '';
                    unitCell = `<input type="text" class="fm-var-unit-inp${resCls}" data-fm-var-idx="${ri}" value="${escapeHtml(val)}" ${o.disabled ? 'disabled' : ''} placeholder="Đơn vị" autocomplete="off" onfocus="fmState.lastFocusedVarIdx=${ri}" oninput="if(fmState.bldCur){fmState.bldCur.varUnits=fmState.bldCur.varUnits||{}; fmState.bldCur.varUnits[${ri}]=this.value;}" onkeydown="if(event.key==='Enter'){event.preventDefault(); if(fmState.bldAnswered){fmState.bldIdx++; setupFormulaBuilderQ();} else if(fmState.bldMode==='type') checkFmTypeAnswer(); else checkFmBuilder();}">`;
                    if(o.disabled && o.results && !o.results[ri]) {
                        unitCell += `<div style="font-size:11px; color:#10b981; margin-top:2px;">Chuẩn: ${escapeHtml(r.unit)}</div>`;
                    }
                }
                return `<tr><td>${r.sym === '—' ? '—' : escapeHtml(formatSymToTex(r.sym))}</td><td>${escapeHtml(r.name)}</td><td>${unitCell}</td></tr>`;
            }).join('');
            return `<div class="fm-sym-table-wrap" style="overflow-x:auto; width:100%;"><table class="fm-sym-table"><thead><tr><th>Ký hiệu</th><th>Ý nghĩa / Tên đại lượng</th><th>Đơn vị chuẩn</th></tr></thead><tbody>${bodyRows}</tbody></table></div>`;
        }
        const FM_EDITOR_ONLY_KEYS = new Set(['Σ', '∞', '→', '≈', '≤', '≥', '≠']);
        function renderFmCasioKeypad(targetId, onUpdateName, opts) {
            let isEditor = !!(opts && opts.forEditor) || targetId === 'fm-ed-eq';
            let is10ft = !isEditor && isFormula10ftActive();
            let baseTabs = Object.assign({}, FM_KBD_TABS);
            if(is10ft) {
                let letters = 'abcdefghijklmnopqrstuvwxyz'.split('').map(ch => {
                    let c = fmAlphaShift ? ch.toUpperCase() : ch;
                    return [c, c, 1];
                });
                let digits = '0123456789'.split('').map(d => [d, d, 1]);
                baseTabs.alpha = { label: 'Chữ & Số', keys: [...digits, ...letters] };
            }
            let tabKeys = Object.keys(baseTabs);
            let activeTab = baseTabs[fmState.kbdTab] ? fmState.kbdTab : 'basic';
            let mobileTabsHtml = `<div class="fm-kbd-mobile-tabs"${is10ft ? ' style="display:flex; margin-bottom:8px;"' : ''}>${tabKeys.map(k => `<button type="button" class="fm-kbd-tab${k === activeTab ? ' is-active' : ''}" data-fm-focus-key="kbd:tab:${k}" onmousedown="event.preventDefault()" onclick="setFmKbdTab('${k}','${targetId}','${onUpdateName}')">${baseTabs[k].label}</button>`).join('')}</div>`;
            let rowsHtml = tabKeys.map(k => {
                let grp = baseTabs[k];
                let keysList = isEditor ? grp.keys : grp.keys.filter(([lbl]) => !FM_EDITOR_ONLY_KEYS.has(lbl));
                let shiftBtnHtml = (k === 'alpha') ? `<button type="button" class="fm-sym-btn${fmAlphaShift ? ' is-active' : ''}" data-fm-focus-key="kbd:shift" style="${fmAlphaShift ? 'background:var(--accent-color); color:#fff; border-color:var(--accent-color);' : ''}" onmousedown="event.preventDefault()" onclick="toggleFmAlphaShift('${targetId}','${onUpdateName}')">⇧ ${fmAlphaShift ? 'HOA' : 'thường'}</button>` : '';
                let keysHtml = shiftBtnHtml + keysList.map(([lbl, ins, cur], ki) =>
                    `<button type="button" class="fm-sym-btn" data-fm-focus-key="kbd:${k}:${ki}" onmousedown="event.preventDefault()" onclick="insertFmCasioKey('${targetId}','${ins.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}',${cur},'${onUpdateName}')">${lbl}</button>`
                ).join('');
                let hideRow10ft = is10ft && k !== activeTab;
                return `<div class="fm-kbd-group-row${k === activeTab ? ' is-mobile-active' : ''}"${hideRow10ft ? ' style="display:none;"' : ''}>
                    <div class="fm-kbd-group-lbl"${is10ft ? ' style="display:none;"' : ''}>${grp.label}</div>
                    <div class="fm-sym-bar" style="margin:0; flex:1;">${keysHtml}</div>
                </div>`;
            }).join('');
            let sysKbdBtn = (!isEditor && !is10ft) ? `<button type="button" class="fm-sym-btn fm-touch-only" style="font-size:11px; ${fmState.hideSystemKbd ? 'border-color:var(--accent-color); color:var(--accent-color);' : ''}" onmousedown="event.preventDefault()" onclick="toggleFmSystemKbd()">${fmState.hideSystemKbd ? 'Bàn phím chữ: Tắt' : 'Bàn phím chữ: Bật'}</button>` : '';
            let ltRtHint = is10ft ? `<span style="font-size:13px; color:#38bdf8; font-weight:800;">LT/RT đổi nhóm phím · X xóa lùi</span>` : '';
            return `<div class="fm-kbd-box${fmState.kbdCollapsed ? ' is-collapsed' : ''}">
                <div class="fm-kbd-head">
                    <span style="font-size:11.5px; font-weight:800; color:var(--text-muted);">Bảng ký hiệu toán học ${ltRtHint}</span>
                    <div class="fm-kbd-nav">
                        ${sysKbdBtn}
                        <button type="button" class="fm-sym-btn" data-fm-focus-key="kbd:nav:left" title="Dịch con trỏ trái" onmousedown="event.preventDefault()" onclick="moveFmInputCursor('${targetId}',-1)">←</button>
                        <button type="button" class="fm-sym-btn" data-fm-focus-key="kbd:nav:right" title="Dịch con trỏ phải" onmousedown="event.preventDefault()" onclick="moveFmInputCursor('${targetId}',1)">→</button>
                        <button type="button" class="fm-sym-btn" data-fm-focus-key="kbd:nav:bksp" title="Xóa 1 ký tự" onmousedown="event.preventDefault()" onclick="bkspFmInput('${targetId}','${onUpdateName}')">⌫</button>
                        <button type="button" class="fm-sym-btn" data-fm-focus-key="kbd:nav:clear" style="color:#ef4444;" onmousedown="event.preventDefault()" onclick="clearFmInput('${targetId}','${onUpdateName}')">Xóa</button>
                        <button type="button" class="fm-sym-btn" data-fm-focus-key="kbd:nav:collapse" style="font-size:11px;" onmousedown="event.preventDefault()" onclick="toggleFmKbdCollapse('${targetId}','${onUpdateName}')">${fmState.kbdCollapsed ? 'Mở bảng' : 'Thu gọn'}</button>
                    </div>
                </div>
                ${mobileTabsHtml}
                ${rowsHtml}
            </div>`;
        }
        function toggleFmSystemKbd() {
            fmState.hideSystemKbd = !fmState.hideSystemKbd;
            let inp = document.getElementById('fm-type-inp');
            if(inp) {
                inp.setAttribute('inputmode', fmState.hideSystemKbd ? 'none' : 'text');
                if(!fmState.hideSystemKbd) inp.focus();
            }
            let m = document.getElementById('fm-type-kbd-mount');
            if(m) m.innerHTML = renderFmCasioKeypad('fm-type-inp', 'updateFmTypePreview');
        }
        function resolveFmTargetInput(targetId) {
            if(targetId === 'fm-ed-eq' && fmState.edActiveInput && document.body.contains(fmState.edActiveInput) && !fmState.edActiveInput.disabled) {
                return fmState.edActiveInput;
            }
            return document.getElementById(targetId);
        }
        function toggleFmKbdCollapse(targetId, onUpdateName) {
            fmState.kbdCollapsed = !fmState.kbdCollapsed;
            setFmKbdTab(fmState.kbdTab, targetId, onUpdateName);
        }
        function setFmKbdTab(tab, targetId, onUpdateName) {
            fmState.kbdTab = tab;
            if(targetId === 'fm-ed-eq') {
                let m = document.getElementById('fm-ed-kbd-mount');
                if(m) m.innerHTML = renderFmCasioKeypad('fm-ed-eq', 'updateFormulaEditorPreview', { forEditor: true });
            } else {
                let m = document.getElementById('fm-type-kbd-mount');
                if(m) m.innerHTML = renderFmCasioKeypad('fm-type-inp', 'updateFmTypePreview');
            }
            let inp = resolveFmTargetInput(targetId);
            if(inp && !isFormula10ftActive() && !(targetId === 'fm-type-inp' && fmState.hideSystemKbd)) inp.focus();
            if(window.XboxGamepad && typeof window.XboxGamepad.restoreFormulaFocus === 'function') window.XboxGamepad.restoreFormulaFocus('kbd:' + tab + ':0');
        }
        function triggerFmInputUpdate(inp, targetId, onUpdateName) {
            if(inp && inp.id === 'fm-ed-sr' || (inp && inp.id === 'fm-ed-trap')) {
                updateFormulaEditorExtraPreview();
            } else if(inp && inp.dataset && inp.dataset.fmEdSymIdx !== undefined) {
                let si = parseInt(inp.dataset.fmEdSymIdx, 10);
                if(fmEdSymRows[si]) fmEdSymRows[si].sym = inp.value;
            } else if(onUpdateName && typeof window[onUpdateName] === 'function') {
                window[onUpdateName]();
            }
        }
        function insertFmCasioKey(targetId, snippet, cursorOffset, onUpdateName) {
            let inp = resolveFmTargetInput(targetId);
            if(!inp || inp.disabled) return;
            let noOsKbd = isFormula10ftActive() || (targetId === 'fm-type-inp' && fmState.hideSystemKbd);
            let useVirtualPos = (noOsKbd && fmState.lastCursorPos !== null);
            let s = useVirtualPos ? Math.min(fmState.lastCursorPos, inp.value.length) : (inp.selectionStart ?? inp.value.length);
            let e = useVirtualPos ? s : (inp.selectionEnd ?? inp.value.length);
            let sel = (e > s) ? inp.value.slice(s, e) : '';
            let inserted = snippet, pos = s + (typeof cursorOffset === 'number' ? cursorOffset : snippet.length);
            if(sel) {
                if(snippet === '()/()') { inserted = '(' + sel + ')/()'; pos = s + sel.length + 4; }
                else if(snippet === '√()' || snippet === '∛()' || snippet === '^()' || snippet === '_()' || snippet === '()' || snippet === 'floor()' || snippet === 'ceil()') {
                    let openIdx = snippet.indexOf('(');
                    inserted = snippet.slice(0, openIdx + 1) + sel + ')';
                    pos = s + inserted.length;
                } else if(snippet === '||') { inserted = '|' + sel + '|'; pos = s + inserted.length; }
            }
            inp.value = inp.value.slice(0, s) + inserted + inp.value.slice(e);
            fmState.lastCursorPos = pos;
            if(!noOsKbd) {
                inp.focus();
                try { inp.setSelectionRange(pos, pos); } catch(err) {}
            }
            triggerFmInputUpdate(inp, targetId, onUpdateName);
        }
        function moveFmInputCursor(targetId, delta) {
            let inp = resolveFmTargetInput(targetId);
            if(!inp || inp.disabled) return;
            let noOsKbd = isFormula10ftActive() || (targetId === 'fm-type-inp' && fmState.hideSystemKbd);
            let curPos = (noOsKbd && fmState.lastCursorPos !== null) ? fmState.lastCursorPos : (inp.selectionStart ?? inp.value.length);
            let pos = Math.max(0, Math.min(inp.value.length, curPos + delta));
            fmState.lastCursorPos = pos;
            if(!noOsKbd) {
                inp.focus();
                try { inp.setSelectionRange(pos, pos); } catch(err) {}
            }
        }
        function bkspFmInput(targetId, onUpdateName) {
            let inp = resolveFmTargetInput(targetId);
            if(!inp || inp.disabled) return;
            let noOsKbd = isFormula10ftActive() || (targetId === 'fm-type-inp' && fmState.hideSystemKbd);
            let useVirtualPos = (noOsKbd && fmState.lastCursorPos !== null);
            let s = useVirtualPos ? Math.min(fmState.lastCursorPos, inp.value.length) : (inp.selectionStart ?? inp.value.length);
            let e = useVirtualPos ? s : (inp.selectionEnd ?? inp.value.length);
            let newPos = s;
            if(s !== e) {
                inp.value = inp.value.slice(0, s) + inp.value.slice(e);
                newPos = s;
            } else if(s > 0) {
                inp.value = inp.value.slice(0, s - 1) + inp.value.slice(s);
                newPos = s - 1;
            }
            fmState.lastCursorPos = newPos;
            if(!noOsKbd) {
                inp.focus();
                try { inp.setSelectionRange(newPos, newPos); } catch(err) {}
            }
            triggerFmInputUpdate(inp, targetId, onUpdateName);
        }
        function clearFmInput(targetId, onUpdateName) {
            let inp = resolveFmTargetInput(targetId);
            if(!inp || inp.disabled) return;
            let noOsKbd = isFormula10ftActive() || (targetId === 'fm-type-inp' && fmState.hideSystemKbd);
            inp.value = '';
            fmState.lastCursorPos = 0;
            if(!noOsKbd) inp.focus();
            triggerFmInputUpdate(inp, targetId, onUpdateName);
        }

        let fmSearchTimer = null;
        function updateFmSearchQuery(val) {
            fmState.searchQuery = val || '';
            let inp = document.getElementById('fm-search-inp');
            if(inp && inp.value !== fmState.searchQuery) inp.value = fmState.searchQuery;
            let clr = document.getElementById('fm-search-clear-btn');
            if(clr) clr.style.display = fmState.searchQuery ? 'inline-flex' : 'none';
            if(fmSearchTimer) { clearTimeout(fmSearchTimer); fmSearchTimer = null; }
            let runSearch = () => {
                let list = document.getElementById('fm-sheet-list');
                let hasCollapsed = Object.values(fmState.collapsedChaps || {}).some(Boolean) || Object.values(fmState.collapsedSubchaps || {}).some(Boolean);
                let curSig = getFmSheetBaseSig();
                if(list && list.dataset.fmBaseSig === curSig && list.querySelector('.fm-card[data-fm-card-idx]') && !(fmState.searchQuery.trim() && hasCollapsed)) {
                    applyFmSearchFilterDom();
                } else {
                    renderFormulaSheet();
                }
            };
            if(!fmState.searchQuery.trim()) runSearch();
            else fmSearchTimer = setTimeout(runSearch, 45);
        }
        function normalizeFormulaForSearch(tex) {
            let s = stripMathDelims(tex || '');
            if(!s) return '';
            s = replaceLatexFracs(s);
            s = replaceLatexSqrts(s);
            let symVer = s.replace(/\\cdot|\\times/g, '')
                          .replace(/\\pi/g, 'π')
                          .replace(/\\omega/g, 'ω')
                          .replace(/\\Delta/g, 'Δ')
                          .replace(/\\alpha/g, 'α')
                          .replace(/\\varphi|\\phi/g, 'φ')
                          .replace(/\\lambda/g, 'λ')
                          .replace(/\\pm/g, '±')
                          .replace(/\\(sin|cos|tan|cot|log|ln)/g, ' $1 ')
                          .replace(/[{}]/g, '')
                          .replace(/\(([a-zA-Z0-9_]+)\)\/\(([a-zA-Z0-9_]+)\)/g, '$1/$2')
                          .replace(/sqrt\(([^)]+)\)/g, '√($1)');
            let asciiVer = symVer.replace(/π/g, 'pi').replace(/ω/g, 'omega').replace(/Δ/g, 'delta').replace(/α/g, 'alpha').replace(/φ/g, 'phi').replace(/λ/g, 'lambda').replace(/√/g, 'sqrt');
            let compactSym = symVer.replace(/\^/g, '').replace(/\s+/g, '');
            let compactAscii = asciiVer.replace(/\^/g, '').replace(/\s+/g, '');
            return symVer + ' ' + asciiVer + ' ' + compactSym + ' ' + compactAscii;
        }
        function getFmSearchEntry(it) {
            if(!it) return { hay: '', compact: '' };
            let srcSig = (it.title || '') + '|' + (it.eq || '') + '|' + (it.dv || '') + '|' + (it.gt || '');
            if(it._searchSig === srcSig && it._searchEntry) return it._searchEntry;
            let eqSearch = normalizeFormulaForSearch(it.eq);
            let srSearch = (it.sr || []).map(normalizeFormulaForSearch).join(' ');
            let hay = normalizeViText(it.title + ' ' + it.chapter + ' ' + (it.subchapter || '') + ' ' + (it.group || '') + ' ' + it.dv + ' ' + it.gt + ' ' + eqSearch + ' ' + srSearch);
            it._searchSig = srcSig;
            it._searchEntry = { hay, compact: hay.replace(/\s+/g, '') };
            return it._searchEntry;
        }
        function matchesFmSearch(it, qNorm, qCompact) {
            if(!qNorm) return true;
            let entry = getFmSearchEntry(it);
            if(entry.hay.includes(qNorm)) return true;
            return qCompact ? entry.compact.includes(qCompact) : false;
        }
        function getFmSheetBaseSig() {
            return (fmState.setId || '') + '|' + fmState.chapterFilter + '|' + fmState.subchapterFilter + '|' + fmState.groupFilter
                + '|' + (fmState.onlyWeak ? '1' : '0') + '|' + (fmState.onlyNeedReview ? '1' : '0') + '|' + getFmSelectedSig()
                + '|' + (fmState.hideAll ? '1' : '0') + '|' + (fmState.hideUnits ? '1' : '0') + '|' + (fmState.showDetails ? '1' : '0')
                + '|' + fmState.items.length;
        }
        function applyFmSearchFilterDom() {
            let list = document.getElementById('fm-sheet-list');
            let cnt = document.getElementById('fm-sheet-count');
            if(!list) return;
            let qRaw = (fmState.searchQuery || '').trim();
            let qNorm = normalizeViText(qRaw);
            let qCompact = qNorm.replace(/\s+/g, '').replace(/²/g, '2').replace(/³/g, '3').replace(/\^/g, '');
            let visCount = 0;
            let chapCounts = {}, subCounts = {}, grpCounts = {};
            list.querySelectorAll('.fm-card[data-fm-card-idx]').forEach(card => {
                let idx = parseInt(card.dataset.fmCardIdx, 10);
                let it = fmState.items[idx];
                let ok = matchesFmSearch(it, qNorm, qCompact);
                card.style.display = ok ? '' : 'none';
                if(ok && it) {
                    visCount++;
                    let ch = card.dataset.fmCh || '';
                    let sub = card.dataset.fmSub || '';
                    let grp = card.dataset.fmGrp || '';
                    chapCounts[ch] = (chapCounts[ch] || 0) + 1;
                    if(sub) subCounts[sub] = (subCounts[sub] || 0) + 1;
                    if(grp) grpCounts[grp] = (grpCounts[grp] || 0) + 1;
                }
            });
            list.querySelectorAll('.fm-chap-heading[data-fm-ch]').forEach(h => {
                let c = chapCounts[h.dataset.fmCh] || 0;
                h.style.display = (!qNorm || c > 0) ? '' : 'none';
                let lbl = h.querySelector('.fm-hd-cnt');
                if(lbl) lbl.textContent = qNorm ? `(${c})` : `(${h.dataset.fmOrigCnt || c})`;
            });
            list.querySelectorAll('.fm-subchap-heading[data-fm-sub]').forEach(h => {
                let c = subCounts[h.dataset.fmSub] || 0;
                h.style.display = (!qNorm || c > 0) ? '' : 'none';
                let lbl = h.querySelector('.fm-hd-cnt');
                if(lbl) lbl.textContent = qNorm ? `(${c})` : `(${h.dataset.fmOrigCnt || c})`;
            });
            list.querySelectorAll('.fm-group-heading[data-fm-grp]').forEach(h => {
                let c = grpCounts[h.dataset.fmGrp] || 0;
                h.style.display = (!qNorm || c > 0) ? '' : 'none';
            });
            let emptyEl = document.getElementById('fm-search-empty-card');
            if(emptyEl) emptyEl.style.display = (visCount === 0) ? '' : 'none';
            if(cnt) cnt.textContent = visCount + ' công thức';
            updateFmPickVisibleBtn();
        }
        function renderFormulaSheet() {
            let list = document.getElementById('fm-sheet-list');
            let cnt = document.getElementById('fm-sheet-count');
            let hideBtn = document.getElementById('fm-hide-all-btn');
            if(hideBtn) hideBtn.textContent = fmState.hideAll ? 'Hiện công thức' : 'Che công thức';
            let hideUnitsBtn = document.getElementById('fm-hide-units-btn');
            if(hideUnitsBtn) hideUnitsBtn.textContent = fmState.hideUnits ? 'Hiện đơn vị' : 'Che đơn vị';
            let detBtn = document.getElementById('fm-details-btn');
            if(detBtn) detBtn.textContent = fmState.showDetails ? 'Ẩn chi tiết' : 'Hiện chi tiết';
            if(!list) return;
            let qRaw = (fmState.searchQuery || '').trim();
            let qNorm = normalizeViText(qRaw);
            let qCompact = qNorm.replace(/\s+/g, '').replace(/²/g, '2').replace(/³/g, '3').replace(/\^/g, '');
            let baseIdxs = getFilteredFormulaIndices();
            if(!baseIdxs.length) {
                list.dataset.fmBaseSig = '';
                if(cnt) cnt.textContent = '0 công thức';
                let clearBtnHtml = (fmState.onlyWeak || fmState.onlyNeedReview || fmState.onlySelected || qRaw)
                    ? `<div style="margin-top:10px;"><button type="button" class="btn btn-secondary" style="padding:7px 14px; font-size:12.5px;" onclick="fmState.onlyWeak=false; fmState.onlyNeedReview=false; fmState.onlySelected=false; updateFmSearchQuery(''); renderFormulaChapterBar();">Hiện tất cả công thức</button></div>`
                    : '';
                list.innerHTML = `<div class="fm-card" style="grid-column:1/-1; text-align:center; padding:24px; color:var(--text-muted);">${fmState.onlyWeak || fmState.onlyNeedReview ? 'Đã hoàn thành toàn bộ công thức trong phạm vi đang lọc.' : 'Không tìm thấy công thức phù hợp.'}${clearBtnHtml}</div>`;
                return;
            }
            let lastChap = null, lastSubKey = null, lastGrpKey = null, html = '';
            let searching = !!qNorm;
            baseIdxs.forEach(idx => {
                let it = fmState.items[idx];
                let chKey = it.chapter || 'Chung';
                let isCollapsed = !searching && !!fmState.collapsedChaps[chKey];
                if(chKey !== lastChap) {
                    let chCount = baseIdxs.filter(i => (fmState.items[i].chapter || 'Chung') === chKey).length;
                    html += `<div class="fm-chap-heading" data-fm-ch="${escapeHtml(chKey)}" data-fm-orig-cnt="${chCount}" onclick="toggleFmChapterCollapse('${escapeHtml(chKey).replace(/'/g, "\\'")}')"><span>${escapeHtml(chKey)} <span class="fm-hd-cnt">(${chCount})</span></span><span style="font-size:11.5px; opacity:0.75;">${isCollapsed ? 'Mở rộng ▸' : 'Thu gọn ▾'}</span></div>`;
                    lastChap = chKey;
                    lastSubKey = null;
                    lastGrpKey = null;
                }
                if(isCollapsed) return;
                let subName = (it.subchapter || '').trim();
                let subKey = chKey + '::' + subName;
                let isSubCollapsed = !searching && subName && !!fmState.collapsedSubchaps[subKey];
                if(subName && subKey !== lastSubKey) {
                    let subCount = baseIdxs.filter(i => (fmState.items[i].chapter || 'Chung') === chKey && (fmState.items[i].subchapter || '').trim() === subName).length;
                    html += `<div class="fm-subchap-heading" data-fm-sub="${escapeHtml(subKey)}" data-fm-orig-cnt="${subCount}" onclick="toggleFmSubchapterCollapse('${escapeHtml(subKey).replace(/'/g, "\\'")}')"><span>↳ ${escapeHtml(subName)} <span class="fm-hd-cnt">(${subCount})</span></span><span style="font-size:11px; opacity:0.75;">${isSubCollapsed ? 'Mở ▸' : 'Thu gọn ▾'}</span></div>`;
                    lastSubKey = subKey;
                    lastGrpKey = null;
                }
                if(isSubCollapsed) return;
                let grpName = (it.group || '').trim();
                let grpKey = subKey + '::' + grpName;
                if(grpName && grpKey !== lastGrpKey) {
                    html += `<div class="fm-group-heading" data-fm-grp="${escapeHtml(grpKey)}"><span>${escapeHtml(grpName)}</span></div>`;
                    lastGrpKey = grpKey;
                }
                let isHid = fmState.hiddenMap[idx] !== undefined ? fmState.hiddenMap[idx] : fmState.hideAll;
                let st = getFmProgress(idx);
                let symRows = parseSymbolTable(it.dv);
                let tblHtml = symRows.length ? renderSymbolTableHtml(symRows, { hideUnits: fmState.hideUnits }) : '';
                let srHtml = (it.sr && it.sr.length) ? `<div class="fm-meta"><b>Suy ra:</b></div><div class="fm-sr-row">${it.sr.map(x => `<span class="fm-sr-chip">${x}</span>`).join('')}</div>` : '';
                let detHtml = fmState.showDetails ? `${tblHtml}${srHtml}${it.gt ? renderFormulaNoteHtml(it.gt) : ''}` : '';
                let isMastered = st === 'mastered';
                let isPicked = isFmItemSelected(idx);
                let mastBtn = `<button type="button" class="fm-card-action-btn${isMastered ? ' is-mastered' : ''}" onclick="toggleFmSheetMastered(${idx})" title="Đánh dấu Đã thuộc / Chưa thuộc">${isMastered ? '✓ Đã thuộc' : 'Đánh dấu thuộc'}</button>`;
                html += `<div class="fm-card${st === 'weak' ? ' is-weak' : ''}${isMastered ? ' is-mastered' : ''}${isPicked ? ' is-picked' : ''}" data-fm-card-idx="${idx}" data-fm-ch="${escapeHtml(chKey)}" data-fm-sub="${escapeHtml(subName ? subKey : '')}" data-fm-grp="${escapeHtml(grpName ? grpKey : '')}">
                    <div class="fm-card-title">
                        <label class="fm-pick-label" onclick="event.stopPropagation()" title="Tích chọn để ôn và kiểm tra riêng công thức này">
                            <input type="checkbox" class="fm-pick-cb" data-fm-pick-idx="${idx}" ${isPicked ? 'checked' : ''} onchange="toggleFmSelectItem(${idx}, this.checked, this)">
                            <span>${idx + 1}. ${escapeHtml(it.title)}${st === 'weak' ? ' <span style="font-size:11px; color:#f59e0b;">(Cần ôn)</span>' : ''}</span>
                        </label>
                        <span style="display:inline-flex; align-items:center; gap:6px; flex-shrink:0;">${mastBtn}<button type="button" class="fm-card-action-btn" data-fm-focus-key="card:${idx}:edit" onclick="openFormulaEditor(${idx})" title="Chỉnh sửa công thức">Sửa</button></span>
                    </div>
                    <div class="fm-eq-box${isHid ? ' is-hidden' : ''}" tabindex="0" data-fm-focus-key="card:${idx}:eq" onclick="toggleSingleFormulaHide(${idx}, this)"><div class="fm-eq-inner">${it.eq}</div></div>
                    ${detHtml}
                </div>`;
            });
            html += `<div id="fm-search-empty-card" class="fm-card" style="display:none; grid-column:1/-1; text-align:center; padding:24px; color:var(--text-muted);">Không tìm thấy công thức phù hợp.<div style="margin-top:10px;"><button type="button" class="btn btn-secondary" style="padding:7px 14px; font-size:12.5px;" onclick="updateFmSearchQuery('');">Xóa từ khóa tìm kiếm</button></div></div>`;
            list.innerHTML = html;
            list.dataset.fmBaseSig = getFmSheetBaseSig();
            if(searching) applyFmSearchFilterDom();
            else {
                if(cnt) cnt.textContent = baseIdxs.length + ' công thức';
                updateFmPickVisibleBtn();
            }
            typesetMath(list);
            if(window.XboxGamepad && typeof window.XboxGamepad.restoreFormulaFocus === 'function') window.XboxGamepad.restoreFormulaFocus();
        }
        function toggleFmSheetMastered(idx) {
            let cur = getFmProgress(idx);
            setFmProgress(idx, cur === 'mastered' ? undefined : 'mastered');
            saveFmProgress();
            renderFormulaChapterBar();
            renderFormulaSheet();
        }
        function toggleFmChapterCollapse(chKey) {
            fmState.collapsedChaps[chKey] = !fmState.collapsedChaps[chKey];
            renderFormulaSheet();
        }
        function toggleFmSubchapterCollapse(subKey) {
            fmState.collapsedSubchaps[subKey] = !fmState.collapsedSubchaps[subKey];
            renderFormulaSheet();
        }
        function toggleSingleFormulaHide(idx, el) {
            let cur = fmState.hiddenMap[idx] !== undefined ? fmState.hiddenMap[idx] : fmState.hideAll;
            let next = !cur;
            fmState.hiddenMap[idx] = next;
            if(el && el.classList) { el.classList.toggle('is-hidden', next); return; }
            renderFormulaSheet();
        }
        function toggleAllFormulaHide() { fmState.hideAll = !fmState.hideAll; fmState.hiddenMap = {}; renderFormulaSheet(); }
        function toggleFormulaUnitsHide() { fmState.hideUnits = !fmState.hideUnits; renderFormulaSheet(); }
        function toggleFormulaDetails() { fmState.showDetails = !fmState.showDetails; renderFormulaSheet(); }

        function getFmFlashcardIdxs() {
            let base = getFilteredFormulaIndices();
            if(Array.isArray(fmState.fcOrder)) {
                let allowed = new Set(base);
                let kept = fmState.fcOrder.filter(i => allowed.has(i));
                if(kept.length === base.length) return kept;
            }
            return base;
        }
        function shuffleFormulaFlashcards() {
            let arr = getFilteredFormulaIndices().slice();
            for(let i = arr.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
            fmState.fcOrder = arr;
            fmState.fcIdx = 0;
            fmState.fcFlipped = false;
            fmState.fcShowHint = false;
            fmState.fcDone = false;
            renderFormulaFlashcard();
            if(typeof showToast === 'function') showToast('Đã trộn ngẫu nhiên thứ tự thẻ ghi nhớ.');
        }
        function renderFormulaFlashcard() {
            let idxs = getFmFlashcardIdxs();
            let card = document.getElementById('fm-fc-card');
            let pEl = document.getElementById('fm-fc-progress');
            let mEl = document.getElementById('fm-fc-mastered-count');
            let ctrl = document.getElementById('fm-fc-controls');
            let mCount = fmState.items.filter((_, i) => getFmProgress(i) === 'mastered').length;
            if(mEl) mEl.textContent = `Đã thuộc: ${mCount} / ${fmState.items.length}`;
            if(!idxs.length) {
                if(pEl) pEl.textContent = '0 / 0';
                if(ctrl) ctrl.style.display = 'none';
                if(card) card.innerHTML = `<div class="fm-fc-name">Đã thuộc toàn bộ công thức trong mục này.</div>
                    <div class="fm-meta">Bạn có thể chuyển sang làm Trắc nghiệm hoặc mở lại toàn bộ danh sách.</div>
                    <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-top:8px;">
                        <button type="button" class="btn btn-secondary" data-fm-focus-key="fc:empty:all" onclick="event.stopPropagation(); fmState.onlyWeak=false; fmState.onlyNeedReview=false; fmState.onlySelected=false; fmState.fcDone=false; renderFormulaChapterBar(); renderFormulaFlashcard();">Hiện tất cả công thức</button>
                        <button type="button" class="btn" data-fm-focus-key="fc:empty:quiz" onclick="event.stopPropagation(); switchFormulaTab('quiz');">Bước 3: Làm Trắc nghiệm →</button>
                    </div>`;
                if(window.XboxGamepad && typeof window.XboxGamepad.restoreFormulaFocus === 'function') window.XboxGamepad.restoreFormulaFocus('fc:empty:all');
                return;
            }
            if(fmState.fcDone) {
                if(pEl) pEl.textContent = `Hoàn thành ${idxs.length} / ${idxs.length} thẻ`;
                if(ctrl) ctrl.style.display = 'none';
                if(card) card.innerHTML = `<div class="fm-fc-name">Bạn đã xem hết ${idxs.length} thẻ ghi nhớ!</div>
                    <div class="fm-meta">Tiến độ hiện tại: Đã thuộc ${mCount} / ${fmState.items.length} công thức.</div>
                    <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-top:10px;">
                        <button type="button" class="btn btn-secondary" data-fm-focus-key="fc:done:restart" onclick="event.stopPropagation(); fmState.fcDone=false; fmState.fcIdx=0; fmState.fcFlipped=false; renderFormulaFlashcard();">Ôn lại từ đầu</button>
                        <button type="button" class="btn" data-fm-focus-key="fc:done:quiz" onclick="event.stopPropagation(); switchFormulaTab('quiz');">Bước 3: Làm Trắc nghiệm →</button>
                    </div>`;
                if(window.XboxGamepad && typeof window.XboxGamepad.restoreFormulaFocus === 'function') window.XboxGamepad.restoreFormulaFocus('fc:done:restart');
                return;
            }
            if(ctrl) ctrl.style.display = 'flex';
            if(fmState.fcIdx >= idxs.length) fmState.fcIdx = 0;
            let origIdx = idxs[fmState.fcIdx];
            let it = fmState.items[origIdx];
            if(pEl) pEl.textContent = `Thẻ ${fmState.fcIdx + 1} / ${idxs.length} · ${it.chapter}${it.subchapter ? ' › ' + it.subchapter : ''}${it.group ? ' › ' + it.group : ''}`;
            if(!card) return;
            let st = getFmProgress(origIdx);
            let symRows = parseSymbolTable(it.dv);
            if(!fmState.fcFlipped) {
                let hintHtml = '';
                if(symRows.length) {
                    let hintBody = fmState.fcShowHint
                        ? `<div class="fm-meta" style="margin-top:8px;">${symRows.map(r => `${r.sym === '—' ? '' : formatSymToTex(r.sym) + ': '}${escapeHtml(r.name)}`).join(' · ')}</div>`
                        : '';
                    hintHtml = `<div style="margin-top:4px;"><button type="button" class="pop-pen-mini-btn" style="padding:4px 10px; font-size:12px;" onclick="event.stopPropagation(); fmState.fcShowHint=!fmState.fcShowHint; renderFormulaFlashcard();">${fmState.fcShowHint ? 'Ẩn gợi ý ký hiệu' : 'Gợi ý ký hiệu'}</button>${hintBody}</div>`;
                }
                card.innerHTML = `<div class="fm-fc-badge">${st === 'mastered' ? 'Đã thuộc · ' : (st === 'weak' ? 'Cần ôn · ' : '')}Mặt trước — Chạm/Nhấn vào thẻ để lật xem công thức</div>
                    <div class="fm-fc-name">${escapeHtml(it.title)}</div>
                    ${hintHtml}`;
            } else {
                let tblHtml = symRows.length ? `<div style="text-align:left; max-width:620px; width:100%; margin:0 auto;">${renderSymbolTableHtml(symRows)}</div>` : '';
                let srHtml = (it.sr && it.sr.length) ? `<div class="fm-sr-row" style="justify-content:center;">${it.sr.map(x => `<span class="fm-sr-chip">${x}</span>`).join('')}</div>` : '';
                card.innerHTML = `<div class="fm-fc-badge">Mặt sau — ${escapeHtml(it.title)} · Nhấn vào thẻ để lật lại</div>
                    <div class="fm-fc-eq">${it.eq}</div>
                    <div class="fm-fc-back-scroll">
                        ${tblHtml}
                        ${srHtml}
                        ${it.gt ? `<div style="max-width:620px; width:100%; margin:0 auto;">${renderFormulaNoteHtml(it.gt)}</div>` : ''}
                    </div>`;
            }
            if(!card.dataset.swipeBound) {
                card.dataset.swipeBound = '1';
                let sx = 0, sy = 0, ignoreSwipe = false;
                card.addEventListener('touchstart', ev => {
                    if(ev.touches.length === 1) {
                        sx = ev.touches[0].clientX; sy = ev.touches[0].clientY;
                        let scrollBox = ev.target && ev.target.closest ? ev.target.closest('.fm-fc-eq, .fm-sym-table-wrap') : null;
                        ignoreSwipe = !!(scrollBox && scrollBox.scrollWidth > scrollBox.clientWidth + 2);
                    }
                }, { passive: true });
                card.addEventListener('touchend', ev => {
                    if(ignoreSwipe || !ev.changedTouches.length || fmState.fcDone) return;
                    let dx = ev.changedTouches[0].clientX - sx, dy = ev.changedTouches[0].clientY - sy;
                    if(Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) stepFormulaCard(dx < 0 ? 1 : -1);
                }, { passive: true });
            }
            typesetMath(card);
        }
        function flipFormulaCard() { if(fmState.fcDone) return; fmState.fcFlipped = !fmState.fcFlipped; renderFormulaFlashcard(); }
        function stepFormulaCard(delta) {
            let idxs = getFmFlashcardIdxs();
            if(!idxs.length) return;
            if(delta > 0 && fmState.fcIdx + 1 >= idxs.length) {
                fmState.fcDone = true;
                fmState.fcFlipped = false;
                renderFormulaFlashcard();
                return;
            }
            fmState.fcDone = false;
            fmState.fcIdx = (fmState.fcIdx + delta + idxs.length) % idxs.length;
            fmState.fcFlipped = false;
            fmState.fcShowHint = false;
            renderFormulaFlashcard();
        }
        function markFormulaMastered(isOk) {
            let idxs = getFmFlashcardIdxs();
            if(!idxs.length || fmState.fcDone) return;
            let origIdx = idxs[fmState.fcIdx];
            setFmProgress(origIdx, isOk ? 'mastered' : 'weak');
            saveFmProgress();
            renderFormulaChapterBar();
            let nextIdxs = getFmFlashcardIdxs();
            if(!nextIdxs.length) {
                fmState.fcFlipped = false;
                renderFormulaFlashcard();
                return;
            }
            if((fmState.onlyWeak || fmState.onlyNeedReview) && isOk) {
                if(fmState.fcIdx >= nextIdxs.length) fmState.fcIdx = 0;
            } else if(fmState.fcIdx + 1 >= nextIdxs.length) {
                fmState.fcDone = true;
            } else {
                fmState.fcIdx++;
            }
            fmState.fcFlipped = false;
            fmState.fcShowHint = false;
            renderFormulaFlashcard();
        }

        function setFormulaQuizMode(mode) {
            fmState.quizMode = mode || 'mixed';
            document.querySelectorAll('#fm-quiz-mode-bar .fm-chip').forEach(b => b.classList.toggle('is-active', b.dataset.fmQmode === fmState.quizMode));
            startFormulaQuiz();
        }
        function buildFormulaUnitQuizQ(origIdx, it) {
            let rows = parseSymbolTable(it.dv).filter(r => r.unit && r.sym !== '—');
            if(!rows.length) return null;
            let pick = rows[Math.floor(Math.random() * rows.length)];
            let expectedNorm = normalizeUnit(pick.unit);
            let pool = FM_QUICK_UNITS.filter(u => normalizeUnit(u) !== expectedNorm);
            for(let i = pool.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
            let opts = [{ label: pick.unit, ok: true, isMath: false }, ...pool.slice(0, 3).map(u => ({ label: u, ok: false, isMath: false }))];
            for(let i = opts.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
            return { origIdx, prompt: `Đơn vị chuẩn của đại lượng "${pick.name}" (${pick.sym}) trong "${it.title}" là:`, subEq: '', opts };
        }
        function startFormulaQuiz(customIdxs) {
            let idxs = Array.isArray(customIdxs) ? customIdxs.slice() : getFilteredFormulaIndices();
            let allEqs = fmState.items.map(it => it.eq);
            let qList = [];
            idxs.forEach(origIdx => {
                let it = fmState.items[origIdx];
                if(!it) return;
                let qType = fmState.quizMode;
                if(qType === 'mixed') {
                    let poolT = ['forward'];
                    if(fmState.items.length >= 2) poolT.push('reverse');
                    if(it.sr && it.sr.length) poolT.push('derive');
                    if(parseSymbolTable(it.dv).some(r => r.unit && r.sym !== '—')) poolT.push('unit');
                    qType = poolT[Math.floor(Math.random() * poolT.length)];
                }
                if(qType === 'derive') {
                    if(!(it.sr && it.sr.length)) return;
                    let targetSr = it.sr[Math.floor(Math.random() * it.sr.length)];
                    let traps = generateFormulaDistractors(targetSr, [], allEqs);
                    let opts = [{ label: targetSr, ok: true, isMath: true }, ...traps.map(t => ({ label: t, ok: false, isMath: true }))];
                    for(let i = opts.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
                    qList.push({ origIdx, prompt: `Từ công thức "${it.title}", biểu thức chuyển vế (suy ra) đúng là:`, subEq: it.eq, opts });
                } else if(qType === 'unit') {
                    let uq = buildFormulaUnitQuizQ(origIdx, it);
                    if(uq) qList.push(uq);
                } else if(qType === 'reverse' && fmState.items.length >= 2) {
                    let otherTitles = fmState.items.filter((_, i) => i !== origIdx).map(x => x.title);
                    for(let i = otherTitles.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [otherTitles[i], otherTitles[j]] = [otherTitles[j], otherTitles[i]]; }
                    let opts = [{ label: it.title, ok: true, isMath: false }, ...otherTitles.slice(0, 3).map(t => ({ label: t, ok: false, isMath: false }))];
                    for(let i = opts.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
                    qList.push({ origIdx, prompt: `Biểu thức sau là công thức của đại lượng / định luật nào?`, subEq: it.eq, opts });
                } else {
                    let traps = generateFormulaDistractors(it.eq, it.traps, allEqs);
                    let opts = [{ label: it.eq, ok: true, isMath: true }, ...traps.map(t => ({ label: t, ok: false, isMath: true }))];
                    for(let i = opts.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
                    qList.push({ origIdx, prompt: `Chọn công thức đúng cho: ${it.title}`, subEq: '', opts });
                }
            });
            for(let i = qList.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [qList[i], qList[j]] = [qList[j], qList[i]]; }
            if(!Array.isArray(customIdxs) && fmState.sessionLimit > 0) qList = qList.slice(0, fmState.sessionLimit);
            fmState.quizList = qList;
            fmState.quizWrongIdxs = [];
            fmState.quizIdx = 0;
            fmState.quizScore = 0;
            fmState.quizAnswered = false;
            fmState.quizFilterSig = Array.isArray(customIdxs) ? '' : (fmState.chapterFilter + '|' + fmState.subchapterFilter + '|' + fmState.groupFilter + '|' + (fmState.onlyWeak ? '1' : '0') + '|' + (fmState.onlyNeedReview ? '1' : '0') + '|' + getFmSelectedSig() + '|' + (fmState.sessionLimit || 0) + '|' + fmState.quizMode);
            renderFormulaQuizQ();
        }
        function renderFormulaQuizQ() {
            let body = document.getElementById('fm-quiz-body');
            let pEl = document.getElementById('fm-quiz-progress');
            let sEl = document.getElementById('fm-quiz-score');
            if(!body) return;
            if(sEl) sEl.textContent = `Đúng: ${fmState.quizScore}`;
            if(!fmState.quizList.length) {
                if(pEl) pEl.textContent = '0 / 0';
                let msg = fmState.quizMode === 'derive'
                    ? 'Chương / bộ lọc hiện tại chưa có công thức suy ra (SR).'
                    : (fmState.quizMode === 'unit' ? 'Chương / bộ lọc hiện tại chưa có dữ liệu đơn vị chuẩn.' : 'Không có công thức nào trong bộ lọc hiện tại.');
                body.innerHTML = `<div style="text-align:center; padding:18px; color:var(--text-muted);">
                    <div>${msg}</div>
                    ${fmState.quizMode !== 'mixed' ? `<div style="margin-top:10px;"><button type="button" class="btn btn-secondary" onclick="setFormulaQuizMode('mixed')">Chuyển sang chế độ Tổng hợp</button></div>` : ''}
                </div>`;
                return;
            }
            if(fmState.quizIdx >= fmState.quizList.length) {
                if(pEl) pEl.textContent = 'Hoàn thành';
                let wrongUniq = Array.from(new Set(fmState.quizWrongIdxs || []));
                let retryWrongBtn = wrongUniq.length
                    ? `<button type="button" class="btn btn-pass" onclick="startFormulaQuiz(${JSON.stringify(wrongUniq)})">Ôn lại ${wrongUniq.length} câu vừa sai</button>`
                    : '';
                body.innerHTML = `<div style="text-align:center; padding:18px 8px;">
                    <div style="font-size:1.45rem; font-weight:800; margin-bottom:10px;">Kết quả: ${fmState.quizScore} / ${fmState.quizList.length} câu</div>
                    <div class="fm-meta" style="margin-bottom:14px;">${wrongUniq.length ? 'Các công thức trả lời sai đã được tự động đánh dấu <b>Cần ôn</b>.' : 'Bạn đã trả lời chính xác toàn bộ lượt này!'}</div>
                    <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">
                        ${retryWrongBtn}
                        <button type="button" class="btn btn-secondary" onclick="startFormulaQuiz()">Làm lại</button>
                        <button type="button" class="btn" onclick="switchFormulaTab('builder')">Bước 4: Tự điền công thức →</button>
                    </div>
                </div>`;
                return;
            }
            let q = fmState.quizList[fmState.quizIdx];
            fmState.quizAnswered = false;
            if(pEl) pEl.textContent = `Câu ${fmState.quizIdx + 1} / ${fmState.quizList.length}`;
            const abxyBadges = [
                '<span class="gp-btn-glyph gp-g-a gp-fm-abxy-badge">A</span>',
                '<span class="gp-btn-glyph gp-g-b gp-fm-abxy-badge">B</span>',
                '<span class="gp-btn-glyph gp-g-x gp-fm-abxy-badge">X</span>',
                '<span class="gp-btn-glyph gp-g-y gp-fm-abxy-badge">Y</span>'
            ];
            body.innerHTML = `<div style="font-size:1.05rem; font-weight:800; margin-bottom:10px;">${escapeHtml(q.prompt)}</div>
                ${q.subEq ? `<div class="fm-preview-box" style="margin-bottom:12px;">${q.subEq}</div>` : ''}
                ${q.opts.map((o, k) => `<button type="button" class="fm-quiz-opt" data-fm-focus-key="quiz:opt:${k}" data-fm-ok="${o.ok ? '1' : '0'}" onclick="answerFormulaQuiz(this, ${q.origIdx})"><b>${String.fromCharCode(65 + k)}.</b> <span>${o.isMath ? o.label : escapeHtml(o.label)}</span>${abxyBadges[k] || ''}</button>`).join('')}
                <div id="fm-quiz-fb" style="display:none; margin-top:10px;" class="fm-meta"></div>`;
            typesetMath(body);
            if(window.XboxGamepad && typeof window.XboxGamepad.restoreFormulaFocus === 'function') window.XboxGamepad.restoreFormulaFocus('quiz:opt:0');
        }
        function markFmQuizItemMastered(origIdx, btn) {
            setFmProgress(origIdx, 'mastered');
            saveFmProgress();
            renderFormulaChapterBar();
            if(btn) { btn.textContent = '✓ Đã đánh dấu thuộc'; btn.disabled = true; }
        }
        function answerFormulaQuiz(btn, origIdx) {
            if(fmState.quizAnswered) return;
            fmState.quizAnswered = true;
            let isOk = btn.dataset.fmOk === '1';
            if(isOk) {
                fmState.quizScore++;
                if(getFmProgress(origIdx) === 'weak') { setFmProgress(origIdx, undefined); saveFmProgress(); renderFormulaChapterBar(); }
            } else {
                fmState.quizWrongIdxs.push(origIdx);
                setFmProgress(origIdx, 'weak');
                saveFmProgress();
                renderFormulaChapterBar();
            }
            document.querySelectorAll('#fm-quiz-body .fm-quiz-opt').forEach(b => {
                b.disabled = true;
                if(b.dataset.fmOk === '1') b.classList.add('is-right');
            });
            if(!isOk) btn.classList.add('is-wrong');
            let sEl = document.getElementById('fm-quiz-score');
            if(sEl) sEl.textContent = `Đúng: ${fmState.quizScore}`;
            let qItem = fmState.items[origIdx];
            let fb = document.getElementById('fm-quiz-fb');
            if(fb) {
                let symRows = parseSymbolTable(qItem.dv);
                let tblHtml = symRows.length ? renderSymbolTableHtml(symRows) : '';
                let mastBtnHtml = (isOk && getFmProgress(origIdx) !== 'mastered')
                    ? `<button type="button" class="btn btn-secondary" style="padding:7px 12px; font-size:12.5px; color:#10b981; border-color:rgba(16,185,129,0.45);" onclick="markFmQuizItemMastered(${origIdx}, this)">✓ Đánh dấu Đã thuộc</button>`
                    : '';
                fb.style.display = 'block';
                fb.innerHTML = `<div style="margin-bottom:6px;"><b style="color:${isOk ? '#10b981' : '#ef4444'};">${isOk ? 'Chính xác.' : 'Chưa chính xác (đã chuyển vào mục Cần ôn).'}</b>${qItem.gt ? ' · ' + escapeHtml(qItem.gt) : ''}</div>
                    ${tblHtml}
                    <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                        <button type="button" id="fm-quiz-next-btn" data-fm-focus-key="quiz:next" class="btn" style="padding:7px 14px; font-size:13px;" onclick="fmState.quizIdx++; renderFormulaQuizQ();">${fmState.quizIdx + 1 >= fmState.quizList.length ? 'Xem kết quả' : 'Câu tiếp theo → (Enter)'}</button>
                        ${mastBtnHtml}
                    </div>`;
                typesetMath(fb);
                if(window.XboxGamepad && typeof window.XboxGamepad.restoreFormulaFocus === 'function') window.XboxGamepad.restoreFormulaFocus('quiz:next');
            }
        }

        // === FORMULA ACTIVE RECALL: TYPE-FROM-MEMORY (DEFAULT) & TOKEN BUILDER ===
        function replaceLatexFracs(s) {
            let res = s, guard = 0;
            while(res.includes('\\frac{') && guard++ < 10) {
                let idx = res.indexOf('\\frac{');
                let g1 = readBraceGroup(res, idx + 5);
                let g2 = g1 ? readBraceGroup(res, g1.end) : null;
                if(!g2) break;
                res = res.slice(0, idx) + '((' + g1.content + ')/(' + g2.content + '))' + res.slice(g2.end);
            }
            return res;
        }
        function replaceLatexSqrts(s) {
            let res = s, guard = 0;
            while(res.includes('\\sqrt{') && guard++ < 10) {
                let idx = res.indexOf('\\sqrt{');
                let g1 = readBraceGroup(res, idx + 5);
                if(!g1) break;
                res = res.slice(0, idx) + 'sqrt(' + g1.content + ')' + res.slice(g1.end);
            }
            return res;
        }
        function replaceSubParens(s) {
            let out = '', i = 0;
            while(i < s.length) {
                if(s[i] === '_' && s[i + 1] === '(') {
                    let g = readParenGroup(s, i + 1);
                    if(g) { out += '_' + g.content; i = g.end; continue; }
                }
                out += s[i++];
            }
            return out;
        }
        function canonicalizeFormulaRhs(raw, expectHasOmega) {
            let s = stripMathDelims(raw);
            if(s.includes('=')) s = s.slice(s.indexOf('=') + 1);
            s = replaceLatexFracs(s);
            s = replaceLatexSqrts(s);
            s = replaceSubParens(s);
            s = s.replace(/(\d),(\d)/g, '$1.$2')
                 .replace(/\\sqrt\[3\]\{([^}]+)\}/g, 'cbrt($1)')
                 .replace(/\\vec\{([^}]+)\}/g, '$1')
                 .replace(/\\text\{([^}]+)\}/g, '$1')
                 .replace(/\\left|\\right/g, '')
                 .replace(/\\lfloor/g, 'floor(').replace(/\\rfloor/g, ')')
                 .replace(/\\lceil/g, 'ceil(').replace(/\\rceil/g, ')')
                 .replace(/⌊/g, 'floor(').replace(/⌋/g, ')')
                 .replace(/⌈/g, 'ceil(').replace(/⌉/g, ')')
                 .replace(/\^\\circ|°/g, '')
                 .replace(/\\cdot|\\times|[·×*]/g, '*')
                 .replace(/\\Phi|Φ|\bPhi\b/g, 'capphi')
                 .replace(/\\Omega|Ω|\bOmega\b/g, 'capomega')
                 .replace(/\\Delta|Δ/g, 'delta')
                 .replace(/\\pi|π/g, 'pi')
                 .replace(/\\omega|ω/g, 'omega')
                 .replace(/\\alpha|α/g, 'alpha')
                 .replace(/\\varphi|\\phi|φ/g, 'phi')
                 .replace(/\\lambda|λ/g, 'lambda')
                 .replace(/\\theta|θ/g, 'theta')
                 .replace(/\\rho|ρ/g, 'rho')
                 .replace(/\\mu|μ/g, 'mu')
                 .replace(/\\eta|η/g, 'eta')
                 .replace(/\\varepsilon|\\epsilon|ε/g, 'eps')
                 .replace(/\\pm|±|\+-/g, '±')
                 .replace(/\\cos/g, 'cos').replace(/\\sin/g, 'sin').replace(/\\tan/g, 'tan')
                 .replace(/\\cot/g, 'cot').replace(/\\log/g, 'log').replace(/\\ln/g, 'ln')
                 .replace(/∛\(([^)]+)\)/g, 'cbrt($1)')
                 .replace(/∛([a-zA-Z0-9_/]+)/g, 'cbrt($1)')
                 .replace(/√\(([^)]+)\)/g, 'sqrt($1)')
                 .replace(/√([a-zA-Z0-9_/]+)/g, 'sqrt($1)')
                 .replace(/\|([^|]+)\|/g, 'abs($1)')
                 .replace(/²/g, '^2').replace(/³/g, '^3')
                 .replace(/₀/g, '_0').replace(/₁/g, '_1').replace(/₂/g, '_2').replace(/ₙ/g, '_n')
                 .replace(/÷/g, '/')
                 .replace(/\\max/g, 'max').replace(/\\min/g, 'min')
                 .replace(/_\{([^}]+)\}/g, '_$1')
                 .replace(/_([a-zA-Z0-9]+)/g, '_$1')
                 .replace(/\^\{([^}]+)\}/g, '^($1)')
                 .replace(/\s+/g, '');
            if(expectHasOmega && !/omega/i.test(s)) s = s.replace(/w/g, 'omega');
            s = s.replace(/\^\(([a-zA-Z0-9])\)/g, '^$1');
            return s.toLowerCase();
        }
        function tokenizeMathCanon(expr) {
            const FUNCS = ['floor', 'ceil', 'sqrt', 'cbrt', 'cos', 'sin', 'tan', 'cot', 'log', 'ln', 'abs'];
            const NAMED = ['capomega', 'capphi', 'omega', 'alpha', 'delta', 'lambda', 'theta', 'phi', 'rho', 'eps', 'eta', 'mu', 'pi'];
            let toks = [], i = 0;
            while(i < expr.length) {
                let ch = expr[i];
                if(/[+\-*/^()]/.test(ch)) { toks.push({ t: 'op', v: ch }); i++; continue; }
                if(/[0-9.]/.test(ch)) {
                    let j = i + 1;
                    while(j < expr.length && /[0-9.]/.test(expr[j])) j++;
                    toks.push({ t: 'num', v: parseFloat(expr.slice(i, j)) });
                    i = j; continue;
                }
                let matched = false;
                for(let f of FUNCS) {
                    if(expr.startsWith(f, i)) { toks.push({ t: 'fn', v: f }); i += f.length; matched = true; break; }
                }
                if(matched) continue;
                for(let n of NAMED) {
                    if(expr.startsWith(n, i)) {
                        let end = i + n.length;
                        if(expr[end] === '_') {
                            let sm = expr.slice(end + 1).match(/^(?:[0-9]+|[a-z]+)/);
                            if(sm) end += 1 + sm[0].length;
                        }
                        toks.push({ t: 'id', v: expr.slice(i, end) });
                        i = end; matched = true; break;
                    }
                }
                if(matched) continue;
                if(/[a-z]/.test(ch)) {
                    let j = i + 1;
                    if(expr[j] === '_') {
                        let sm = expr.slice(j + 1).match(/^(?:[0-9]+|[a-z]+)/);
                        if(sm) j += 1 + sm[0].length;
                    } else {
                        while(j < expr.length && /[0-9]/.test(expr[j])) j++;
                    }
                    toks.push({ t: 'id', v: expr.slice(i, j) });
                    i = j; continue;
                }
                return null;
            }
            return toks;
        }
        function evalMathCanon(expr, env) {
            let toks = tokenizeMathCanon(expr);
            if(!toks || !toks.length) return NaN;
            let pos = 0;
            function peek() { return toks[pos]; }
            function parseExpr() {
                let left = parseTerm();
                while(peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
                    let op = toks[pos++].v;
                    let right = parseTerm();
                    left = (op === '+') ? (left + right) : (left - right);
                }
                return left;
            }
            function isImplicitMulStart(tk) {
                return tk && (tk.t === 'num' || tk.t === 'id' || tk.t === 'fn' || (tk.t === 'op' && tk.v === '('));
            }
            function parseTerm() {
                let left = parseUnary();
                while(peek()) {
                    if(peek().t === 'op' && (peek().v === '*' || peek().v === '/')) {
                        let op = toks[pos++].v;
                        let right = parseUnary();
                        left = (op === '*') ? (left * right) : (left / right);
                    } else if(isImplicitMulStart(peek())) {
                        left = left * parseUnary();
                    } else break;
                }
                return left;
            }
            function parseUnary() {
                if(peek() && peek().t === 'op' && peek().v === '-') { pos++; return -parseUnary(); }
                if(peek() && peek().t === 'op' && peek().v === '+') { pos++; return parseUnary(); }
                return parsePow();
            }
            function parsePow() {
                let base = parsePrimary();
                if(peek() && peek().t === 'op' && peek().v === '^') {
                    pos++;
                    let exp = parseUnary();
                    return Math.pow(base, exp);
                }
                return base;
            }
            function parsePrimary() {
                let tk = peek();
                if(!tk) return NaN;
                if(tk.t === 'num') { pos++; return tk.v; }
                if(tk.t === 'id') { pos++; return tk.v === 'pi' ? Math.PI : (env[tk.v] ?? NaN); }
                if(tk.t === 'fn') {
                    pos++;
                    let fnExp = null;
                    if(peek() && peek().t === 'op' && peek().v === '^') {
                        pos++;
                        fnExp = parseUnary();
                    }
                    let arg = (peek() && peek().t === 'op' && peek().v === '(') ? parsePrimary() : parsePow();
                    let val = NaN;
                    if(tk.v === 'sqrt') val = Math.sqrt(arg);
                    else if(tk.v === 'cbrt') val = Math.cbrt(arg);
                    else if(tk.v === 'sin') val = Math.sin(arg);
                    else if(tk.v === 'cos') val = Math.cos(arg);
                    else if(tk.v === 'tan') val = Math.tan(arg);
                    else if(tk.v === 'cot') val = 1 / Math.tan(arg);
                    else if(tk.v === 'log') val = Math.log10(arg);
                    else if(tk.v === 'ln') val = Math.log(arg);
                    else if(tk.v === 'abs') val = Math.abs(arg);
                    else if(tk.v === 'floor') val = Math.floor(arg);
                    else if(tk.v === 'ceil') val = Math.ceil(arg);
                    return fnExp !== null ? Math.pow(val, fnExp) : val;
                }
                if(tk.t === 'op' && tk.v === '(') {
                    pos++;
                    let val = parseExpr();
                    if(peek() && peek().t === 'op' && peek().v === ')') pos++;
                    return val;
                }
                return NaN;
            }
            let out = parseExpr();
            return pos === toks.length ? out : NaN;
        }
        function isFormulaNumericEquiv(uCanon, eCanon) {
            let uHasPm = uCanon.includes('±'), eHasPm = eCanon.includes('±');
            if(uHasPm !== eHasPm) return false;
            let pairs = uHasPm
                ? [[uCanon.replace(/±/g, '+'), eCanon.replace(/±/g, '+')], [uCanon.replace(/±/g, '-'), eCanon.replace(/±/g, '-')]]
                : [[uCanon, eCanon]];
            const seeds = [
                { a:3.73, b:2.41, c:3.17, d:1.37, e:2.83, f:1.91, g:2.29, h:3.53, i:1.61, j:2.11, k:2.71, l:1.49, m:3.07, n:4.19, o:1.81, p:2.63, q:1.57, r:2.93, s:1.43, t:3.31, u:2.03, v:2.57, w:1.67, x:1.33, y:1.97, z:3.11, u_1:2.19, v_0:1.53, omega:2.47, alpha:0.61, alpha_0:0.93, delta:3.79, phi:0.83, lambda:1.79, theta:0.53, rho:2.23, mu:1.31, eta:0.71, eps:1.23 },
                { a:2.91, b:1.53, c:1.87, d:3.23, e:1.63, f:2.77, g:1.41, h:2.09, i:3.13, j:1.73, k:1.93, l:2.67, m:1.83, n:2.89, o:3.41, p:1.51, q:2.39, r:1.77, s:2.81, t:1.69, u:3.19, v:1.47, w:2.53, x:1.19, y:2.61, z:1.39, u_1:1.71, v_0:2.87, omega:1.63, alpha:0.47, alpha_0:0.97, delta:2.17, phi:0.43, lambda:2.59, theta:0.89, rho:1.47, mu:2.13, eta:0.47, eps:2.37 },
                { a:4.31, b:3.29, c:2.51, d:2.13, e:3.47, f:1.43, g:2.97, h:1.77, i:2.27, j:3.03, k:3.43, l:1.99, m:2.21, n:5.03, o:2.17, p:3.13, q:1.93, r:3.37, s:2.49, t:2.07, u:1.69, v:3.23, w:2.11, x:2.41, y:1.59, z:2.73, u_1:3.09, v_0:1.91, omega:3.11, alpha:0.37, alpha_0:0.79, delta:4.61, phi:1.13, lambda:3.27, theta:0.67, rho:3.01, mu:1.89, eta:0.83, eps:1.73 },
                { a:5.17, b:2.07, c:3.89, d:1.61, e:2.19, f:3.11, g:1.83, h:2.67, i:1.29, j:2.97, k:1.57, l:3.13, m:2.59, n:3.71, o:1.49, p:2.27, q:3.01, r:1.73, s:2.41, t:1.93, u:2.79, v:1.83, w:1.41, x:1.91, y:2.23, z:1.67, u_1:2.43, v_0:1.31, omega:2.03, alpha:0.51, alpha_0:1.07, delta:2.83, phi:0.61, lambda:1.53, theta:0.41, rho:1.79, mu:2.63, eta:0.59, eps:1.97 },
                { a:1.73, b:2.41, c:3.17, d:1.37, e:2.83, f:1.91, g:2.29, h:3.53, i:1.61, j:2.11, k:2.71, l:1.49, m:3.07, n:4.19, o:1.81, p:2.63, q:1.57, r:2.93, s:1.43, t:3.31, u:2.03, v:2.57, w:1.67, x:2.33, y:1.97, z:3.11, u_1:2.19, v_0:1.53, omega:2.47, alpha:0.61, alpha_0:0.89, delta:3.79, phi:0.83, lambda:1.79, theta:0.53, rho:2.23, mu:1.31, eta:0.71, eps:1.23 }
            ];
            for(let [ux, ex] of pairs) {
                let uToks = tokenizeMathCanon(ux), eToks = tokenizeMathCanon(ex);
                if(!uToks || !eToks) return false;
                let extraIds = new Set([...uToks, ...eToks].filter(t => t.t === 'id' && t.v !== 'pi').map(t => t.v));
                let matchedFinite = 0;
                for(let si = 0; si < seeds.length; si++) {
                    let env = Object.assign({}, seeds[si]);
                    let extraIdx = 1;
                    extraIds.forEach(id => { if(env[id] === undefined) env[id] = 1.37 + (extraIdx++ * 0.43) + si * 0.71; });
                    let uv = evalMathCanon(ux, env), ev = evalMathCanon(ex, env);
                    if(!isFinite(uv) && !isFinite(ev)) continue;
                    if(!isFinite(uv) || !isFinite(ev)) return false;
                    let diff = Math.abs(uv - ev);
                    let tol = Math.max(1e-5, Math.abs(ev) * 1e-5);
                    if(diff > tol) return false;
                    matchedFinite++;
                }
                if(matchedFinite < 3) return false;
            }
            return true;
        }
        function isFormulaRhsMatch(userRaw, expectedRhsTex, expectedLhsTex) {
            if(!String(userRaw || '').trim()) return false;
            let rawStr = stripMathDelims(userRaw);
            if(expectedLhsTex && rawStr.includes('=')) {
                let uLhs = rawStr.slice(0, rawStr.indexOf('=')).trim();
                let lhsHasOmega = /\\omega|ω/i.test(expectedLhsTex);
                let ulCanon = canonicalizeFormulaRhs('=' + uLhs, lhsHasOmega);
                let elCanon = canonicalizeFormulaRhs('=' + expectedLhsTex, lhsHasOmega);
                let ul = ulCanon.replace(/\*/g, ''), el = elCanon.replace(/\*/g, '');
                if(ul && el && ul !== el && !isFormulaNumericEquiv(ulCanon, elCanon)) return false;
            }
            let hasOmega = /\\omega|ω/i.test(expectedRhsTex);
            let u = canonicalizeFormulaRhs(userRaw, hasOmega);
            let e = canonicalizeFormulaRhs(expectedRhsTex, hasOmega);
            if(!u) return false;
            let uToks = tokenizeMathCanon(u), eToks = tokenizeMathCanon(e);
            if(uToks && eToks && uToks.length === eToks.length && uToks.every((tk, idx) => tk.t === eToks[idx].t && tk.v === eToks[idx].v)) return true;
            if(isFormulaNumericEquiv(u, e)) return true;
            return false;
        }
        function readParenGroup(str, startIdx) {
            if(str[startIdx] !== '(') return null;
            let depth = 0;
            for(let i = startIdx; i < str.length; i++) {
                if(str[i] === '(') depth++;
                else if(str[i] === ')') {
                    depth--;
                    if(depth === 0) return { content: str.slice(startIdx + 1, i), end: i + 1 };
                }
            }
            return null;
        }
        function formatNaturalToPreviewTex(raw) {
            let s = stripMathDelims(raw);
            if(!s) return '';
            s = s.replace(/²/g, '^2').replace(/³/g, '^3')
                 .replace(/₀/g, '_0').replace(/₁/g, '_1').replace(/₂/g, '_2').replace(/ₙ/g, '_n')
                 .replace(/_max\b/gi, '_{\\max}').replace(/_min\b/gi, '_{\\min}');
            s = s.replace(/∛([a-zA-Z0-9πωαφΔλθρμηεΦΩ](?:_[a-zA-Z0-9]+)?)/g, '∛($1)')
                 .replace(/√([a-zA-Z0-9πωαφΔλθρμηεΦΩ](?:_[a-zA-Z0-9]+)?)/g, '√($1)');
            function readAtomBackward(str) {
                let end = str.length;
                while(end > 0 && str[end - 1] === ' ') end--;
                let i = end;
                while(i > 0) {
                    let ch = str[i - 1];
                    if(ch === '}') {
                        let depth = 0, j = i - 1;
                        while(j >= 0) {
                            if(str[j] === '}') depth++;
                            else if(str[j] === '{') { depth--; if(depth === 0) break; }
                            j--;
                        }
                        if(j < 0) break;
                        i = j;
                        if(i > 0 && (str[i - 1] === '^' || str[i - 1] === '_')) { i--; continue; }
                        let cmdM = str.slice(0, i).match(/(\\(?:sqrt(?:\[\d+\])?|frac|vec|text))$/);
                        if(cmdM) { i -= cmdM[1].length; continue; }
                        continue;
                    }
                    if(/[a-zA-Z0-9\\πωαφΔλθρμηεΦΩ_^]/.test(ch)) { i--; continue; }
                    break;
                }
                let atom = str.slice(i, end);
                return atom ? { atom, start: i } : null;
            }
            function readAtomForward(str, start) {
                let i = start;
                while(i < str.length && str[i] === ' ') i++;
                let begin = i;
                while(i < str.length) {
                    if(str[i] === '\\') {
                        let m = str.slice(i).match(/^\\[a-zA-Z]+/);
                        if(m) {
                            i += m[0].length;
                            if(m[0] === '\\sqrt' && str[i] === '[') {
                                let eb = str.indexOf(']', i);
                                if(eb > i) i = eb + 1;
                            }
                            if(str[i] === '{') { let g = readBraceGroup(str, i); if(g) i = g.end; }
                            if(m[0] === '\\frac' && str[i] === '{') { let g2 = readBraceGroup(str, i); if(g2) i = g2.end; }
                            continue;
                        }
                    }
                    if(str[i] === '{') {
                        let g = readBraceGroup(str, i);
                        if(g) { i = g.end; continue; }
                    }
                    if(/[a-zA-Z0-9πωαφΔλθρμηεΦΩ_^]/.test(str[i])) { i++; continue; }
                    break;
                }
                let atom = str.slice(begin, i);
                return atom ? { atom, end: i } : null;
            }
            function convertGroups(str, depth) {
                if(depth > 6) return str;
                let out = '', i = 0;
                while(i < str.length) {
                    if(str[i] === '⌊') {
                        let eIdx = str.indexOf('⌋', i + 1);
                        if(eIdx > i) { let inner = convertGroups(str.slice(i + 1, eIdx).trim(), depth + 1); out += '\\left\\lfloor ' + (inner || '\\square') + ' \\right\\rfloor'; i = eIdx + 1; continue; }
                    }
                    if(str[i] === '⌈') {
                        let eIdx = str.indexOf('⌉', i + 1);
                        if(eIdx > i) { let inner = convertGroups(str.slice(i + 1, eIdx).trim(), depth + 1); out += '\\left\\lceil ' + (inner || '\\square') + ' \\right\\rceil'; i = eIdx + 1; continue; }
                    }
                    if(/^floor\(/i.test(str.slice(i))) {
                        let g = readParenGroup(str, i + 5);
                        if(g) { let inner = convertGroups(g.content.trim(), depth + 1); out += '\\left\\lfloor ' + (inner || '\\square') + ' \\right\\rfloor'; i = g.end; continue; }
                    }
                    if(/^ceil\(/i.test(str.slice(i))) {
                        let g = readParenGroup(str, i + 4);
                        if(g) { let inner = convertGroups(g.content.trim(), depth + 1); out += '\\left\\lceil ' + (inner || '\\square') + ' \\right\\rceil'; i = g.end; continue; }
                    }
                    if(str.startsWith('∛(', i)) {
                        let g = readParenGroup(str, i + 1);
                        if(g) { let inner = convertGroups(g.content.trim(), depth + 1); out += '\\sqrt[3]{' + (inner || '\\square') + '}'; i = g.end; continue; }
                    }
                    if(str.startsWith('√(', i)) {
                        let g = readParenGroup(str, i + 1);
                        if(g) { let inner = convertGroups(g.content.trim(), depth + 1); out += '\\sqrt{' + (inner || '\\square') + '}'; i = g.end; continue; }
                    }
                    if(/^sqrt\(/i.test(str.slice(i))) {
                        let g = readParenGroup(str, i + 4);
                        if(g) { let inner = convertGroups(g.content.trim(), depth + 1); out += '\\sqrt{' + (inner || '\\square') + '}'; i = g.end; continue; }
                    }
                    if(str.startsWith('^(', i)) {
                        let g = readParenGroup(str, i + 1);
                        if(g) { let inner = convertGroups(g.content.trim(), depth + 1); out += '^{' + (inner || '\\square') + '}'; i = g.end; continue; }
                    }
                    if(str.startsWith('_(', i)) {
                        let g = readParenGroup(str, i + 1);
                        if(g) { let inner = convertGroups(g.content.trim(), depth + 1); out += '_{' + (inner || '\\square') + '}'; i = g.end; continue; }
                    }
                    if(str[i] === '(') {
                        let g1 = readParenGroup(str, i);
                        if(g1) {
                            let sp = g1.end;
                            while(sp < str.length && str[sp] === ' ') sp++;
                            if(str[sp] === '/') {
                                let sp2 = sp + 1;
                                while(sp2 < str.length && str[sp2] === ' ') sp2++;
                                if(str[sp2] === '(') {
                                    let g2 = readParenGroup(str, sp2);
                                    if(g2) {
                                        let num = convertGroups(g1.content.trim(), depth + 1) || '\\square';
                                        let den = convertGroups(g2.content.trim(), depth + 1) || '\\square';
                                        out += '\\frac{' + num + '}{' + den + '}';
                                        i = g2.end; continue;
                                    }
                                } else {
                                    let rest = convertGroups(str.slice(sp2), depth + 1);
                                    let mDen = readAtomForward(rest, 0);
                                    if(mDen) {
                                        let num = convertGroups(g1.content.trim(), depth + 1) || '\\square';
                                        out += '\\frac{' + num + '}{' + mDen.atom + '}' + rest.slice(mDen.end);
                                        return out;
                                    }
                                }
                            }
                        }
                    }
                    if(str[i] === '/') {
                        let sp2 = i + 1;
                        while(sp2 < str.length && str[sp2] === ' ') sp2++;
                        if(str[sp2] === '(') {
                            let g2 = readParenGroup(str, sp2);
                            let prev = readAtomBackward(out);
                            if(g2 && prev) {
                                out = out.slice(0, prev.start) + '\\frac{' + prev.atom + '}{' + (convertGroups(g2.content.trim(), depth + 1) || '\\square') + '}';
                                i = g2.end; continue;
                            }
                        }
                    }
                    out += str[i++];
                }
                return out;
            }
            s = convertGroups(s, 0);
            // Leading numeric fraction before variables: 1/2mv^2 -> \frac{1}{2}mv^2
            s = s.replace(/(^|[=+\-(\s])(\d+)\s*\/\s*(\d+)([a-zA-Z\\πωαφΔλθρμηεΦΩ])/g, '$1\\frac{$2}{$3}$4');
            // Convert remaining atom / atom fractions with balanced braces
            let fracGuard = 0;
            while(s.includes('/') && fracGuard++ < 12) {
                let slashIdx = s.indexOf('/');
                let left = readAtomBackward(s.slice(0, slashIdx));
                let right = readAtomForward(s, slashIdx + 1);
                if(!left || !right) break;
                s = s.slice(0, left.start) + '\\frac{' + left.atom + '}{' + right.atom + '}' + s.slice(right.end);
            }
            s = s.replace(/(?<!\\)\b(sin|cos|tan|cot|log|ln)\b/gi, m => '\\' + m.toLowerCase());
            s = s.replace(/π/g, '\\pi ').replace(/ω/g, '\\omega ').replace(/α/g, '\\alpha ')
                 .replace(/φ/g, '\\varphi ').replace(/Δ/g, '\\Delta ').replace(/λ/g, '\\lambda ')
                 .replace(/θ/g, '\\theta ').replace(/ρ/g, '\\rho ').replace(/μ/g, '\\mu ')
                 .replace(/η/g, '\\eta ').replace(/ε/g, '\\varepsilon ').replace(/Φ/g, '\\Phi ')
                 .replace(/Ω/g, '\\Omega ').replace(/±|\+-/g, '\\pm ').replace(/·|\*/g, ' \\cdot ')
                 .replace(/×/g, ' \\times ').replace(/÷/g, ' \\div ').replace(/°/g, '^\\circ ')
                 .replace(/∞/g, '\\infty ').replace(/→/g, '\\to ').replace(/≈/g, '\\approx ')
                 .replace(/≤/g, '\\le ').replace(/≥/g, '\\ge ').replace(/≠/g, '\\ne ')
                 .replace(/Σ/g, '\\sum ');
            return s.trim();
        }
        function setFormulaBuilderMode(mode) {
            fmState.bldMode = (mode === 'tokens') ? 'tokens' : 'type';
            document.querySelectorAll('#fm-bld-mode-bar .fm-chip').forEach(b => b.classList.toggle('is-active', b.dataset.fmBmode === fmState.bldMode));
            startFormulaBuilder();
        }
        function startFormulaBuilder(customIdxs) {
            let baseIdxs = Array.isArray(customIdxs) ? customIdxs.slice() : getFilteredFormulaIndices();
            let idxs = baseIdxs.filter(i => fmState.items[i] && stripMathDelims(fmState.items[i].eq).includes('='));
            let skippedCount = baseIdxs.length - idxs.length;
            let skipEl = document.getElementById('fm-bld-skip-note');
            if(skipEl) {
                skipEl.style.display = skippedCount > 0 ? 'block' : 'none';
                skipEl.textContent = skippedCount > 0 ? `Lưu ý: Đã bỏ qua ${skippedCount} biểu thức không chứa dấu "=" trong phần Tự điền.` : '';
            }
            for(let i = idxs.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [idxs[i], idxs[j]] = [idxs[j], idxs[i]]; }
            if(!Array.isArray(customIdxs) && fmState.sessionLimit > 0) idxs = idxs.slice(0, fmState.sessionLimit);
            fmState.bldOrder = idxs;
            fmState.bldWrongIdxs = [];
            fmState.bldIdx = 0;
            fmState.bldScore = 0;
            fmState.bldAnswered = false;
            fmState.bldFilterSig = Array.isArray(customIdxs) ? '' : (fmState.chapterFilter + '|' + fmState.subchapterFilter + '|' + fmState.groupFilter + '|' + (fmState.onlyWeak ? '1' : '0') + '|' + (fmState.onlyNeedReview ? '1' : '0') + '|' + getFmSelectedSig() + '|' + (fmState.sessionLimit || 0) + '|' + fmState.bldMode);
            setupFormulaBuilderQ();
        }
        function setupFormulaBuilderQ() {
            let body = document.getElementById('fm-bld-body');
            let pEl = document.getElementById('fm-bld-progress');
            let sEl = document.getElementById('fm-bld-score');
            let allUnitCb = document.getElementById('fm-check-all-units-cb');
            if(sEl) sEl.textContent = `Đúng: ${fmState.bldScore}`;
            if(!body) return;
            if(!fmState.bldOrder.length) {
                fmState.bldAnswered = false;
                if(allUnitCb) allUnitCb.disabled = false;
                if(pEl) pEl.textContent = '0 / 0';
                body.innerHTML = `<div style="text-align:center; padding:18px; color:var(--text-muted);">Không có công thức phù hợp trong bộ lọc hiện tại.</div>`;
                return;
            }
            if(fmState.bldIdx >= fmState.bldOrder.length) {
                fmState.bldAnswered = false;
                if(allUnitCb) allUnitCb.disabled = false;
                if(pEl) pEl.textContent = 'Hoàn thành';
                let wrongUniq = Array.from(new Set(fmState.bldWrongIdxs || []));
                let retryWrongBtn = wrongUniq.length
                    ? `<button type="button" class="btn btn-pass" onclick="startFormulaBuilder(${JSON.stringify(wrongUniq)})">Ôn lại ${wrongUniq.length} câu vừa sai</button>`
                    : '';
                body.innerHTML = `<div style="text-align:center; padding:18px 8px;">
                    <div style="font-size:1.45rem; font-weight:800; margin-bottom:10px;">Kết quả: ${fmState.bldScore} / ${fmState.bldOrder.length} công thức</div>
                    <div class="fm-meta" style="margin-bottom:14px;">${wrongUniq.length ? 'Các công thức đúng đã được đánh dấu <b>Đã thuộc</b>; các câu sai được chuyển vào mục <b>Cần ôn</b>.' : 'Xuất sắc! Toàn bộ công thức đã được đánh dấu <b>Đã thuộc</b>.'}</div>
                    <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">
                        ${retryWrongBtn}
                        <button type="button" class="btn btn-secondary" onclick="startFormulaBuilder()">Luyện tập lại</button>
                        <button type="button" class="btn" onclick="switchFormulaTab('sheet')">Quay lại Bảng tra cứu</button>
                    </div>
                </div>`;
                return;
            }
            let origIdx = fmState.bldOrder[fmState.bldIdx];
            let it = fmState.items[origIdx];
            let core = stripMathDelims(it.eq);
            let eqPos = core.indexOf('=');
            let lhs = core.slice(0, eqPos).trim();
            let rhs = core.slice(eqPos + 1).trim();
            let expected = splitRhsTokens(rhs);
            let extras = makeTokenDistractors(expected);
            let bank = [...expected, ...extras].map((t, id) => ({ id, tex: t }));
            for(let i = bank.length - 1; i > 0; i--) { let j = Math.floor(Math.random() * (i + 1)); [bank[i], bank[j]] = [bank[j], bank[i]]; }
            let symRows = parseSymbolTable(it.dv);
            let mainUnit = getFormulaMainUnit(it);
            fmState.bldCur = { origIdx, it, lhs, rhs, expected, bank, symRows, mainUnit, userVal: '', userUnit: '', varUnits: {}, eqOk: false, unitOk: false };
            fmState.bldPicked = [];
            fmState.bldAnswered = false;
            fmState.bldShowTable = false;
            fmState.lastCursorPos = 0;
            fmState.lastFocusedVarIdx = -1;
            if(pEl) pEl.textContent = `Câu ${fmState.bldIdx + 1} / ${fmState.bldOrder.length}`;
            renderFormulaBuilderQ();
        }
        function renderFmUnitSection(cur) {
            let hasVarUnits = fmState.checkAllVarUnits && cur.symRows && cur.symRows.some(r => !!r.unit);
            if(!cur.mainUnit && !hasVarUnits) return '';
            let boxCls = fmState.bldAnswered ? (cur.unitOk ? ' is-right' : ' is-wrong') : '';
            let quickBtns = !fmState.bldAnswered ? `<div class="fm-unit-quick-row">${FM_QUICK_UNITS.map(u => `<button type="button" class="fm-sym-btn" style="padding:3px 8px; font-size:11.5px;" onmousedown="event.preventDefault()" onclick="setFmQuickUnit('${u}')">${u}</button>`).join('')}</div>` : '';
            if(hasVarUnits) {
                return `<div class="fm-unit-box${boxCls}">
                    <div style="font-size:12.5px; font-weight:800; color:var(--text-color);">Bắt buộc — Điền đơn vị chuẩn cho từng đại lượng:</div>
                    ${renderSymbolTableHtml(cur.symRows, { mode: 'input', values: cur.varUnits, results: cur.varUnitResults, disabled: fmState.bldAnswered })}
                    ${quickBtns}
                </div>`;
            }
            return `<div class="fm-unit-box${boxCls}">
                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                    <label for="fm-unit-inp" style="font-size:13px; font-weight:800; color:var(--text-color);">Bắt buộc — Đơn vị chuẩn của $${escapeHtml(cur.lhs)}$:</label>
                    <input type="text" id="fm-unit-inp" class="fm-unit-inp" value="${escapeHtml(cur.userUnit || '')}" ${fmState.bldAnswered ? 'disabled' : ''} placeholder="VD: J, N, s, rad/s..." autocomplete="off" oninput="if(fmState.bldCur) fmState.bldCur.userUnit = this.value;" onkeydown="if(event.key==='Enter'){event.preventDefault(); if(fmState.bldAnswered){fmState.bldIdx++; setupFormulaBuilderQ();} else if(fmState.bldMode==='type') checkFmTypeAnswer(); else checkFmBuilder();}">
                </div>
                ${quickBtns}
            </div>`;
        }
        function toggleFmCheckAllUnits(forceVal) {
            if(typeof fmState === 'undefined') return;
            fmState.checkAllVarUnits = (typeof forceVal === 'boolean') ? forceVal : !fmState.checkAllVarUnits;
            let cb = document.getElementById('fm-check-all-units-cb');
            if(cb) cb.checked = !!fmState.checkAllVarUnits;
            if(typeof renderFormulaBuilderQ === 'function') renderFormulaBuilderQ();
            if(typeof showToast === 'function') showToast(fmState.checkAllVarUnits ? 'Đã bật kiểm tra đơn vị từng đại lượng.' : 'Đã tắt kiểm tra đơn vị từng đại lượng.');
        }
        function setFmQuickUnit(u) {
            if(!fmState.bldCur || fmState.bldAnswered) return;
            if(fmState.checkAllVarUnits) {
                let targetEl = null;
                let ae = document.activeElement;
                if(ae && ae.classList && ae.classList.contains('fm-var-unit-inp') && !ae.disabled) {
                    targetEl = ae;
                } else if(fmState.lastFocusedVarIdx >= 0) {
                    targetEl = document.querySelector(`#fm-bld-body .fm-var-unit-inp[data-fm-var-idx="${fmState.lastFocusedVarIdx}"]:not(:disabled)`);
                }
                if(!targetEl) {
                    targetEl = Array.from(document.querySelectorAll('#fm-bld-body .fm-var-unit-inp:not(:disabled)')).find(el => !el.value.trim());
                }
                if(targetEl) {
                    targetEl.value = u;
                    let vi = parseInt(targetEl.dataset.fmVarIdx, 10);
                    fmState.bldCur.varUnits[vi] = u;
                    fmState.lastFocusedVarIdx = vi;
                    if(!isFormula10ftActive()) targetEl.focus();
                }
                return;
            }
            let inp = document.getElementById('fm-unit-inp');
            if(inp && !inp.disabled) { inp.value = u; fmState.bldCur.userUnit = u; if(!isFormula10ftActive()) inp.focus(); }
        }
        function evaluateFmUnits(cur) {
            let hasVarUnits = fmState.checkAllVarUnits && cur.symRows && cur.symRows.some(r => !!r.unit);
            if(hasVarUnits) {
                let results = {}, allOk = true;
                cur.symRows.forEach((r, ri) => {
                    if(!r.unit) return;
                    let ok = isUnitMatch((cur.varUnits && cur.varUnits[ri]) || '', r.unit);
                    results[ri] = ok;
                    if(!ok) allOk = false;
                });
                cur.varUnitResults = results;
                return { required: true, ok: allOk, expectedText: 'xem bảng đơn vị chuẩn' };
            }
            if(!cur.mainUnit) return { required: false, ok: true, expectedText: '' };
            let inp = document.getElementById('fm-unit-inp');
            let val = inp ? inp.value.trim() : (cur.userUnit || '').trim();
            cur.userUnit = val;
            return { required: true, ok: isUnitMatch(val, cur.mainUnit), expectedText: cur.mainUnit };
        }
        function renderFmVerdictHtml(cur) {
            if(!fmState.bldAnswered) return '';
            let eqLine = `<span style="color:${cur.eqOk ? '#10b981' : '#ef4444'}; font-weight:800;">Biểu thức: ${cur.eqOk ? 'Đúng' : 'Chưa đúng'}</span>`;
            let unitLine = cur.unitRequired
                ? ` · <span style="color:${cur.unitOk ? '#10b981' : '#ef4444'}; font-weight:800;">Đơn vị: ${cur.unitOk ? 'Đúng' : 'Chưa đúng (chuẩn: ' + escapeHtml(cur.unitExpected) + ')'}</span>`
                : '';
            let overall = cur.wasRight
                ? `<b style="color:#10b981;">Đạt yêu cầu.</b>`
                : `<b style="color:#ef4444;">Chưa đạt (phải đúng cả biểu thức và đơn vị — đã chuyển vào mục Chưa thuộc).</b>`;
            let tblHtml = (!fmState.checkAllVarUnits && cur.symRows && cur.symRows.length) ? renderSymbolTableHtml(cur.symRows) : '';
            return `<div class="fm-meta" style="margin-top:10px;">
                <div>${overall} (${eqLine}${unitLine})</div>
                <div style="margin-top:4px;"><b>Công thức chuẩn:</b> ${escapeHtml(cur.it.eq)}</div>
                ${cur.it.gt ? renderFormulaNoteHtml(cur.it.gt) : ''}
                ${tblHtml}
            </div>`;
        }
        function renderFormulaBuilderQ() {
            let body = document.getElementById('fm-bld-body');
            let cur = fmState.bldCur;
            let allUnitCb = document.getElementById('fm-check-all-units-cb');
            if(allUnitCb) {
                allUnitCb.checked = !!fmState.checkAllVarUnits;
                allUnitCb.disabled = !!fmState.bldAnswered;
                let pill = document.getElementById('fm-check-all-units-pill');
                if(pill) pill.classList.toggle('is-active', !!fmState.checkAllVarUnits);
            }
            if(!body || !cur) return;
            let unitHtml = renderFmUnitSection(cur);
            let refBtnHtml = (!fmState.bldAnswered && !fmState.checkAllVarUnits && cur.symRows && cur.symRows.length)
                ? `<div style="margin-top:6px;"><button type="button" class="pop-pen-mini-btn" style="padding:3px 9px; font-size:11.5px;" onclick="fmState.bldShowTable=!fmState.bldShowTable; renderFormulaBuilderQ();">${fmState.bldShowTable ? 'Ẩn bảng ký hiệu' : 'Xem bảng ký hiệu (không hiện đơn vị)'}</button>${fmState.bldShowTable ? renderSymbolTableHtml(cur.symRows.map(r => ({ sym: r.sym, name: r.name, unit: '' }))) : ''}</div>`
                : '';
            if(fmState.bldMode === 'type') {
                let rowCls = fmState.bldAnswered ? (cur.eqOk ? ' is-right' : ' is-wrong') : '';
                let tipHtml = !fmState.bldAnswered
                    ? `<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:4px;">
                        <button type="button" class="pop-pen-mini-btn" style="padding:2px 8px; font-size:11px;" onclick="fmState.bldShowTip=!fmState.bldShowTip; renderFormulaBuilderQ();">${fmState.bldShowTip ? 'Ẩn gợi ý gõ' : '? Gợi ý gõ nhanh'}</button>
                        ${fmState.bldShowTip ? `<span style="font-size:11.5px; color:var(--text-muted);">Chỉ cần nhập vế phải; dùng <b>/</b> cho phân số, <b>( )</b> bọc mẫu số nhiều biến, <b>*</b> hoặc dấu cách cho phép nhân.</span>` : ''}
                    </div>`
                    : '';
                let previewContent = cur.userVal
                    ? ('$$' + cur.lhs + ' = ' + formatNaturalToPreviewTex(cur.userVal.includes('=') ? cur.userVal.slice(cur.userVal.indexOf('=') + 1) : cur.userVal) + '$$')
                    : '<span style="font-size:12px; color:var(--text-muted);">Hiển thị xem trước biểu thức...</span>';
                body.innerHTML = `<div style="font-size:1.05rem; font-weight:800;">Viết công thức: <span style="color:var(--accent-color);">${escapeHtml(cur.it.title)}</span></div>
                    ${refBtnHtml}
                    ${tipHtml}
                    <div class="fm-type-row${rowCls}">
                        <span class="fm-type-lhs">$$${cur.lhs} =$$</span>
                        <input type="text" id="fm-type-inp" class="fm-type-inp" inputmode="${fmState.hideSystemKbd ? 'none' : 'text'}" value="${escapeHtml(cur.userVal || '')}" ${fmState.bldAnswered ? 'disabled' : ''} placeholder="Nhập vế phải (VD: 1/2 mv², 2π√(m/k))..." autocomplete="off" autocapitalize="off" spellcheck="false" onclick="fmState.lastCursorPos=this.selectionStart" onkeyup="fmState.lastCursorPos=this.selectionStart" oninput="fmState.lastCursorPos=this.selectionStart; updateFmTypePreview()" onkeydown="if(event.key==='Enter'){event.preventDefault(); if(fmState.bldAnswered){fmState.bldIdx++; setupFormulaBuilderQ();} else checkFmTypeAnswer();}">
                    </div>
                    <div class="fm-preview-box" id="fm-type-preview" style="min-height:46px; margin-bottom:8px;">${previewContent}</div>
                    ${!fmState.bldAnswered ? `<div id="fm-type-kbd-mount">${renderFmCasioKeypad('fm-type-inp', 'updateFmTypePreview')}</div>` : ''}
                    ${unitHtml}
                    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
                        ${!fmState.bldAnswered ? `<button type="button" class="btn btn-pass" style="padding:8px 18px; font-size:13px; margin-left:auto;" onclick="checkFmTypeAnswer()">Kiểm tra (Enter)</button>` : `<button type="button" id="fm-bld-next-btn" class="btn" style="padding:8px 18px; font-size:13px; margin-left:auto;" onclick="fmState.bldIdx++; setupFormulaBuilderQ();">${fmState.bldIdx + 1 >= fmState.bldOrder.length ? 'Xem kết quả' : 'Câu tiếp theo → (Enter)'}</button>`}
                    </div>
                    ${renderFmVerdictHtml(cur)}`;
                typesetMath(body);
                if(!fmState.bldAnswered) {
                    let inp = document.getElementById('fm-type-inp');
                    if(inp && !fmState.hideSystemKbd && !isFormula10ftActive()) { inp.focus(); }
                }
                if(window.XboxGamepad && typeof window.XboxGamepad.restoreFormulaFocus === 'function') window.XboxGamepad.restoreFormulaFocus();
                return;
            }
            let pickedIds = new Set(fmState.bldPicked.map(x => x.id));
            let zoneClass = fmState.bldAnswered ? (cur.eqOk ? ' is-right' : ' is-wrong') : '';
            let pickedHtml = fmState.bldPicked.length
                ? fmState.bldPicked.map((p, idx) => `<span class="fm-token-picked" data-fm-focus-key="bld:picked:${idx}" onclick="${fmState.bldAnswered ? '' : `removeFmBldToken(${idx})`}">$${p.tex}$</span>`).join('')
                : `<span style="font-size:13px; color:var(--text-muted); font-weight:600;">Chọn lần lượt các thành phần bên dưới...</span>`;
            body.innerHTML = `<div style="font-size:1.05rem; font-weight:800;">Ghép thành phần công thức: <span style="color:var(--accent-color);">${escapeHtml(cur.it.title)}</span></div>
                ${refBtnHtml}
                <div class="fm-builder-zone${zoneClass}"><span>$${cur.lhs} =$</span>${pickedHtml}</div>
                <div class="fm-token-bank">${cur.bank.map(b => `<button type="button" class="fm-token-btn" data-fm-focus-key="bld:tok:${b.id}" ${pickedIds.has(b.id) || fmState.bldAnswered ? 'disabled' : ''} onclick="pickFmBldToken(${b.id})">$${b.tex}$</button>`).join('')}</div>
                ${unitHtml}
                <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
                    ${!fmState.bldAnswered ? `<button type="button" class="btn btn-secondary" data-fm-focus-key="bld:undo" style="padding:7px 12px; font-size:13px;" onclick="undoFmBldToken()">Xóa thành phần cuối</button>
                    <button type="button" class="btn btn-secondary" data-fm-focus-key="bld:clear" style="padding:7px 12px; font-size:13px;" onclick="fmState.bldPicked=[]; renderFormulaBuilderQ();">Xóa toàn bộ</button>
                    <button type="button" class="btn btn-pass" data-fm-focus-key="bld:check" style="padding:7px 16px; font-size:13px; margin-left:auto;" onclick="checkFmBuilder()">Kiểm tra</button>` : `<button type="button" id="fm-bld-next-btn" data-fm-focus-key="bld:next" class="btn" style="padding:7px 16px; font-size:13px; margin-left:auto;" onclick="fmState.bldIdx++; setupFormulaBuilderQ();">${fmState.bldIdx + 1 >= fmState.bldOrder.length ? 'Xem kết quả' : 'Câu tiếp theo →'}</button>`}
                </div>
                ${renderFmVerdictHtml(cur)}`;
            typesetMath(body);
            if(window.XboxGamepad && typeof window.XboxGamepad.restoreFormulaFocus === 'function') window.XboxGamepad.restoreFormulaFocus();
        }
        let fmTypePreviewTimer = null;
        function updateFmTypePreview() {
            let inp = document.getElementById('fm-type-inp');
            let prev = document.getElementById('fm-type-preview');
            if(!inp || !prev || !fmState.bldCur) return;
            fmState.bldCur.userVal = inp.value;
            let rawVal = inp.value;
            if(rawVal.includes('=')) rawVal = rawVal.slice(rawVal.indexOf('=') + 1);
            let tex = formatNaturalToPreviewTex(rawVal);
            if(!tex) { prev.innerHTML = '<span style="font-size:12px; color:var(--text-muted);">Hiển thị xem trước biểu thức...</span>'; return; }
            prev.textContent = '$$' + fmState.bldCur.lhs + ' = ' + tex + '$$';
            if(isFormula10ftActive()) {
                if(fmTypePreviewTimer) clearTimeout(fmTypePreviewTimer);
                fmTypePreviewTimer = setTimeout(() => { typesetMath(prev); }, 75);
                return;
            }
            typesetMath(prev);
        }
        function finalizeFmBuilderCheck(cur, eqOk) {
            let uRes = evaluateFmUnits(cur);
            cur.eqOk = eqOk;
            cur.unitOk = uRes.ok;
            cur.unitRequired = uRes.required;
            cur.unitExpected = uRes.expectedText;
            let isAllOk = eqOk && uRes.ok;
            cur.wasRight = isAllOk;
            fmState.bldAnswered = true;
            if(isAllOk) {
                fmState.bldScore++;
                setFmProgress(cur.origIdx, 'mastered');
                saveFmProgress();
                renderFormulaChapterBar();
            } else {
                fmState.bldWrongIdxs.push(cur.origIdx);
                setFmProgress(cur.origIdx, 'weak');
                saveFmProgress();
                renderFormulaChapterBar();
            }
            let sEl = document.getElementById('fm-bld-score');
            if(sEl) sEl.textContent = `Đúng: ${fmState.bldScore}`;
            renderFormulaBuilderQ();
        }
        function checkFmTypeAnswer() {
            if(fmState.bldAnswered || !fmState.bldCur) return;
            let inp = document.getElementById('fm-type-inp');
            let val = inp ? inp.value.trim() : '';
            if(!val) { if(typeof showToast === 'function') showToast('Vui lòng nhập biểu thức trước khi kiểm tra.', 'warning'); return; }
            let cur = fmState.bldCur;
            cur.userVal = val;
            finalizeFmBuilderCheck(cur, isFormulaRhsMatch(val, cur.rhs, cur.lhs));
        }
        function pickFmBldToken(id) {
            if(fmState.bldAnswered || !fmState.bldCur) return;
            let tok = fmState.bldCur.bank.find(b => b.id === id);
            if(tok && !fmState.bldPicked.some(p => p.id === id)) {
                fmState.bldPicked.push(tok);
                let pickedIds = new Set(fmState.bldPicked.map(p => p.id));
                let curIdx = fmState.bldCur.bank.findIndex(b => b.id === id);
                let nextTok = null;
                for(let step = 1; step <= fmState.bldCur.bank.length; step++) {
                    let cand = fmState.bldCur.bank[(curIdx + step) % fmState.bldCur.bank.length];
                    if(cand && !pickedIds.has(cand.id)) { nextTok = cand; break; }
                }
                let nextKey = nextTok ? ('bld:tok:' + nextTok.id) : 'bld:check';
                renderFormulaBuilderQ();
                if(window.XboxGamepad && typeof window.XboxGamepad.restoreFormulaFocus === 'function') {
                    window.XboxGamepad.restoreFormulaFocus(nextKey);
                }
            }
        }
        function removeFmBldToken(idx) {
            if(fmState.bldAnswered) return;
            fmState.bldPicked.splice(idx, 1);
            renderFormulaBuilderQ();
        }
        function undoFmBldToken() {
            if(fmState.bldAnswered || !fmState.bldPicked.length) return;
            fmState.bldPicked.pop();
            renderFormulaBuilderQ();
        }
        function checkFmBuilder() {
            if(fmState.bldAnswered || !fmState.bldCur) return;
            if(!fmState.bldPicked.length) { if(typeof showToast === 'function') showToast('Vui lòng chọn các thành phần công thức trước khi kiểm tra.'); return; }
            let cur = fmState.bldCur;
            let pickedStr = fmState.bldPicked.map(p => p.tex.replace(/\s+/g, '')).join('|');
            let expectStr = cur.expected.map(t => t.replace(/\s+/g, '')).join('|');
            let joinedTex = fmState.bldPicked.map(p => p.tex === '\\div' ? '/' : p.tex).join(' ');
            let isOk = (pickedStr === expectStr) || isFormulaRhsMatch(joinedTex, cur.rhs);
            finalizeFmBuilderCheck(cur, isOk);
        }

        // === VISUAL FORMULA EDITOR (WITH 3-TAB KEYPAD & 3-COL SYMBOL ROWS) ===
        let fmEdSymRows = [];
        function latexToNaturalEditable(tex) {
            let s = stripMathDelims(tex || '');
            if(!s) return '';
            s = s.replace(/\\left|\\right/g, '')
                 .replace(/\\lfloor/g, '⌊').replace(/\\rfloor/g, '⌋')
                 .replace(/\\lceil/g, '⌈').replace(/\\rceil/g, '⌉')
                 .replace(/\\cdot\b/g, '·').replace(/\\times\b/g, '×').replace(/\\div\b/g, '÷')
                 .replace(/\\pm\b/g, '±');
            let guard = 0;
            while(s.includes('\\frac{') && guard++ < 10) {
                let idx = s.indexOf('\\frac{');
                let g1 = readBraceGroup(s, idx + 5);
                let g2 = g1 ? readBraceGroup(s, g1.end) : null;
                if(!g2) break;
                let n = g1.content.trim(), d = g2.content.trim();
                let nWrap = /[+\-\s]/.test(n) ? '(' + n + ')' : n;
                let dWrap = /[+\-\s]|\\pi|\\omega/.test(d) ? '(' + d + ')' : d;
                s = s.slice(0, idx) + nWrap + '/' + dWrap + s.slice(g2.end);
            }
            guard = 0;
            while(s.includes('\\sqrt[3]{') && guard++ < 8) {
                let idx = s.indexOf('\\sqrt[3]{');
                let g1 = readBraceGroup(s, idx + 8);
                if(!g1) break;
                s = s.slice(0, idx) + '∛(' + g1.content.trim() + ')' + s.slice(g1.end);
            }
            guard = 0;
            while(s.includes('\\sqrt{') && guard++ < 8) {
                let idx = s.indexOf('\\sqrt{');
                let g1 = readBraceGroup(s, idx + 5);
                if(!g1) break;
                s = s.slice(0, idx) + '√(' + g1.content.trim() + ')' + s.slice(g1.end);
            }
            s = s.replace(/\\vec\{([^{}]+)\}/g, '$1')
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
                 .replace(/\\(sin|cos|tan|cot|log|ln)\b/g, '$1')
                 .replace(/\^\{([^{}]+)\}/g, '^($1)')
                 .replace(/_\{([^{}]+)\}/g, '_($1)')
                 .replace(/\^2\b/g, '²').replace(/\^3\b/g, '³')
                 .replace(/\s+/g, ' ').trim();
            return s;
        }
        function setFmEditorActiveInput(el) {
            fmState.edActiveInput = el || document.getElementById('fm-ed-eq');
        }
        function convertFmEditorToNatural() {
            ['fm-ed-eq', 'fm-ed-sr', 'fm-ed-trap'].forEach(id => {
                let el = document.getElementById(id);
                if(!el || !el.value.trim()) return;
                if(id === 'fm-ed-eq') el.value = latexToNaturalEditable(el.value);
                else el.value = splitFormulaPipeList(el.value).map(x => latexToNaturalEditable(x)).filter(Boolean).join(' | ');
            });
            updateFormulaEditorPreview();
            updateFormulaEditorExtraPreview();
            if(typeof showToast === 'function') showToast('Đã chuyển sang dạng ký hiệu dễ đọc.');
        }
        function renderFmEditorSymRows() {
            let wrap = document.getElementById('fm-ed-sym-rows');
            if(!wrap) return;
            wrap.innerHTML = fmEdSymRows.map((r, i) => `
                <div class="fm-ed-sym-row">
                    <input type="text" class="fm-ed-inp" data-fm-ed-sym-idx="${i}" style="padding:6px 8px; font-size:12.5px;" value="${escapeHtml(r.sym)}" placeholder="Ký hiệu" onfocus="setFmEditorActiveInput(this)" oninput="fmEdSymRows[${i}].sym=this.value">
                    <input type="text" class="fm-ed-inp" style="padding:6px 8px; font-size:12.5px;" value="${escapeHtml(r.name)}" placeholder="Tên đại lượng / ý nghĩa" oninput="fmEdSymRows[${i}].name=this.value">
                    <input type="text" class="fm-ed-inp" style="padding:6px 8px; font-size:12.5px;" value="${escapeHtml(r.unit)}" placeholder="Đơn vị" oninput="fmEdSymRows[${i}].unit=this.value">
                    <button type="button" class="pop-pen-mini-btn" style="padding:5px; color:#ef4444;" onclick="fmEdSymRows.splice(${i},1); renderFmEditorSymRows();" title="Xóa dòng">✕</button>
                </div>
            `).join('');
        }
        function addFmEditorSymRow() {
            fmEdSymRows.push({ sym: '', name: '', unit: '' });
            renderFmEditorSymRows();
        }
        function collectFmEditorDv() {
            return fmEdSymRows
                .filter(r => (r.sym && r.sym.trim()) || (r.name && r.name.trim()))
                .map(r => {
                    let sym = (r.sym || '').trim().replace(/;/g, ',');
                    let name = (r.name || '').trim().replace(/;/g, ',');
                    let unit = (r.unit || '').trim().replace(/;/g, ',');
                    if(!unit && /\([^()]+\)\s*$/.test(name)) name = name.replace(/\(([^()]+)\)\s*$/, '[$1]');
                    let head = sym && sym !== '—' ? (sym + ': ' + name) : name;
                    return unit ? (head + ' (' + unit + ')') : head;
                }).join('; ');
        }
        function openFormulaEditor(idx) {
            fmState.editIdx = (typeof idx === 'number') ? idx : -1;
            let it = fmState.editIdx >= 0 ? fmState.items[fmState.editIdx] : null;
            document.getElementById('fm-ed-heading').textContent = it ? 'Chỉnh sửa công thức' : 'Thêm công thức mới';
            document.getElementById('fm-ed-chap').value = it ? (it.chapter || '') : (fmState.chapterFilter !== 'all' ? fmState.chapterFilter : '');
            let subEl = document.getElementById('fm-ed-subchap');
            if(subEl) subEl.value = it ? (it.subchapter || '') : (fmState.subchapterFilter !== 'all' ? fmState.subchapterFilter : '');
            let titleEl = document.getElementById('fm-ed-title');
            let eqEl = document.getElementById('fm-ed-eq');
            let unitEl = document.getElementById('fm-ed-unit');
            if(titleEl) { titleEl.value = it ? (it.title || '') : ''; titleEl.classList.remove('is-invalid'); }
            if(eqEl) { eqEl.value = it ? latexToNaturalEditable(it.eq) : ''; eqEl.classList.remove('is-invalid'); }
            if(unitEl) unitEl.value = it ? (it.unit || '') : '';
            fmState.edActiveInput = eqEl;
            fmEdSymRows = it ? parseSymbolTable(it.dv) : [{ sym: '', name: '', unit: '' }];
            if(!fmEdSymRows.length) fmEdSymRows = [{ sym: '', name: '', unit: '' }];
            renderFmEditorSymRows();
            let kbdMount = document.getElementById('fm-ed-kbd-mount');
            if(kbdMount) kbdMount.innerHTML = renderFmCasioKeypad('fm-ed-eq', 'updateFormulaEditorPreview', { forEditor: true });
            document.getElementById('fm-ed-sr').value = it && it.sr ? it.sr.map(latexToNaturalEditable).join(' | ') : '';
            document.getElementById('fm-ed-trap').value = it && it.traps ? it.traps.map(latexToNaturalEditable).join(' | ') : '';
            document.getElementById('fm-ed-gt').value = it ? (it.gt || '') : '';
            let delBtn = document.getElementById('fm-ed-del-btn');
            if(delBtn) delBtn.style.display = it ? 'inline-flex' : 'none';
            document.getElementById('fm-editor-modal').style.display = 'flex';
            updateFormulaEditorPreview();
            updateFormulaEditorExtraPreview();
        }
        function closeFormulaEditor() { document.getElementById('fm-editor-modal').style.display = 'none'; }
        function updateFormulaEditorPreview() {
            let prev = document.getElementById('fm-ed-preview');
            let warn = document.getElementById('fm-ed-eq-warn');
            let raw = (document.getElementById('fm-ed-eq')?.value || '').trim();
            if(warn) warn.style.display = (raw && !raw.includes('=')) ? 'block' : 'none';
            if(!prev) return;
            if(!raw) { prev.innerHTML = '<span style="font-size:12.5px; color:var(--text-muted);">Hiển thị xem trước công thức...</span>'; return; }
            let tex = formatNaturalToPreviewTex(raw);
            prev.textContent = '$$' + tex + '$$';
            typesetMath(prev);
        }
        function updateFormulaEditorExtraPreview() {
            [['fm-ed-sr', 'fm-ed-sr-preview'], ['fm-ed-trap', 'fm-ed-trap-preview']].forEach(([inId, outId]) => {
                let raw = (document.getElementById(inId)?.value || '').trim();
                let out = document.getElementById(outId);
                if(!out) return;
                if(!raw) { out.innerHTML = ''; return; }
                let parts = splitFormulaPipeList(raw).map(x => formatNaturalToPreviewTex(x)).filter(Boolean);
                out.innerHTML = parts.length ? `<div class="fm-sr-row">${parts.map(p => `<span class="fm-sr-chip">$${p}$</span>`).join('')}</div>` : '';
                typesetMath(out);
            });
        }
        function saveFormulaFromEditor() {
            let titleEl = document.getElementById('fm-ed-title');
            let eqEl = document.getElementById('fm-ed-eq');
            let title = (titleEl?.value || '').trim();
            let rawEq = (eqEl?.value || '').trim();
            let eq = wrapDisplayMath(formatNaturalToPreviewTex(rawEq));
            if(!title || !eq) {
                if(!title && titleEl) titleEl.classList.add('is-invalid');
                if(!eq && eqEl) eqEl.classList.add('is-invalid');
                let focusEl = !title ? titleEl : eqEl;
                if(focusEl) { focusEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); focusEl.focus(); }
                if(typeof showToast === 'function') showToast('Vui lòng nhập Tên công thức và Biểu thức công thức.', 'warning');
                return;
            }
            let unitVal = (document.getElementById('fm-ed-unit')?.value || '').trim();
            let item = {
                chapter: (document.getElementById('fm-ed-chap').value || '').trim() || 'Chung',
                subchapter: (document.getElementById('fm-ed-subchap')?.value || '').trim(),
                group: (fmState.editIdx >= 0 && fmState.items[fmState.editIdx]) ? (fmState.items[fmState.editIdx].group || '') : (fmState.groupFilter !== 'all' ? fmState.groupFilter : ''),
                title, eq,
                dv: collectFmEditorDv(),
                unit: unitVal,
                sr: splitFormulaPipeList(document.getElementById('fm-ed-sr').value || '').map(x => wrapDisplayMath(formatNaturalToPreviewTex(x))).filter(Boolean),
                traps: splitFormulaPipeList(document.getElementById('fm-ed-trap').value || '').map(x => wrapDisplayMath(formatNaturalToPreviewTex(x))).filter(Boolean),
                gt: (document.getElementById('fm-ed-gt').value || '').trim()
            };
            if(fmState.editIdx >= 0 && fmState.items[fmState.editIdx]) fmState.items[fmState.editIdx] = item;
            else fmState.items.push(item);
            saveFormulaSetChanges();
            closeFormulaEditor();
            if(typeof showToast === 'function') showToast('Đã lưu công thức.');
        }
        function deleteFormulaFromEditor() {
            if(fmState.editIdx < 0 || !fmState.items[fmState.editIdx]) return;
            let delTitle = fmState.items[fmState.editIdx].title || 'công thức này';
            askAppConfirm(`Bạn có chắc muốn xóa "${delTitle}" khỏi bộ công thức?`, () => {
                fmState.items.splice(fmState.editIdx, 1);
                saveFormulaSetChanges();
                closeFormulaEditor();
                if(typeof showToast === 'function') showToast('Đã xóa công thức.');
            });
        }
        function openFormulaShareModal() {
            let ta = document.getElementById('fm-share-textarea');
            if(ta) ta.value = serializeFormulaItems(fmState.items);
            document.getElementById('fm-share-modal').style.display = 'flex';
            updateFormulaShareStats();
        }
        function closeFormulaShareModal() { document.getElementById('fm-share-modal').style.display = 'none'; }
        function clearFormulaShareBox() {
            let ta = document.getElementById('fm-share-textarea');
            if(ta) { ta.value = ''; ta.focus(); }
            updateFormulaShareStats();
        }
        function insertFormulaShareSample() {
            let ta = document.getElementById('fm-share-textarea');
            if(!ta) return;
            let sample = `\\ Chương mới\n## Mục con mẫu\n== Công thức mẫu\nF = m·a\nĐV: F: lực (N); m: khối lượng (kg); a: gia tốc (m/s²)\nSR: a = F/m | m = F/a\nGT: Ghi chú áp dụng.`;
            ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + sample;
            updateFormulaShareStats();
        }
        function updateFormulaShareStats() {
            let el = document.getElementById('fm-share-stats');
            if(!el) return;
            let raw = (document.getElementById('fm-share-textarea')?.value || '').trim();
            if(!raw) { el.textContent = 'Ô nhập đang trống — hãy dán mã công thức cần nhập.'; return; }
            let parsed = parseFormulaSet(raw);
            let existingKeys = new Set(fmState.items.map(getFmItemKey));
            let newCnt = 0, dupCnt = 0;
            parsed.forEach(it => { if(existingKeys.has(getFmItemKey(it))) dupCnt++; else newCnt++; });
            el.textContent = parsed.length
                ? `Nhận diện: ${parsed.length} công thức (${newCnt} công thức mới, ${dupCnt} đã có sẵn)`
                : 'Chưa nhận diện được công thức hợp lệ (cần có dòng bắt đầu bằng == Tên công thức).';
        }
        function copyFormulaShareText() {
            let ta = document.getElementById('fm-share-textarea');
            if(!ta) return;
            if(navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(ta.value).then(() => showToast('Đã sao chép mã bộ công thức!')).catch(() => { ta.select(); document.execCommand('copy'); showToast('Đã sao chép!'); });
            } else { ta.select(); document.execCommand('copy'); showToast('Đã sao chép!'); }
        }
        function applyFormulaShareText(mode) {
            let raw = (document.getElementById('fm-share-textarea')?.value || '').trim();
            let parsed = parseFormulaSet(raw);
            if(!parsed.length) { if(typeof showToast === 'function') showToast('Không tìm thấy công thức hợp lệ (cần bắt đầu bằng == Tên).', 'error'); return; }
            if(mode === 'merge') {
                let existingKeys = new Set(fmState.items.map(getFmItemKey));
                let toAdd = [];
                parsed.forEach(it => {
                    let k = getFmItemKey(it);
                    if(!existingKeys.has(k)) { existingKeys.add(k); toAdd.push(it); }
                });
                if(!toAdd.length) {
                    if(typeof showToast === 'function') showToast('Tất cả công thức trong ô đã tồn tại trong bộ hiện tại (không thêm trùng).', 'warning');
                    return;
                }
                fmState.items = fmState.items.concat(toAdd);
                saveFormulaSetChanges();
                closeFormulaShareModal();
                if(typeof showToast === 'function') showToast(`Đã thêm ${toAdd.length} công thức mới (bỏ qua ${parsed.length - toAdd.length} mục đã có).`);
                return;
            }
            askAppConfirm(`Thay thế toàn bộ ${fmState.items.length} công thức hiện có bằng ${parsed.length} công thức mới?`, () => {
                fmState.items = parsed;
                saveFormulaSetChanges();
                closeFormulaShareModal();
                if(typeof showToast === 'function') showToast(`Đã cập nhật ${parsed.length} công thức!`);
            });
        }

        if(!window.__fmKbdBound) {
            window.__fmKbdBound = true;
            document.addEventListener('keydown', function(e) {
                let fs = document.getElementById('formula-screen');
                if(!fs || fs.style.display === 'none') return;
                if(e.key === 'Escape') {
                    let ed = document.getElementById('fm-editor-modal');
                    let sh = document.getElementById('fm-share-modal');
                    if(ed && ed.style.display !== 'none') { closeFormulaEditor(); return; }
                    if(sh && sh.style.display !== 'none') { closeFormulaShareModal(); return; }
                }
                let ae = document.activeElement;
                if(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;
                if(e.altKey && !e.ctrlKey && !e.metaKey) {
                    let tabMap = { '1': 'sheet', '2': 'flashcard', '3': 'quiz', '4': 'builder' };
                    if(e.key in tabMap) { e.preventDefault(); switchFormulaTab(tabMap[e.key]); return; }
                }
                if(e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && fmState.tab === 'sheet') {
                    let sInp = document.getElementById('fm-search-inp');
                    if(sInp) { e.preventDefault(); sInp.focus(); sInp.select(); return; }
                }
                if(fmState.tab === 'flashcard') {
                    if(e.key === ' ' || e.code === 'Space') { e.preventDefault(); flipFormulaCard(); }
                    else if(e.key === 'ArrowRight') { e.preventDefault(); stepFormulaCard(1); }
                    else if(e.key === 'ArrowLeft') { e.preventDefault(); stepFormulaCard(-1); }
                    else if(e.key === '1') { e.preventDefault(); markFormulaMastered(false); }
                    else if(e.key === '2') { e.preventDefault(); markFormulaMastered(true); }
                } else if(fmState.tab === 'quiz') {
                    let map = { '1': 0, '2': 1, '3': 2, '4': 3, 'a': 0, 'A': 0, 'b': 1, 'B': 1, 'c': 2, 'C': 2, 'd': 3, 'D': 3 };
                    if(!fmState.quizAnswered && (e.key in map)) {
                        let btns = document.querySelectorAll('#fm-quiz-body .fm-quiz-opt');
                        if(btns[map[e.key]]) { e.preventDefault(); btns[map[e.key]].click(); }
                    } else if(fmState.quizAnswered && e.key === 'Enter') {
                        let nb = document.getElementById('fm-quiz-next-btn');
                        if(nb) { e.preventDefault(); nb.click(); }
                    }
                } else if(fmState.tab === 'builder' && e.key === 'Enter') {
                    if(fmState.bldAnswered) {
                        let nb = document.getElementById('fm-bld-next-btn');
                        if(nb) { e.preventDefault(); nb.click(); }
                    } else if(fmState.bldMode === 'tokens') {
                        e.preventDefault(); checkFmBuilder();
                    }
                }
            });
        }

