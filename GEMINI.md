# Quy Tắc Chỉnh Sửa Code & Tối Ưu Tài Nguyên (Coding Guidelines)

## 1. Sửa trực tiếp & Nhắm trúng mục tiêu (Surgical Edits Only)
- Khi chỉnh sửa hoặc cập nhật tính năng, chỉ can thiệp trực tiếp vào đúng các dòng, hàm hoặc khối code liên quan.
- TUYỆT ĐỐI KHÔNG viết lại toàn bộ file từ đầu, không tự ý tái cấu trúc (refactor) các phần không được yêu cầu.

## 2. Giữ nguyên vẹn mã nguồn hiện có (Preserve Existing Code)
- Giữ nguyên 100% logic đang chạy ổn định, các hàm hỗ trợ, giao diện CSS, và định dạng văn bản.
- Bảo vệ nghiêm ngặt tính toàn vẹn của mã hóa tiếng Việt UTF-8, tránh gây lỗi font chữ.

## 3. Tiết kiệm tài nguyên & Dung lượng Token (Resource Efficiency)
- Chỉ làm đúng và đủ phần việc được yêu cầu, tránh lãng phí thời gian và token.
- Không in lại toàn bộ file mã nguồn dài vào tin nhắn chat nếu không có yêu cầu cụ thể từ người dùng.
- **Chỉ đọc/tìm đúng tệp cần sửa, KHÔNG quét toàn bộ dự án:**
  - Ưu tiên tra bảng định tuyến bên dưới để mở thẳng tệp liên quan.
  - Khi chưa biết dòng chính xác, chỉ tìm kiếm từ khóa (`Select-String`) trong **tệp nghi ngờ** hoặc đúng thư mục (`css/`, `js/`), sau đó chỉ đọc khoảng dòng xung quanh (`StartLine`/`EndLine`).
  - Chỉ mở thêm tệp khác nếu có lời gọi hàm hoặc phụ thuộc liên quan trực tiếp; tránh quét `de_thi.json` (~568 KB) trừ khi tác vụ thực sự cần sửa/kiểm tra dữ liệu đề thi.
  - Khi sửa xong tệp trong `css/` hoặc `js/`, nhớ cập nhật `CACHE_NAME` trong `sw.js` nếu cần làm mới cache trình duyệt (không đọc lại các tệp JS/CSS khác không liên quan).

### Bản đồ tệp nhanh (`HocTracNghiem`)
- **Gốc:** `index.html` (khung HTML, modal, CDN, MathJax) · `sw.js` (Service Worker/cache) · `de_thi.json` (dữ liệu đề thi)
- **CSS (`css/`):**
  - `base.css`: biến màu, theme sáng/tối, nền tảng chung
  - `quiz.css`: giao diện thi, câu hỏi, bảng điều hướng, kết quả
  - `features.css`: tài khoản, quản lý bộ đề, flashcard, highlight, dịch, hiệu ứng
  - `formula.css`: học công thức, bàn phím Casio
  - `xbox.css`: giao diện tay cầm Xbox & 10-foot UI
- **JS (`js/`):**
  - `app-core.js`: lõi ứng dụng, khởi tạo, trạng thái chung
  - `bg-fx.js`: hình nền, hiệu ứng, nhạc nền
  - `deck-manager.js`: quản lý/nhập/xuất bộ đề
  - `formula-engine.js`: học & kiểm tra công thức, đơn vị, ghép mảnh
  - `quiz-parser.js`: phân tích cú pháp đề thi & định dạng đáp án
  - `highlighter.js`: bút dạ quang, gạch chân, ghi chú
  - `quiz-engine.js`: làm bài, chấm điểm (MCQ/Đúng-Sai/Trả lời ngắn), kết quả
  - `flashcards.js`: chế độ flashcard
  - `auth-admin.js`: đăng nhập, đăng ký, phân quyền, admin, đồng bộ
  - `translate.js`: dịch thuật
  - `xbox-gamepad.js`: điều khiển tay cầm Xbox, D-Pad, bàn phím ảo, chuột ảo

## 4. Chủ động làm rõ yêu cầu khi thiếu thông tin (Clarify Before Acting)
- Khi nhận được yêu cầu chưa đủ thông tin, thông số, dữ liệu đầu vào hoặc thiếu tài nguyên để thực hiện:
  - TUYỆT ĐỐI KHÔNG tự tiện suy diễn, đoán mò hoặc thực hiện hành động dựa trên giả định mơ hồ.
  - Phải chủ động đặt câu hỏi làm rõ cụ thể, tập trung vào các điểm còn thiếu cho đến khi có đủ thông tin và tài nguyên cần thiết mới bắt đầu triển khai.

## 5. Tự động Commit & Push sau khi sửa xong (Auto Git Push)
- Sau khi hoàn tất chỉnh sửa mã nguồn/dữ liệu và **đã kiểm tra cú pháp/test đạt**:
  - Stage đúng các tệp vừa chỉnh sửa (không dùng `git add -A` để tránh đẩy nhầm tệp tạm hoặc tệp chưa theo dõi).
  - Commit với thông điệp ngắn gọn, rõ nghĩa rồi chạy `git push origin main`.
- KHÔNG tự push khi kiểm thử còn lỗi, không dùng `--force`, và báo ngay nếu push thất bại do mạng hoặc xác thực Git.
