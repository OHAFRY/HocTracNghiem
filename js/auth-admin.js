
        // ==========================================
        // HE THONG DANG NHAP & BANG VINH DANH (API)
        // ==========================================
        const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwgt34ZHTkf4OZaMMYGnfptzQwktGAheOgISTfsSdQAdDnp1_Jiy_6zmIg-FWSmjwNS/exec';
        // PHIÊN BẢN HỆ THỐNG: Mỗi khi cập nhật code hoặc bộ đề mới, chỉ cần đổi số phiên bản này (vd: REV2, REV3...)
        // Toàn bộ tài khoản học sinh khi mở web sẽ tự động bị đăng xuất để tránh dùng bản cũ.
        // Tài khoản, mật khẩu và điểm số trên Google Sheet vẫn được giữ nguyên 100%!
        const SYSTEM_VERSION = '11A1_2026.11.27_ANH_TEST_1_2_3_SHUFFLE';
        // ============================================================
        // KHÓA LIÊN KẾT / TẠM DỪNG ĐỢT ÔN THI ĐẾN CK1
        // Đổi SITE_LOCKED = false khi đến đợt thi Cuối Kỳ 1 (CK1) để mở lại trang web!
        // ============================================================
        const SITE_LOCKED = false;
        let cachedLeaderboard = [];
        let isFetchingLeaderboard = false;
        let currentAuthMode = 'login'; // 'login' or 'register'
        let clientIpCache = '';

        async function getClientIp() {
            if (clientIpCache) return clientIpCache;
            try {
                let storedIp = sessionStorage.getItem('azota_client_ip');
                if (storedIp && storedIp !== 'Unknown') {
                    clientIpCache = storedIp;
                    return clientIpCache;
                }
            } catch(e) {}
            try {
                let controller = new AbortController();
                let timer = setTimeout(() => controller.abort(), 2500);
                let res = await fetch('https://api64.ipify.org?format=json', { signal: controller.signal });
                clearTimeout(timer);
                let data = await res.json();
                clientIpCache = data.ip || 'Unknown';
                try { sessionStorage.setItem('azota_client_ip', clientIpCache); } catch(e) {}
                return clientIpCache;
            } catch(e) {
                return 'Unknown';
            }
        }

        let banCheckInterval = null;

        function removeIpBanScreen() {
            try {
                localStorage.removeItem('azota_device_lock');
                localStorage.removeItem('azota_ban_msg');
            } catch(e) {}
            if (banCheckInterval) {
                clearInterval(banCheckInterval);
                banCheckInterval = null;
            }
            let el = document.getElementById('ip-ban-screen');
            if (el) el.remove();
        }

        async function verifyBanStatusWithServer() {
            try {
                let ip = await getClientIp();
                let devUid = localStorage.getItem('azota_device_uid') || '';
                let user = getCurrentUser();

                let ipBanned = false;
                let verifiedByServer = false;
                if (ip && ip !== 'Unknown') {
                    let controller = new AbortController();
                    let timer = setTimeout(() => controller.abort(), 3500);
                    let res = await fetch(`${APPS_SCRIPT_URL}?action=checkIp&ip=${encodeURIComponent(ip)}`, { signal: controller.signal });
                    clearTimeout(timer);
                    let d = await res.json();
                    verifiedByServer = true;
                    if (d && d.scoreResetVersion && d.scoreResetVersion !== BEST_SCORE_RESET_EPOCH && typeof applyLocalScoreResetKeepAttempts === 'function') {
                        if (applyLocalScoreResetKeepAttempts(String(d.scoreResetVersion), SERVER_SCORE_RESET_KEY)) {
                            renderSetsManager();
                        }
                    }
                    if (d && d.status === 'banned') ipBanned = true;
                }

                let userBanned = false;
                if (user && user.username && user.password) {
                    let controller = new AbortController();
                    let timer = setTimeout(() => controller.abort(), 3500);
                    let res = await fetch(`${APPS_SCRIPT_URL}?action=login&username=${encodeURIComponent(user.username)}&password=${encodeURIComponent(user.password)}&ip=${encodeURIComponent(ip)}&deviceId=${encodeURIComponent(devUid)}&device=${encodeURIComponent(navigator.userAgent)}`, { signal: controller.signal });
                    clearTimeout(timer);
                    let d = await res.json();
                    verifiedByServer = true;
                    if (d && d.scoreResetVersion && d.scoreResetVersion !== BEST_SCORE_RESET_EPOCH && typeof applyLocalScoreResetKeepAttempts === 'function') {
                        if (applyLocalScoreResetKeepAttempts(String(d.scoreResetVersion), SERVER_SCORE_RESET_KEY)) {
                            renderSetsManager();
                        }
                    }
                    if (d && d.status === 'banned') {
                        userBanned = true;
                    }
                }

                if (ipBanned || userBanned) {
                    triggerIpBanScreen();
                    return false;
                } else {
                    if (!verifiedByServer) return false;
                    let wasBanned = localStorage.getItem('azota_device_lock') === 'banned_11a1' || !!document.getElementById('ip-ban-screen');
                    if (wasBanned) {
                        removeIpBanScreen();
                        showToast('Thiết bị của bạn đã được mở khóa truy cập!');
                        let u = getCurrentUser();
                        updateUserInterface(u);
                        if (!u) openAuthModal(false, 'login');
                    }
                    return true;
                }
            } catch(e) {
                return false;
            }
        }

        function triggerIpBanScreen() {
            try { localStorage.setItem('azota_device_lock', 'banned_11a1'); } catch(e) {}
            try { localStorage.removeItem('azota_ban_msg'); } catch(e) {}
            let el = document.getElementById('ip-ban-screen');
            if (!el) {
                el = document.createElement('div');
                el.id = 'ip-ban-screen';
                el.style.cssText = 'position:fixed; inset:0; background:#0f172a; z-index:9999999; display:flex; align-items:center; justify-content:center; padding:20px; text-align:center; color:#fff; font-family:inherit;';
                el.innerHTML = `
                    <div style="background:rgba(239, 68, 68, 0.12); border:2px solid #ef4444; border-radius:24px; padding:36px 32px; max-width:420px; box-shadow:0 25px 50px -12px rgba(239,68,68,0.3);">
                        <div id="ban-icon-easteregg" style="font-size:56px; margin-bottom:14px; cursor:default; user-select:none;">\u26d4</div>
                        <h2 style="font-size:1.45rem; font-weight:800; color:#ef4444; margin:0;">TRUY C\u1eacP B\u1eca T\u1eea CH\u1ed0I</h2>
                    </div>
                `;
                document.body.appendChild(el);

                // Admin Easter egg: Bấm 10 lần vào biểu tượng ⛔ để mở khóa nhanh cho Admin (cursor default ẩn)
                let clickCount = 0;
                let banClickTimer = null;
                let egg = document.getElementById('ban-icon-easteregg');
                if (egg) {
                    egg.onclick = function() {
                        clickCount++;
                        clearTimeout(banClickTimer);
                        banClickTimer = setTimeout(function() { clickCount = 0; }, 4000);
                        if (clickCount >= 20) {
                            clickCount = 0;
                            let pin = prompt("Mã mở khóa nhanh Quản trị viên:");
                            if (pin === '11a1' || pin === '91TranDan25gHuyO%hKen62oob2620109170520#@()') {
                                if (typeof removeIpBanScreen === 'function') removeIpBanScreen();
                                localStorage.removeItem('azota_user_profile');
                                try { sessionStorage.removeItem('azota_client_ip'); } catch(e) {}
                                localStorage.removeItem('azota_device_lock');
                                localStorage.removeItem('azota_ban_msg');
                                alert("Đã mở khóa thiết bị thành công!");
                                location.reload();
                            } else if (pin) {
                                alert("Sai mã Quản trị viên!");
                            }
                        }
                    };
                }
            }
            el.style.display = 'flex';

            if (!banCheckInterval) {
                banCheckInterval = setInterval(function() {
                    let screen = document.getElementById('ip-ban-screen');
                    if (!screen || screen.style.display === 'none') {
                        clearInterval(banCheckInterval);
                        banCheckInterval = null;
                        return;
                    }
                    if (typeof verifyBanStatusWithServer === 'function') {
                        verifyBanStatusWithServer();
                    }
                }, 5000);
            }
        }

        function triggerSiteLockScreen() {
            let el = document.getElementById('site-lock-screen');
            if (!el) {
                el = document.createElement('div');
                el.id = 'site-lock-screen';
                el.style.cssText = 'position:fixed; inset:0; background:radial-gradient(circle at 50% 25%, #1e293b 0%, #090d16 80%); z-index:99999999; display:flex; align-items:center; justify-content:center; padding:20px; text-align:center; color:#fff; font-family:var(--font-main, "Nunito", system-ui, sans-serif);';
                el.innerHTML = `
                    <div style="background:rgba(15, 23, 42, 0.88); border:1.5px solid rgba(56, 189, 248, 0.35); border-radius:28px; padding:38px 28px; max-width:460px; box-shadow:0 30px 60px -12px rgba(0,0,0,0.8), 0 0 35px -8px rgba(56, 189, 248, 0.25); backdrop-filter:blur(16px); -webkit-backdrop-filter:blur(16px);">
                        <div id="lock-icon-easteregg" style="width:68px; height:68px; margin:0 auto 16px auto; background:linear-gradient(135deg, rgba(56, 189, 248, 0.22), rgba(37, 99, 235, 0.35)); border:1.5px solid rgba(56, 189, 248, 0.45); border-radius:20px; display:flex; align-items:center; justify-content:center; font-size:32px; cursor:pointer; user-select:none; box-shadow:0 8px 20px rgba(37,99,235,0.3); transition:transform 0.15s;" title="Trần Đăng Huy - 11A1">
                            🔒
                        </div>
                        <span style="background:rgba(56, 189, 248, 0.12); color:#38bdf8; border:1px solid rgba(56, 189, 248, 0.3); padding:4px 14px; border-radius:99px; font-weight:800; font-size:12px; display:inline-block; margin-bottom:14px; letter-spacing:0.4px;">
                            KẾT THÚC ĐỢT THI GIỮA KỲ 1 (GK1)
                        </span>
                        <h2 style="font-size:1.35rem; font-weight:800; color:#f8fafc; margin:0 0 8px 0; line-height:1.45;">
                            Vì đã kết thúc thi Giữa kì 1 nên link sẽ đóng lại
                        </h2>
                        <div style="font-size:14.5px; font-weight:700; color:#38bdf8; margin-bottom:24px;">
                            - Cuối kì 1 link sẽ được mở lại -
                        </div>
                        <div style="font-size:11.8px; color:#64748b; border-top:1px solid rgba(255,255,255,0.08); padding-top:12px;">
                            Ứng dụng lớp 11A1 • Phát triển bởi <b>Trần Đăng Huy</b>
                        </div>
                    </div>
                `;
                document.body.appendChild(el);

                let clickCount = 0;
                let clickTimer = null;
                let egg = document.getElementById('lock-icon-easteregg');
                if (egg) {
                    egg.onclick = function() {
                        clickCount++;
                        egg.style.transform = 'scale(0.9)';
                        setTimeout(function() { egg.style.transform = 'scale(1)'; }, 150);
                        clearTimeout(clickTimer);
                        clickTimer = setTimeout(function() { clickCount = 0; }, 6000);
                        if (clickCount >= 20) {
                            clickCount = 0;
                            let pin = prompt("Mã mở khóa Quản trị viên (Trần Đăng Huy):");
                            if (pin === '11a1' || pin === '91TranDan25gHuyO%hKen62oob2620109170520#@()') {
                                sessionStorage.setItem('admin_site_unlock', 'true');
                                removeSiteLockScreen();
                                showToast("Đã mở khóa phiên làm việc Quản trị viên!");
                            } else if (pin) {
                                alert("Mã bảo mật không chính xác!");
                            }
                        }
                    };
                }
            }
            el.style.display = 'flex';
        }

        function removeSiteLockScreen() {
            let el = document.getElementById('site-lock-screen');
            if (el) el.remove();
        }

        function getCurrentUser() {
            try {
                let saved = localStorage.getItem('azota_user_profile');
                return saved ? JSON.parse(saved) : null;
            } catch(e) { return null; }
        }

        function saveUserProfile(profile) {
            localStorage.setItem('azota_user_profile', JSON.stringify(profile));
        }

        function checkAuthOnLoad() {
            // Mở khóa nhanh qua URL nếu có mã bí mật của Admin
            let hrefLower = window.location.href.toLowerCase();
            if (hrefLower.indexOf('admin=open') !== -1 || hrefLower.indexOf('unban=11a1') !== -1 || hrefLower.indexOf('unban=91trandan25ghuyo') !== -1) {
                sessionStorage.setItem('admin_site_unlock', 'true');
                removeSiteLockScreen();
                removeIpBanScreen();
                localStorage.removeItem('azota_user_profile');
                try { sessionStorage.removeItem('azota_client_ip'); } catch(e) {}
                showToast("Đã mở khóa thiết bị thành công!");
                localStorage.removeItem('azota_device_lock');
                window.history.replaceState({}, document.title, window.location.pathname);
            }

            // Kiểm tra trạng thái khóa link ôn thi (Hết GK1 tạm đóng đến CK1)
            if (SITE_LOCKED && sessionStorage.getItem('admin_site_unlock') !== 'true') {
                triggerSiteLockScreen();
                return;
            }

            // Kiểm tra dấu ấn thiết bị đã từng bị cấm (chống Fake IP / đổi mạng VPN)
            let isLocallyBanned = localStorage.getItem('azota_device_lock') === 'banned_11a1';
            if (isLocallyBanned) {
                triggerIpBanScreen();
            }
            if (false) {
                triggerIpBanScreen();
                return;
            }

            // Tự động đăng xuất tất cả tài khoản nếu hệ thống có bản cập nhật mới
            let lastVersion = localStorage.getItem('azota_sys_version');
            if (lastVersion !== SYSTEM_VERSION) {
                let hadUser = localStorage.getItem('azota_user_profile');
                localStorage.removeItem('azota_user_profile');
                localStorage.setItem('azota_sys_version', SYSTEM_VERSION);
                if (hadUser) {
                    showToast('Đã cập nhật phiên bản mới. Vui lòng đăng nhập lại để tiếp tục.');
                }
            }

            let user = getCurrentUser();
            updateUserInterface(user);

            // Kiểm tra địa chỉ IP với danh sách đen Banned_IPs (có timeout 3.5s chống nghẽn mạng)
            verifyBanStatusWithServer();
            if (false) getClientIp().then(ip => {
                if (ip && ip !== 'Unknown') {
                    let controller = new AbortController();
                    let timer = setTimeout(() => controller.abort(), 3500);
                    fetch(`${APPS_SCRIPT_URL}?action=checkIp&ip=${encodeURIComponent(ip)}`, { signal: controller.signal })
                        .then(r => { clearTimeout(timer); return r.json(); })
                        .then(d => {
                            if (d && d.status === 'banned') {
                                triggerIpBanScreen();
                            }
                        })
                        .catch(() => {});
                }
            });

            try { localStorage.removeItem('azota_guest_mode'); } catch(e) {}
            if (!user) {
                openAuthModal(false, 'login');
            }
        }

        function updateUserInterface(user) {
            let topbarName = document.getElementById('topbar-user-name');
            let topbarRegBtn = document.getElementById('topbar-reg-btn');
            let heroCreateBtn = document.getElementById('hero-create-acc-btn');
            let heroWrap = document.getElementById('hero-user-badge-wrap');
            let heroName = document.getElementById('hero-greeting-name');
            let heroAtt = document.getElementById('hero-greeting-att');
            let logoutArea = document.getElementById('auth-logout-area');

            if (user && user.username) {
                if (topbarName) topbarName.textContent = user.username;
                if (topbarRegBtn) topbarRegBtn.style.display = 'none';
                if (heroCreateBtn) heroCreateBtn.style.display = 'none';
                if (heroWrap) heroWrap.style.display = 'inline-block';
                if (heroName) heroName.textContent = user.username;
                if (heroAtt) heroAtt.textContent = `• Đã làm: ${user.attempts || 0} lượt`;
                if (logoutArea) logoutArea.style.display = 'block';
            } else {
                if (topbarName) topbarName.textContent = 'Đăng nhập';
                if (topbarRegBtn) topbarRegBtn.style.display = 'inline-flex';
                if (heroCreateBtn) heroCreateBtn.style.display = 'inline-flex';
                if (heroWrap) heroWrap.style.display = 'none';
                if (logoutArea) logoutArea.style.display = 'none';
            }
            if (typeof renderSetsManager === 'function' && document.getElementById('sets-list-container') && typeof appData !== 'undefined' && appData && appData.sets) {
                renderSetsManager();
            }
        }

        function switchAuthTab(mode) {
            currentAuthMode = mode;
            let titleEl = document.getElementById('auth-modal-title');
            let tabLogin = document.getElementById('tab-login-btn');
            let tabReg = document.getElementById('tab-register-btn');
            let submitBtnText = document.getElementById('auth-submit-text');
            let confirmGroup = document.getElementById('auth-confirm-group');
            let switchPrompt = document.getElementById('auth-switch-prompt');
            let userInput = document.getElementById('auth-username-input');
            let passInput = document.getElementById('auth-password-input');

            if (mode === 'register') {
                if(tabLogin) tabLogin.classList.remove('active');
                if(tabReg) tabReg.classList.add('active');
                if(titleEl) titleEl.textContent = 'Đăng Ký Tài Khoản 11A1';
                if(submitBtnText) submitBtnText.textContent = 'Đăng Ký Tài Khoản';
                if(confirmGroup) confirmGroup.style.display = 'block';
                if(switchPrompt) switchPrompt.innerHTML = 'Đã có tài khoản? <a href="javascript:void(0)" onclick="switchAuthTab(\'login\')" style="color:var(--accent-color); font-weight:700;">Đăng nhập ngay</a>';
                if(userInput) userInput.placeholder = "Họ và tên trong danh sách lớp";
                if(passInput) passInput.placeholder = "Tạo mật khẩu cho tài khoản";
            } else {
                if(tabLogin) tabLogin.classList.add('active');
                if(tabReg) tabReg.classList.remove('active');
                if(titleEl) titleEl.textContent = 'Đăng Nhập Thành Viên 11A1';
                if(submitBtnText) submitBtnText.textContent = 'Đăng Nhập';
                if(confirmGroup) confirmGroup.style.display = 'none';
                if(switchPrompt) switchPrompt.innerHTML = 'Chưa có tài khoản? <a href="javascript:void(0)" onclick="switchAuthTab(\'register\')" style="color:var(--accent-color); font-weight:700;">Đăng ký ngay</a>';
                if(userInput) userInput.placeholder = "Họ và tên đã đăng ký";
                if(passInput) passInput.placeholder = "Nhập mật khẩu tài khoản";
            }
        }

        function requireAuth() {
            if (SITE_LOCKED && sessionStorage.getItem('admin_site_unlock') !== 'true') {
                triggerSiteLockScreen();
                return false;
            }
            let user = getCurrentUser();
            if (!user) {
                openAuthModal(false, 'login');
                if (typeof showToast === 'function') showToast("Vui lòng đăng nhập tài khoản thành viên 11A1 để truy cập bài học.", "error");
                return false;
            }
            return true;
        }

        function openAuthModal(allowClose, initialMode) {
            let modal = document.getElementById('auth-modal');
            let user = getCurrentUser();
            let closeBtn = document.getElementById('auth-modal-close-btn');

            if (closeBtn) {
                closeBtn.style.display = user ? 'block' : 'none';
            }

            if (user) {
                document.getElementById('auth-username-input').value = user.username || '';
            }
            if (initialMode) {
                switchAuthTab(initialMode);
            } else {
                switchAuthTab(user ? 'login' : 'login');
            }
            modal.style.display = 'flex';
        }

        function closeAuthModal() {
            let user = getCurrentUser();
            if (!user) {
                if (typeof showToast === 'function') showToast("Vui lòng đăng nhập tài khoản thành viên 11A1 để tiếp tục.", "error");
                return;
            }
            document.getElementById('auth-modal').style.display = 'none';
        }

        function handleAuthOverlayClick(e) {
            let user = getCurrentUser();
            if (!user) return; // Bắt buộc đăng nhập, không cho bấm ra ngoài để đóng
            if (e.target && e.target.id === 'auth-modal') {
                closeAuthModal();
            }
        }

        async function handleAuthSubmit(e) {
            e.preventDefault();
            let uInput = document.getElementById('auth-username-input').value.trim();
            let pInput = document.getElementById('auth-password-input').value.trim();
            let pConfirmEl = document.getElementById('auth-confirm-input');
            let pConfirm = pConfirmEl ? pConfirmEl.value.trim() : '';

            if (!uInput || !pInput) { showToast("Vui lòng nhập đầy đủ Họ Tên và Mật khẩu.", "error"); return; }

            if (currentAuthMode === 'register') {
                if (pInput.length < 3) {
                    showToast("Mật khẩu cần tối thiểu 3 ký tự.", "error");
                    return;
                }
                if (pInput !== pConfirm) {
                    showToast("Mật khẩu xác nhận không trùng khớp. Vui lòng kiểm tra lại.", "error");
                    return;
                }
            }

            let submitBtn = document.getElementById('auth-btn-submit');
            let oldHtml = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<span>Đang xác thực...</span>`;

            let ip = await getClientIp();
            let devUid = localStorage.getItem('azota_device_uid');
            if (!devUid) {
                devUid = 'dev_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36);
                localStorage.setItem('azota_device_uid', devUid);
            }
            let actionName = currentAuthMode === 'register' ? 'register' : 'login';
            let reqUrl = `${APPS_SCRIPT_URL}?action=${actionName}&username=${encodeURIComponent(uInput)}&password=${encodeURIComponent(pInput)}&device=${encodeURIComponent(navigator.userAgent)}&ip=${encodeURIComponent(ip)}&deviceId=${encodeURIComponent(devUid)}`;

            let authController = new AbortController();
            let authTimer = setTimeout(() => authController.abort(), 15000);

            fetch(reqUrl, { signal: authController.signal })
                .then(res => { clearTimeout(authTimer); return res.json(); })
                .then(data => {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = oldHtml;

                    if (data.status === 'success') {
                        if (data.scoreResetVersion && data.scoreResetVersion !== BEST_SCORE_RESET_EPOCH && typeof applyLocalScoreResetKeepAttempts === 'function') {
                            if (applyLocalScoreResetKeepAttempts(String(data.scoreResetVersion), SERVER_SCORE_RESET_KEY)) {
                                renderSetsManager();
                            }
                        }
                        let userObj = {
                            username: data.username || uInput,
                            password: pInput,
                            attempts: data.attempts || 0,
                            savedAt: Date.now()
                        };
                        try { localStorage.removeItem('azota_guest_mode'); } catch(e) {}
                        saveUserProfile(userObj);
                        updateUserInterface(userObj);
                        document.getElementById('auth-modal').style.display = 'none';
                        let welcomeMsg = currentAuthMode === 'register'
                            ? `Đăng ký thành công. Chào mừng ${uInput} tham gia ôn luyện.`
                            : `Đăng nhập thành công. Chúc ${uInput} ôn tập hiệu quả.`;
                        showToast(welcomeMsg);
                        if (typeof checkAppUpdateNotification === 'function') checkAppUpdateNotification();
                    } else if (data.status === 'device_limit') {
                        showToast(data.message || "Tài khoản đã đạt giới hạn tối đa 3 thiết bị được phép sử dụng.", "error");
                    } else if (data.status === 'limit_reached') {
                        showToast(data.message || "Danh sách học sinh lớp 11A1 đã đạt đủ số lượng quy định (47 tài khoản).", "error");
                    } else if (data.status === 'not_found') {
                        showToast(data.message || "Tài khoản chưa tồn tại. Vui lòng đăng ký tài khoản trước.", "error");
                        switchAuthTab('register');
                        document.getElementById('auth-username-input').value = uInput;
                    } else if (data.status === 'wrong_password') {
                        showToast(data.message || "Mật khẩu không chính xác. Vui lòng thử lại.", "error");
                        document.getElementById('auth-password-input').value = '';
                        document.getElementById('auth-password-input').focus();
                    } else if (data.status === 'exists') {
                        showToast(data.message || "Tài khoản này đã tồn tại. Vui lòng chọn tên khác hoặc chuyển sang Đăng Nhập.", "error");
                        switchAuthTab('login');
                        document.getElementById('auth-username-input').value = uInput;
                    } else if (data.status === 'banned') {
                        triggerIpBanScreen();
                        showToast('Truy cập bị từ chối', "error");
                    } else {
                        showToast(data.message || "Đã xảy ra lỗi trong quá trình xác thực. Vui lòng thử lại sau.", "error");
                    }
                })
                .catch(err => {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = oldHtml;
                    console.error("Auth error:", err);
                    
                    let localUser = getCurrentUser();
                    if (localUser && localUser.username.toLowerCase() === uInput.toLowerCase() && localUser.password === pInput) {
                        showToast(`Đã vào bằng phiên lưu trên máy (Offline)`);
                        document.getElementById('auth-modal').style.display = 'none';
                    } else {
                        showToast("Không thể kết nối máy chủ xác thực. Vui lòng kiểm tra đường truyền mạng và thử lại.", "error");
                    }
                });
        }

        function handleLogout() {
            askAppConfirm("Bạn có chắc chắn muốn đăng xuất tài khoản này?", () => {
                localStorage.removeItem('azota_user_profile');
                updateUserInterface(null);
                document.getElementById('auth-modal').style.display = 'none';
                showToast('Đã đăng xuất thành công.');
                setTimeout(() => openAuthModal(false, 'login'), 300);
            });
        }

        // ---------- LEADERBOARD LOGIC ----------
        function openLeaderboardModal(preSelectedSet) {
            let modal = document.getElementById('leaderboard-modal');
            modal.style.display = 'flex';
            
            // Populate filter select
            let select = document.getElementById('lb-set-filter');
            select.innerHTML = '<option value="all">🌟 Tất cả bộ đề</option>';
            if(appData && appData.sets) {
                getSortedSetKeys(appData.sets).forEach(id => {
                    let s = appData.sets[id];
                    let opt = document.createElement('option');
                    opt.value = s.name;
                    opt.textContent = s.name;
                    select.appendChild(opt);
                });
            }
            if (preSelectedSet) {
                select.value = preSelectedSet;
            }

            fetchLeaderboardData(false);
        }

        function closeLeaderboardModal() {
            document.getElementById('leaderboard-modal').style.display = 'none';
        }

        function handleLbOverlayClick(e) {
            if (e.target && e.target.id === 'leaderboard-modal') {
                closeLeaderboardModal();
            }
        }

        function isBotLeaderboardUser(name) {
            let s = String(name || '').trim().toLowerCase();
            if (!s) return false;
            return s === 'teststudent' || s === 'mobilestudent' || s === 'test student' || s === 'mobile student' || s === 'bot' || s.startsWith('teststudent') || s.startsWith('mobilestudent');
        }

        function isAutomationBrowser() {
            try {
                if (window.__DISABLE_LIVE_SYNC) return true;
                if (typeof navigator !== 'undefined' && navigator.webdriver) return true;
            } catch(e) {}
            return false;
        }

        function fetchLeaderboardData(forceRefresh) {
            if (isFetchingLeaderboard) return;
            isFetchingLeaderboard = true;
            let container = document.getElementById('lb-items-list');
            if (forceRefresh || cachedLeaderboard.length === 0) {
                container.innerHTML = `
                    <div style="text-align:center; padding:40px 20px; opacity:0.7;">
                        <div style="font-size:28px; margin-bottom:8px;">⏳</div>
                        <div>Đang tải dữ liệu điểm mới nhất từ Google Sheets...</div>
                    </div>`;
            }

            fetch(APPS_SCRIPT_URL)
                .then(res => res.json())
                .then(data => {
                    isFetchingLeaderboard = false;
                    let rawList = Array.isArray(data) ? data : [];
                    cachedLeaderboard = rawList.filter(item => item && item.username && !isBotLeaderboardUser(item.username));
                    renderLeaderboardList();
                })
                .catch(err => {
                    isFetchingLeaderboard = false;
                    console.error("Leaderboard fetch error:", err);
                    container.innerHTML = `
                        <div style="text-align:center; padding:40px 20px; opacity:0.8; color:#ef4444;">
                            <div style="font-size:26px; margin-bottom:6px;">⚠️</div>
                            <div>Chưa thể tải bảng điểm. Vui lòng thử lại!</div>
                        </div>`;
                });
        }

        function renderLeaderboardList() {
            let container = document.getElementById('lb-items-list');
            let filterSet = document.getElementById('lb-set-filter').value;
            
            let list = cachedLeaderboard.filter(item => item && item.username && !isBotLeaderboardUser(item.username));

            // Filter by set
            if (filterSet !== 'all') {
                list = list.filter(item => item.setName === filterSet);
            }

            if (list.length === 0) {
                container.innerHTML = `
                    <div style="text-align:center; padding:45px 20px; opacity:0.75;">
                        <div style="font-size:32px; margin-bottom:8px;">🎯</div>
                        <div style="font-weight:700; margin-bottom:4px;">Chưa có điểm nào cho mục này!</div>
                        <div style="font-size:13px;">Hãy là người đầu tiên hoàn thành đề để lọt vào Bảng Điểm!</div>
                    </div>`;
                return;
            }

            // Sáº®P Xáº¾P CHUáº¨N XÃC:
            // 1. Äiá»ƒm sá»‘ (Score): Giáº£m dáº§n (cao nháº¥t xáº¿p trÃªn)
            // 2. Thá»i gian lÃ m (timeSeconds): TÄƒng dáº§n (nhanh hÆ¡n xáº¿p trÃªn)
            list.sort((a, b) => {
                if (b.score !== a.score) {
                    return b.score - a.score;
                }
                return (a.timeSeconds || 999999) - (b.timeSeconds || 999999);
            });
            let userSetMap = {};
            if (filterSet === 'all') {
                list.forEach(it => {
                    let u = String(it.username || '').trim().toLowerCase();
                    if (!userSetMap[u]) userSetMap[u] = new Set();
                    if (it.setName) userSetMap[u].add(it.setName);
                });
                let seen = new Set();
                list = list.filter(it => {
                    let u = String(it.username || '').trim().toLowerCase();
                    if (seen.has(u)) return false;
                    seen.add(u);
                    return true;
                });
            }

            let currentUser = (typeof getCurrentUser === 'function' && getCurrentUser()) ? String(getCurrentUser().username || '').trim().toLowerCase() : '';
            let myBestIdx = currentUser ? list.findIndex(item => String(item.username || '').trim().toLowerCase() === currentUser) : -1;

            let html = '';
            if (myBestIdx >= 0) {
                let me = list[myBestIdx];
                let myTime = me.timeDisplay || (me.timeSeconds ? `${Math.floor(me.timeSeconds/60)}p ${me.timeSeconds%60}s` : '--');
                html += `<div id="lb-my-rank-banner" style="padding:11px 14px; margin-bottom:12px; border-radius:12px; background:rgba(37,99,235,0.1); border:1px solid rgba(37,99,235,0.35); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:13px;">
                    <span>Thành tích tốt nhất của bạn: <b style="color:var(--accent-color);">Hạng #${myBestIdx + 1} / ${list.length}</b></span>
                    <span><b>${fmtNum(Number(me.score) || 0)} điểm</b> · ${escapeHtml(myTime)}</span>
                </div>`;
            }
            list.forEach((item, idx) => {
                let rank = idx + 1;
                let rankClass = rank === 1 ? 'rank-1' : (rank === 2 ? 'rank-2' : (rank === 3 ? 'rank-3' : ''));
                let isMe = currentUser && String(item.username || '').trim().toLowerCase() === currentUser;
                let medal = rank === 1 ? '🥇 Top 1: Vàng' : (rank === 2 ? '🥈 Top 2: Bạc' : (rank === 3 ? '🥉 Top 3: Đồng' : '#' + rank));
                
                let timeStr = item.timeDisplay || (item.timeSeconds ? `${Math.floor(item.timeSeconds/60)}p ${item.timeSeconds%60}s` : '--');
                let attStr = item.attempts ? `Lần ${item.attempts} ⚡` : 'Lần 1';

                let uKey = String(item.username || '').trim().toLowerCase();
                let extraSets = (filterSet === 'all' && userSetMap[uKey] && userSetMap[uKey].size > 1) ? ` (+${userSetMap[uKey].size - 1} đề)` : '';
                html += `
                    <div class="lb-item-row ${rankClass}"${isMe ? ' style="border-color:var(--accent-color); box-shadow:0 0 0 1px var(--accent-color);"' : ''}>
                        <div class="lb-rank-badge ${rank > 3 ? 'lb-rank-normal' : ''}">${medal}</div>
                        <div>
                            <div style="font-weight:800; font-size:15px; color:var(--text-color);">${escapeHtml(item.username)}</div>
                            <div style="font-size:12.5px; opacity:0.75; display:flex; gap:8px; align-items:center; margin-top:2px;">
                                <span style="background:rgba(var(--accent-rgb),0.1); color:var(--accent-color); padding:1px 6px; border-radius:6px; font-weight:700;">${escapeHtml(item.setName)}${extraSets}</span>
                                <span>• ${attStr}</span>
                            </div>
                        </div>
                        <div class="lb-time-text">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                            <span>${escapeHtml(timeStr)}</span>
                        </div>
                        <div class="lb-score-pill">
                            ${fmtNum(Number(item.score) || 0)} đ</div>
                    </div>
                `;
            });

            container.innerHTML = html;
        }

        // HÃ€M Gá»¬I ÄIá»‚M SAU KHI Ná»˜P BÃ€I
        function syncQuizScoreToLeaderboard(score10, setName, timeSeconds, timeDisplay) {
            if (quizMode !== 'full' || lastQuizOrigin !== 'single' || quizInstantMode) return;
            let user = getCurrentUser();
            let uName = user ? user.username : 'Khách ẩn danh';
            if (isBotLeaderboardUser(uName) || isAutomationBrowser()) return;
            let currentAtt = user ? (user.attempts || 0) + 1 : 1;
            
            if (user) {
                user.attempts = currentAtt;
                saveUserProfile(user);
                updateUserInterface(user);
            }

            // Hiá»ƒn thá»‹ card káº¿t quáº£
            let card = document.getElementById('result-lb-card');
            let desc = document.getElementById('result-lb-desc');
            if(card && desc) {
                desc.innerHTML = `Học sinh: <b>${escapeHtml(uName)}</b> • Thời gian: <b>${timeDisplay}</b> • Đã làm: <b>Lần thứ ${currentAtt}</b>`;
                card.style.display = 'block';
            }

            // Gá»­i dá»¯ liá»‡u lÃªn Google Sheet
            fetch(APPS_SCRIPT_URL, {
                method: 'POST',
                mode: 'no-cors',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    action: 'submitScore',
                    username: uName,
                    setName: setName,
                    score: Math.round(score10 * 100) / 100,
                    timeSeconds: timeSeconds,
                    timeDisplay: timeDisplay,
                    attempts: currentAtt,
                    quizMode: quizMode,
                    instantMode: !!quizInstantMode,
                    ip: clientIpCache || 'Unknown'
                })
            }).catch(err => console.log('Score sync background:', err));
        }

        // ==========================================
        // HE THONG QUAN TRI VIEN AN (ADMIN DASHBOARD)
        // ==========================================
        const ADMIN_SECRET_KEY = '91TranDan25gHuyO%hKen62oob2620109170520#@()';
        let cachedAdminUsers = [];
        let heroAdminClickCount = 0;
        let heroAdminTimer = null;
        let adminKeysBuf = [];
        let adminKeysTimer = null;

        // Bấm 10 lần vào dòng chữ tác giả để mở Admin (cursor default ẩn)
        function handleHeroAdminClick() {
            heroAdminClickCount++;
            clearTimeout(heroAdminTimer);
            heroAdminTimer = setTimeout(function() { heroAdminClickCount = 0; }, 4000);
            if (heroAdminClickCount >= 20) {
                heroAdminClickCount = 0;
                triggerOpenAdminPanel();
            }
        }

        // Bắt tổ hợp phím: Ctrl + Shift + H + U + Y + Space
        window.addEventListener('keydown', function(e) {
            if (e.ctrlKey && e.shiftKey) {
                let k = (e.key || '').toUpperCase();
                if (k === ' ' || k === 'SPACE' || e.code === 'Space') {
                    k = 'SPACE';
                }
                if (['H', 'U', 'Y', 'SPACE'].indexOf(k) !== -1) {
                    adminKeysBuf.push(k);
                    clearTimeout(adminKeysTimer);
                    adminKeysTimer = setTimeout(function() { adminKeysBuf = []; }, 4000);
                    
                    let seq = adminKeysBuf.join('');
                    if (seq.indexOf('HUYSPACE') !== -1 || seq.slice(-8) === 'HUYSPACE') {
                        e.preventDefault();
                        adminKeysBuf = [];
                        triggerOpenAdminPanel();
                    }
                }
            } else {
                if (!e.ctrlKey || !e.shiftKey) {
                    adminKeysBuf = [];
                }
            }
        });

        function triggerOpenAdminPanel() {
            let savedToken = sessionStorage.getItem('azota_admin_token');
            if (savedToken === ADMIN_SECRET_KEY) {
                openAdminDashboardModal();
                return;
            }
            let pin = prompt("Bảng Quản Trị Viên 11A1 - Vui lòng nhập mã bảo mật:");
            if (pin === ADMIN_SECRET_KEY) {
                sessionStorage.setItem('azota_admin_token', pin);
                openAdminDashboardModal();
            } else if (pin) {
                alert("Mã bảo mật Quản trị viên không chính xác.");
            }
        }

        function openAdminDashboardModal() {
            let modal = document.getElementById('admin-dashboard-modal');
            if (modal) {
                modal.style.display = 'flex';
                fetchAdminUsers();
            }
        }

        function closeAdminDashboardModal() {
            let modal = document.getElementById('admin-dashboard-modal');
            if (modal) modal.style.display = 'none';
        }

        function handleAdminOverlayClick(e) {
            if (e.target && e.target.id === 'admin-dashboard-modal') {
                closeAdminDashboardModal();
            }
        }

        async function fetchAdminUsers(forceRefresh) {
            let container = document.getElementById('admin-users-list-container');
            if (!container) return;
            if (forceRefresh || cachedAdminUsers.length === 0) {
                container.innerHTML = `
                    <div style="text-align:center; padding:40px; color:var(--text-muted);">
                        <div class="admin-spinner"></div>
                        <div style="margin-top:12px; font-size:13.5px;">Đang tải danh sách học sinh từ Google Sheet...</div>
                    </div>
                `;
            }

            try {
                let url = `${APPS_SCRIPT_URL}?action=adminGetUsers&key=${encodeURIComponent(ADMIN_SECRET_KEY)}&v=${Date.now()}`;
                let res = await fetch(url);
                let data = await res.json();
                if (data && data.status === 'success') {
                    cachedAdminUsers = data.users || [];
                    renderAdminUsersList(cachedAdminUsers);
                    updateAdminKpis(cachedAdminUsers);
                } else {
                    container.innerHTML = `<div style="text-align:center; padding:30px; color:#ef4444;">${escapeHtml(data.message || 'Lỗi lấy dữ liệu từ Google Sheet!')}</div>`;
                }
            } catch(err) {
                container.innerHTML = `<div style="text-align:center; padding:30px; color:#ef4444;">Không thể kết nối Google Apps Script! Kiểm tra mạng.</div>`;
            }
        }

        function updateAdminKpis(users) {
            let statTotal = document.getElementById('admin-stat-total');
            let statActive = document.getElementById('admin-stat-active');
            let statWarning = document.getElementById('admin-stat-warning');
            let statAttempts = document.getElementById('admin-stat-attempts');

            let validUsers = 0;
            let active = 0;
            let warning = 0;
            let totalAtt = 0;

            users.forEach(u => {
                let st = (u.status || '').toLowerCase().trim();
                let isBanned = (st === 'banned' || st === 'khoa' || st === 'ban');
                if (!isBanned) validUsers++;
                if (st === 'active') active++;
                if (st.indexOf('cảnh báo') !== -1 || st.indexOf('canh bao') !== -1) warning++;
                totalAtt += (parseInt(u.attempts) || 0);
            });

            if (statTotal) statTotal.textContent = `${validUsers}/47`;
            if (statActive) statActive.textContent = active;
            if (statWarning) statWarning.textContent = warning;
            if (statAttempts) statAttempts.textContent = totalAtt;
        }

        function renderAdminUsersList(users) {
            let container = document.getElementById('admin-users-list-container');
            if (!container) return;

            if (!users || users.length === 0) {
                container.innerHTML = `<div style="text-align:center; padding:40px; opacity:0.7;">Chưa có học sinh nào đăng ký tài khoản.</div>`;
                return;
            }

            let html = '';
            users.forEach((u, idx) => {
                let st = (u.status || 'Active').trim();
                let isWarn = st.indexOf('Cảnh báo') !== -1;
                let isBanned = st.toLowerCase() === 'banned' || st.toLowerCase() === 'khoa';
                let badgeClass = isBanned ? 'admin-badge-banned' : (isWarn ? 'admin-badge-warn' : 'admin-badge-active');

                let fmInfo = (typeof getFormulaClickCountForUser === 'function') ? getFormulaClickCountForUser(u) : { count: parseInt(u.formulaClicks, 10) || 0, source: 'server' };
                let fmBadgeTitle = fmInfo.source === 'server'
                    ? 'Số lượt bấm vào học công thức (đồng bộ Google Sheet)'
                    : 'Số lượt bấm vào học công thức ghi nhận trên máy này (chưa có cột formulaClicks trên Google Sheet)';
                let fmSuffix = fmInfo.source === 'server' ? '' : ' <span style="opacity:0.65;">(máy này)</span>';

                html += `
                    <div class="admin-user-row" id="admin-user-${idx}">
                        <div style="flex:1; min-width:240px;">
                            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                                <b style="font-size:15px; color:var(--text-color);">${escapeHtml(u.username)}</b>
                                <span class="admin-badge ${badgeClass}">${escapeHtml(st)}</span>
                            </div>
                            <div style="margin-top:6px; font-size:12.5px; opacity:0.85; display:flex; flex-wrap:wrap; gap:14px;">
                                <span>🔑 MK: <code style="background:rgba(0,0,0,0.15); padding:2px 6px; border-radius:6px; font-weight:700; color:var(--accent-color);">${escapeHtml(u.password)}</code></span>
                                <span>📱 Máy: <b>${u.deviceCount || 1}/3</b></span>
                                <span>📝 Đã thi: <b>${u.attempts || 0} lượt</b></span>
                                <span title="${escapeHtml(fmBadgeTitle)}">∑ Công thức: <b>${fmInfo.count} lượt</b>${fmSuffix}</span>
                            </div>
                            <div style="margin-top:4px; font-size:11.5px; opacity:0.65; word-break:break-all;">
                                <span>IP: ${escapeHtml(u.ips || 'Chưa ghi nhận')}</span>
                            </div>
                        </div>

                        <div class="admin-user-actions" style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                            <button type="button" class="admin-action-btn-sm" onclick="adminResetDevices('${escapeHtml(u.username)}')" title="Xóa danh sách thiết bị để học sinh đăng nhập thiết bị mới">
                                Cấp lại thiết bị
                            </button>
                            <button type="button" class="admin-action-btn-sm" onclick="adminResetPassword('${escapeHtml(u.username)}')" title="Đặt lại mật khẩu mới cho học sinh">
                                Đổi mật khẩu
                            </button>
                            <button type="button" class="admin-action-btn-sm ${isBanned ? '' : 'admin-btn-danger'}" onclick="adminToggleBan('${escapeHtml(u.username)}', '${escapeHtml(st)}')" title="${isBanned ? 'Mở khóa tài khoản' : 'Khóa tài khoản này'}">
                                ${isBanned ? 'Mở khóa' : 'Khóa tài khoản'}
                            </button>
                            <button type="button" class="admin-action-btn-sm admin-btn-danger" onclick="adminDeleteUser('${escapeHtml(u.username)}')" title="Xóa tài khoản này">
                                Xóa
                            </button>
                        </div>
                    </div>
                `;
            });

            container.innerHTML = html;
        }

        function filterAdminUsersList() {
            let kw = (document.getElementById('admin-search-input')?.value || '').trim().toLowerCase();
            if (!kw) {
                renderAdminUsersList(cachedAdminUsers);
                return;
            }
            let filtered = cachedAdminUsers.filter(u => {
                return (u.username || '').toLowerCase().indexOf(kw) !== -1 ||
                       (u.ips || '').toLowerCase().indexOf(kw) !== -1;
            });
            renderAdminUsersList(filtered);
        }

        async function adminResetDevices(username) {
            if (!confirm(`Cấp lại quyền thiết bị cho học sinh "${username}"?\nHọc sinh có thể đăng nhập trên thiết bị mới sau khi xác nhận.`)) return;
            try {
                let url = `${APPS_SCRIPT_URL}?action=adminResetDevices&username=${encodeURIComponent(username)}&key=${encodeURIComponent(ADMIN_SECRET_KEY)}`;
                let res = await fetch(url);
                let data = await res.json();
                alert(data.message || 'Đã cấp lại thiết bị thành công.');
                fetchAdminUsers(true);
            } catch(e) {
                alert('Không thể kết nối máy chủ xác thực.');
            }
        }

        async function adminResetPassword(username) {
            let newPass = prompt(`Nhập mật khẩu mới cho tài khoản "${username}":`);
            if (!newPass || !newPass.trim()) return;
            try {
                let url = `${APPS_SCRIPT_URL}?action=adminResetPassword&username=${encodeURIComponent(username)}&newPassword=${encodeURIComponent(newPass.trim())}&key=${encodeURIComponent(ADMIN_SECRET_KEY)}`;
                let res = await fetch(url);
                let data = await res.json();
                alert(data.message || 'Đã cập nhật mật khẩu mới thành công.');
                fetchAdminUsers(true);
            } catch(e) {
                alert('Không thể kết nối máy chủ xác thực.');
            }
        }

        async function adminToggleBan(username, currentStatus) {
            let isBanned = ['banned', 'khoa', 'ban'].includes((currentStatus || '').trim().toLowerCase());
            let newStatus = isBanned ? 'Active' : 'Banned';
            let promptMsg = isBanned ? `Mở khóa truy cập cho tài khoản "${username}"?` : `Tạm dừng quyền truy cập của tài khoản "${username}"?`;
            if (!confirm(promptMsg)) return;
            try {
                let url = `${APPS_SCRIPT_URL}?action=adminToggleBan&username=${encodeURIComponent(username)}&status=${encodeURIComponent(newStatus)}&key=${encodeURIComponent(ADMIN_SECRET_KEY)}`;
                let res = await fetch(url);
                let data = await res.json();
                alert(data.message || 'Đã thay đổi trạng thái tài khoản thành công.');
                fetchAdminUsers(true);
            } catch(e) {
                alert('Không thể kết nối máy chủ xác thực.');
            }
        }

        async function adminDeleteUser(username) {
            let ok = confirm(`Xác nhận xóa tài khoản "${username}" khỏi hệ thống?\nThao tác này không thể hoàn tác.`);
            if (!ok) return;
            try {
                let url = `${APPS_SCRIPT_URL}?action=adminDeleteUser&username=${encodeURIComponent(username)}&key=${encodeURIComponent(ADMIN_SECRET_KEY)}`;
                let res = await fetch(url);
                let data = await res.json();
                alert(data.message || 'Đã xóa tài khoản thành công.');
                fetchAdminUsers(true);
            } catch(e) {
                alert('Không thể kết nối máy chủ xác thực.');
            }
        }

        async function adminCleanBotLeaderboard() {
            if (!confirm('Xóa toàn bộ các dòng điểm của TestStudent / MobileStudent / Bot khỏi sheet Leaderboard?')) return;
            try {
                let url = `${APPS_SCRIPT_URL}?action=adminCleanBotLeaderboard&key=${encodeURIComponent(ADMIN_SECRET_KEY)}&v=${Date.now()}`;
                let res = await fetch(url);
                let data = await res.json();
                if (Array.isArray(data) || !data || !data.status) {
                    alert('Google Apps Script chưa được cập nhật mã mới! Hãy dán mã Mã.gs mới vào Apps Script rồi Triển khai (Phiên bản mới) để dùng tính năng này.');
                    return;
                }
                if (data.status === 'success') {
                    cachedLeaderboard = [];
                    alert(data.message || `Đã xóa ${data.deletedCount || 0} dòng điểm bot thành công.`);
                } else {
                    alert(data.message || 'Không thể xóa điểm bot trên máy chủ.');
                }
            } catch(e) {
                alert('Không thể kết nối Google Apps Script.');
            }
        }

        async function adminResetLeaderboard() {
            if (!confirm('Xác nhận RESET TOÀN BỘ BẢNG ĐIỂM LỚP 11A1?\n• Toàn bộ điểm trong sheet Leaderboard sẽ bị xóa sạch.\n• Toàn bộ tài khoản và Số lần làm của học sinh được GIỮ NGUYÊN 100%.')) return;
            if (!confirm('Xác nhận lần 2: Reset toàn bộ Bảng Điểm và điểm Cao nhất trên thẻ bộ đề? (Số lần làm vẫn giữ nguyên)')) return;
            try {
                let url = `${APPS_SCRIPT_URL}?action=adminResetLeaderboard&key=${encodeURIComponent(ADMIN_SECRET_KEY)}&v=${Date.now()}`;
                let res = await fetch(url);
                let data = await res.json();
                if (Array.isArray(data) || !data || !data.status) {
                    alert('Google Apps Script chưa được cập nhật mã mới! Hãy dán mã Mã.gs mới vào Apps Script rồi Triển khai (Phiên bản mới) để dùng tính năng này.');
                    return;
                }
                if (data.status === 'success') {
                    cachedLeaderboard = [];
                    let ver = data.scoreResetVersion || ('srv_' + Date.now());
                    if (typeof applyLocalScoreResetKeepAttempts === 'function') {
                        applyLocalScoreResetKeepAttempts(String(ver), SERVER_SCORE_RESET_KEY);
                        renderSetsManager();
                    }
                    alert(data.message || 'Đã reset toàn bộ Bảng Điểm (giữ nguyên số lần làm).');
                } else {
                    alert(data.message || 'Không thể reset Bảng Điểm trên máy chủ.');
                }
            } catch(e) {
                alert('Không thể kết nối Google Apps Script.');
            }
        }

        /* ================= HE THONG THONG BAO CAP NHAT UNG DUNG ================= */
        let CURRENT_APP_UPDATE = {
            id: 'update_2026_12_19_uiux_suite',
            badge: 'Nâng cấp UI/UX toàn diện',
            title: 'Cập nhật 13 cải tiến giao diện cho Điện thoại & Máy tính',
            summary: 'Khắc phục lỗi cắt lề bảng câu hỏi trên màn hình nhỏ và bổ sung loạt tiện ích làm bài thực tế: chế độ Từng câu một, xác nhận nộp bài thông minh, ngăn kéo Xem đoạn văn và ẩn/hiện bảng câu hỏi.',
            items: [
                'Sửa lỗi bảng câu hỏi & tối ưu Mobile: Bảng số câu hiển thị đủ 5 cột không còn bị cắt lề phải; bổ sung nút nổi Xem đoạn văn (Bottom Sheet), thu gọn bộ lọc trang chủ và thao tác vuốt ngang chuyển phần/thẻ.',
                'Trải nghiệm làm bài mượt mà: Thêm thanh tiến độ 3px bám đỉnh, chế độ Từng câu một (kèm tự chuyển câu), nút nhảy tới câu Chưa làm →, tô màu nhẹ theo lựa chọn Đúng/Sai và hộp xác nhận nộp bài liệt kê rõ câu bỏ sót.',
                'Tối ưu không gian Máy tính & Trang chủ: Gom nút phụ trên thẻ bộ đề vào menu ba chấm (⋯), thêm nút Ẩn/Hiện bảng số câu trên laptop, thanh kết quả bám đỉnh, đồng bộ cuộn câu đang làm và phím tắt [ ] chuyển phần.'
            ]
        };

        function checkAppUpdateNotification() {
            try {
                if (sessionStorage.getItem('azota_banned') === '1') return;
                let lastSeen = localStorage.getItem('last_seen_app_update_id');
                if (lastSeen !== CURRENT_APP_UPDATE.id) {
                    setTimeout(() => {
                        let authM = document.getElementById('auth-modal');
                        if (authM && authM.style.display && authM.style.display !== 'none') return;
                        openAppUpdateModal(true);
                    }, 500);
                }
            } catch(e) {}
        }

        function openAppUpdateModal(isAuto = false) {
            const modal = document.getElementById('app-update-modal');
            if (!modal) return;
            const titleEl = document.getElementById('app-update-title');
            const summaryEl = document.getElementById('app-update-summary');
            const badgeEl = document.getElementById('app-update-badge');
            const detailsList = document.getElementById('app-update-details-list');

            if (titleEl && CURRENT_APP_UPDATE.title) titleEl.innerText = CURRENT_APP_UPDATE.title;
            if (summaryEl && CURRENT_APP_UPDATE.summary) summaryEl.innerText = CURRENT_APP_UPDATE.summary;
            if (badgeEl && CURRENT_APP_UPDATE.badge) badgeEl.innerText = CURRENT_APP_UPDATE.badge;

            if (detailsList && Array.isArray(CURRENT_APP_UPDATE.items) && CURRENT_APP_UPDATE.items.length > 0) {
                let html = '';
                CURRENT_APP_UPDATE.items.forEach(it => {
                    html += `<div class="app-update-item"><span class="app-update-bullet">•</span><span>${it}</span></div>`;
                });
                detailsList.innerHTML = html;
            }

            modal.style.display = 'flex';
        }

        function closeAppUpdateModal(markAsSeen = true) {
            const modal = document.getElementById('app-update-modal');
            if (modal) modal.style.display = 'none';
            if (markAsSeen && CURRENT_APP_UPDATE && CURRENT_APP_UPDATE.id) {
                try {
                    localStorage.setItem('last_seen_app_update_id', CURRENT_APP_UPDATE.id);
                } catch(e) {}
            }
        }

        function handleUpdateOverlayClick(e) {
            if (e.target && e.target.id === 'app-update-modal') {
                closeAppUpdateModal(true);
            }
        }


