# SPEC-32 — Hai quy trình chạy local và Supabase trong README

Ngày thực hiện: 01/12/2026. Trạng thái: **đã cập nhật tài liệu và kiểm tra tĩnh**.

## Yêu cầu và hiện trạng

Người dùng yêu cầu ghi hai cách sử dụng vào README để chạy lại lần sau. README cũ
chủ yếu mô tả local, có tài khoản theo môn đã đổi tên, header AI schema version 3,
thiếu converter trong các bước khởi động và chưa có quy trình runtime Supabase rõ ràng.

## Phạm vi thay đổi

- Viết lại README root thành hai quy trình: A dùng PostgreSQL/pgvector và S3 Docker
  local; B chạy các service trên máy nhưng dùng database/Storage Supabase chung.
- Tách cài dependency/cấu hình lần đầu khỏi các bước chạy lại. Chỉ rõ Java không
  tự đọc root .env; Python có đọc, còn biến môi trường tiến trình được ưu tiên.
- Local có lệnh hạ tầng, migration tiến, Java, AI API, worker, Web và converter.
  Mỗi terminal AI đặt lại datasource/Storage local để tránh dùng nhầm cloud từ cấu
  hình cũ. Java tắt Flyway tự động sau bước migration chủ động.
- Supabase phân biệt file quản trị đã có runtime với mẫu runtime-only của thành
  viên; nêu đủ nhóm biến, hai role và nguồn key OpenRouter. Giữ launcher từng service,
  không tạo start-all hoặc launcher mới.
- Nêu project phải đang hoạt động, preflight cần cấu hình quản trị, runtime-only
  kiểm tra qua service sau khi chạy. PID trả về chưa phải bằng chứng health đạt.
- Thêm kiểm tra health với schema version 5, đăng nhập/F5, worker, vị trí PDF,
  tài khoản demo hiện hành và cách dừng riêng các PID/container, giữ dữ liệu.
- Không dùng migrate/copy/restore/seed Supabase làm lệnh khởi động thường ngày;
  không mô tả dữ liệu local/cloud tự đồng bộ hoặc pull code là có PDF/database.

## Contract và giới hạn

Không đổi code, API, schema, cấu hình thật hoặc dữ liệu. Các command trong README
là hướng dẫn vận hành, đã đối chiếu với scripts hiện có và contract HTTP. File mẫu
chỉ được sao chép khi file riêng chưa có; không ghi đè cấu hình đã điền. Không đọc
file .env thật, khởi động/dừng service, chạy migration, tạo tài khoản hoặc liên hệ
Supabase/OpenRouter trong lần cập nhật tài liệu này.

Database local trống không tự có tài khoản/demo của Supabase. Các seeder Teacher/
Student hiện là opt-in và cần Admin đã có; không khẳng định có bootstrap Admin tự động.
Phần hướng dẫn Supabase phục vụ project đã provision; project mới theo quy trình riêng.

## Kiểm tra và bàn giao

- Đối chiếu tên service, cổng, args và biến với README service, script database/
  storage/Supabase, file mẫu public và docs/api-plan.md.
- Parse **19 khối PowerShell** trong README bằng PowerShell AST: **0 lỗi cú pháp**.
- Kiểm tra **16 liên kết file local** của README: **0 liên kết hỏng**.
- `git diff --check`: đạt.
- Chỉ sửa Markdown nên không chạy lại build/unit/E2E hoặc các command vận hành thật.

File bàn giao: README root, mục lục specs và SPEC-32. Chưa commit/push trong lượt này.
