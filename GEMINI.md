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

## 4. Chủ động làm rõ yêu cầu khi thiếu thông tin (Clarify Before Acting)
- Khi nhận được yêu cầu chưa đủ thông tin, thông số, dữ liệu đầu vào hoặc thiếu tài nguyên để thực hiện:
  - TUYỆT ĐỐI KHÔNG tự tiện suy diễn, đoán mò hoặc thực hiện hành động dựa trên giả định mơ hồ.
  - Phải chủ động đặt câu hỏi làm rõ cụ thể, tập trung vào các điểm còn thiếu cho đến khi có đủ thông tin và tài nguyên cần thiết mới bắt đầu triển khai.

## 5. Tự động Commit & Push sau khi sửa xong (Auto Git Push)
- Sau khi hoàn tất chỉnh sửa mã nguồn/dữ liệu và **đã kiểm tra cú pháp/test đạt**:
  - Stage đúng các tệp vừa chỉnh sửa (không dùng `git add -A` để tránh đẩy nhầm tệp tạm hoặc tệp chưa theo dõi).
  - Commit với thông điệp ngắn gọn, rõ nghĩa rồi chạy `git push origin main`.
- KHÔNG tự push khi kiểm thử còn lỗi, không dùng `--force`, và báo ngay nếu push thất bại do mạng hoặc xác thực Git.
