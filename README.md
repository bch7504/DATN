# StudyFlow

**Hệ thống hỗ trợ học tập và ôn luyện ứng dụng Trí tuệ Nhân tạo**

Next.js Web gọi Java Spring Boot; Java quản lý nghiệp vụ và gọi Python AI Service.
Java dùng schema `app`, Python dùng schema `ai` cùng pgvector. PDF và ảnh trích từ
PDF nằm trong Object Storage; database giữ metadata, nội dung đã lập chỉ mục và vector.

## Chọn một trong hai cách chạy

| Cách chạy | Database và PDF | Dùng khi nào |
|---|---|---|
| [A. Local hoàn toàn](#a-chạy-hoàn-toàn-local) | PostgreSQL/pgvector và S3-compatible trong Docker trên máy | Phát triển với dữ liệu riêng trên máy |
| [B. Local kết nối Supabase](#b-chạy-local-kết-nối-supabase) | PostgreSQL/pgvector và Storage dùng chung trên Supabase | Dùng lại tài khoản, lớp, PDF và embedding đã chuyển lên Supabase |

Hai cách đều chạy **Web + Java + AI API + worker trên máy của bạn**. Cách B chưa
phải deploy ứng dụng lên Internet. Dữ liệu local và Supabase độc lập, không tự đồng bộ.
Để xem dữ liệu demo dùng chung hiện có, chọn **B**.

Mỗi service chạy riêng; repository không có lệnh `start-all`. Trước khi đổi cách
chạy, dừng Backend, AI API và worker cũ để không trùng cổng hoặc ghi nhầm database.

## Chuẩn bị chung — lần đầu hoặc khi dependency thay đổi

Các lệnh dưới đây dùng PowerShell trên Windows. Ví dụ repository ở `E:\DATN`;
đổi đường dẫn này nếu clone ở thư mục khác. Mỗi terminal mới bắt đầu tại root repository.

Cần Git, Node.js/npm tương thích Next.js 16, JDK 17 trở lên, uv và Docker Desktop.
Maven đã có wrapper; Python dùng môi trường `.venv` riêng tại `services/ai`.

```powershell
Set-Location "E:\DATN"

Push-Location apps/web
npm.cmd ci
Pop-Location

Push-Location services/ai
uv sync --dev --python 3.12
Pop-Location
```

Nếu đã cài dependency và code không đổi lockfile thì bỏ qua bước cài đặt này.
Mở Docker Desktop trước khi chạy container. Lệnh Compose luôn chỉ rõ
`--env-file infrastructure/docker/database.defaults` để không tự nạp `.env` của repo.

## A. Chạy hoàn toàn local

### A1. Chuẩn bị cấu hình AI — một lần

Tạo `.env` từ mẫu nếu chưa có, rồi tự điền `OPENROUTER_API_KEY` trong file riêng đó.
Không ghi đè `.env` đã có và không điền khóa thật vào `.env.example`.

```powershell
Set-Location "E:\DATN"
if (-not (Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.example -Destination .env
}
```

Python tự nạp `.env` ở root, biến môi trường của tiến trình có ưu tiên cao hơn.
**Java không tự nạp file này**: terminal Java phải đặt các biến ở A3.
Để AI hoạt động cần key và model/embedding hợp lệ; chạy local không có nghĩa LLM
hoặc embedding chạy offline. Các giá trị `*_local_only` dưới đây chỉ dành cho máy local.

### A2. Khởi động hạ tầng local và cập nhật schema

Chạy ở root repository:

```powershell
Set-Location "E:\DATN"

powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/database.ps1 start
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/database.ps1 migrate
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/storage.ps1 start

docker compose --env-file infrastructure/docker/database.defaults `
  -f infrastructure/docker/compose.database.yml `
  up -d --wait mailpit presentation-converter
```

`database.ps1 migrate` chạy Flyway cho `app` và Alembic cho `ai`; lần đầu hoặc sau
khi pull migration mới cần chạy. Các lần sau có thể bỏ qua nếu schema không đổi.
Dừng tại đây nếu migration báo lỗi; không sửa hoặc xóa migration đã áp dụng.

Database ở cổng `5433`, Storage ở `8333`, Mailpit ở `1025/8025` và Gotenberg
chuyển PPTX sang PDF ở `3001`. PDF nằm trong volume `studyflow-object-data`,
database trong `studyflow-postgres-data`; dừng container không xóa hai volume này.

### A3. Terminal Java Backend

Dùng một PowerShell mới; giữ terminal mở trong lúc sử dụng:

```powershell
Set-Location "E:\DATN"
$env:SPRING_PROFILES_ACTIVE = "local"
$env:SPRING_FLYWAY_ENABLED = "false"
$env:DATABASE_URL = "jdbc:postgresql://127.0.0.1:5433/studyflow?currentSchema=app"
$env:DATABASE_USERNAME = "studyflow_app"
$env:DATABASE_PASSWORD = "studyflow_app_local_only"
$env:JWT_SECRET = "studyflow-local-jwt-secret-minimum-32-characters"
$env:MAIL_HOST = "127.0.0.1"
$env:MAIL_PORT = "1025"
$env:MAIL_FROM = "no-reply@studyflow.local"
$env:AI_SERVICE_ENABLED = "true"
$env:AI_SERVICE_URL = "http://127.0.0.1:8001"
$env:AI_SERVICE_TOKEN = "studyflow-local-ai-token"
$env:AI_ALLOW_INSECURE_LOCAL_STORAGE_URL = "true"
$env:STORAGE_ENABLED = "true"
$env:STORAGE_ENDPOINT = "http://127.0.0.1:8333"
$env:STORAGE_REGION = "us-east-1"
$env:STORAGE_BUCKET = "studyflow-documents"
$env:STORAGE_ACCESS_KEY = "studyflow_storage_local_access"
$env:STORAGE_SECRET_KEY = "studyflow_storage_local_secret"
$env:PRESENTATION_CONVERTER_ENABLED = "true"
$env:PRESENTATION_CONVERTER_URL = "http://127.0.0.1:3001"

Set-Location services/backend
.\mvnw.cmd "-Dspring-boot.run.profiles=local" spring-boot:run
```

Flyway tự động được tắt vì A2 đã cập nhật schema trước khi Java khởi động. Profile
`local` cấu hình SMTP Mailpit và cookie HTTP cho localhost/127.0.0.1.
Nếu đã đổi mật khẩu/khóa của hạ tầng local, dùng đúng các giá trị riêng thay cho mẫu.

### A4. Terminal Python AI API

```powershell
Set-Location "E:\DATN"
$env:AI_DATABASE_URL = "postgresql+psycopg://studyflow_ai:studyflow_ai_local_only@127.0.0.1:5433/studyflow?connect_timeout=5&options=-csearch_path%3Dai%2Cpublic"
$env:INTERNAL_SERVICE_TOKEN = "studyflow-local-ai-token"
$env:STORAGE_ENDPOINT = "http://127.0.0.1:8333"
$env:AI_ALLOW_INSECURE_LOCAL_STORAGE_URL = "true"

Set-Location services/ai
uv run uvicorn app.asgi:app --host 127.0.0.1 --port 8001 --no-access-log
```

Các biến trên buộc AI dùng database/Storage local, kể cả khi `.env` cũ đang giữ
cấu hình khác. Key và model OpenRouter vẫn lấy từ `.env` hoặc môi trường riêng.

### A5. Terminal Python worker

Worker cần chạy riêng để xử lý PDF chờ lập chỉ mục. Terminal mới phải đặt lại các
biến local, không kế thừa biến đã đặt trong terminal AI API:

```powershell
Set-Location "E:\DATN"
$env:AI_DATABASE_URL = "postgresql+psycopg://studyflow_ai:studyflow_ai_local_only@127.0.0.1:5433/studyflow?connect_timeout=5&options=-csearch_path%3Dai%2Cpublic"
$env:INTERNAL_SERVICE_TOKEN = "studyflow-local-ai-token"
$env:STORAGE_ENDPOINT = "http://127.0.0.1:8333"
$env:AI_ALLOW_INSECURE_LOCAL_STORAGE_URL = "true"

Set-Location services/ai
uv run python -m app.workers.documents
```

### A6. Terminal Web

```powershell
Set-Location "E:\DATN\apps\web"
$env:NEXT_PUBLIC_API_URL = "http://127.0.0.1:8088/api/v1"
npm.cmd run dev -- --hostname 127.0.0.1
```

Mở **http://127.0.0.1:3000/login**. Web chỉ gọi Java ở `8088`.
Xem OTP local tại **http://127.0.0.1:8025**. Student đăng ký bằng email có miền
`stu.ptit.edu.vn`, xác minh OTP rồi mới đăng nhập được.

Database local mới chỉ có schema, không tự có dữ liệu Supabase hoặc các tài khoản
demo đã công bố ở phần B. Các bộ nạp Teacher/Student là opt-in và cần Admin hiện có;
không coi chúng là bước bootstrap Admin cho database trống. Nếu giữ volume local
cũ, dùng tài khoản và dữ liệu của chính volume đó.

## B. Chạy local kết nối Supabase

### B1. Cấu hình riêng — chuẩn bị một lần

Project Supabase phải đang hoạt động, đã có schema `app`/`ai`, extension pgvector,
hai role runtime và bucket private `studyflow-documents`. PDF, ảnh Quiz và embedding
đã có trên cloud được dùng lại; không cần khởi động PostgreSQL/S3 Docker local.

| Trường hợp | File cấu hình ở root | Cách chuẩn bị |
|---|---|---|
| Máy hiện tại đã chuyển dữ liệu | `.env.supabase` | Dùng lại file riêng đã điền và đã có các biến runtime |
| Máy thành viên khác | `.env.supabase.runtime` | Sao chép mẫu runtime, nhận giá trị qua kênh riêng |

Trên máy thành viên, chỉ tạo mẫu nếu file chưa có:

```powershell
Set-Location "E:\DATN"
if (-not (Test-Path -LiteralPath .env.supabase.runtime)) {
    Copy-Item -LiteralPath infrastructure/supabase/runtime/.env.example `
      -Destination .env.supabase.runtime
}
```

Sau đó tự điền file riêng. Template runtime không có mật khẩu quản trị. Các tên
biến cần đủ cho launcher:

```text
DATABASE_URL, DATABASE_USERNAME, DATABASE_PASSWORD
AI_DATABASE_URL, JWT_SECRET
INTERNAL_SERVICE_TOKEN, AI_SERVICE_TOKEN
STORAGE_ENDPOINT, STORAGE_REGION, STORAGE_BUCKET
STORAGE_ACCESS_KEY, STORAGE_SECRET_KEY
```

`AI_SERVICE_TOKEN` phải bằng `INTERNAL_SERVICE_TOKEN`. Session pooler dùng username
`studyflow_app.<project-ref>` cho Java và `studyflow_ai.<project-ref>` trong URL Python,
TLS bắt buộc; mật khẩu trong URL Python phải được URL-encode. Lấy đúng host từ
**Connect → Session pooler** của project, không tự suy ra host theo vùng.

`SUPABASE_DB_*` là cấu hình quản trị/chuyển dữ liệu, không thay thế các biến runtime.
File `.env.supabase` mới sao chép từ mẫu quản trị chưa đủ để chạy nếu chưa provision
hai role và điền phần runtime. Không dùng mật khẩu role `postgres` thay cho mật khẩu
hai role runtime.

AI vẫn cần `OPENROUTER_API_KEY` và model trong `.env` ở root hoặc môi trường của
terminal khởi chạy. Launcher chỉ nạp các biến runtime được liệt kê ở trên; thêm key
OpenRouter vào `.env.supabase` không khiến launcher tự chuyển key đó sang Python.
Các biến trong môi trường tiến trình ghi đè `.env` của AI.

### B2. Mỗi lần chạy — kiểm tra Supabase và dịch vụ phụ trợ

Mở project trong Supabase Dashboard. Nếu project đang tạm dừng, chọn **Resume** và
chờ hoạt động trở lại trước khi chạy Java/worker.

Trên máy đã có file `.env.supabase` đầy đủ cấu hình quản trị, có thể kiểm tra chỉ đọc:

```powershell
Set-Location "E:\DATN"
& services/ai/.venv/Scripts/python.exe scripts/supabase_check.py --config .env.supabase
if ($LASTEXITCODE -ne 0) {
    throw "Supabase chua san sang; kiem tra project va cau hinh truoc khi chay service."
}
```

Kết quả cần có `database=OK`, `storage=OK`. Công cụ này cần `SUPABASE_DB_*`; **không
áp dụng trực tiếp cho file runtime-only của thành viên**. Với file runtime-only,
kiểm tra Backend/AI và luồng đăng nhập sau khi khởi động ở B3–B5.

Mailpit và dịch vụ chuyển PPTX vẫn chạy local:

```powershell
Set-Location "E:\DATN"
docker compose --env-file infrastructure/docker/database.defaults `
  -f infrastructure/docker/compose.database.yml `
  up -d --wait mailpit presentation-converter
```

### B3. Khởi động AI API, worker và Java bằng cấu hình cloud

Chạy trong một PowerShell tại root; dùng cùng terminal này để giữ các PID trả về:

```powershell
Set-Location "E:\DATN"
$supabaseConfig = ".env.supabase"
# May thanh vien: doi dong tren thanh ".env.supabase.runtime".

$aiLaunch = & services/ai/.venv/Scripts/python.exe scripts/supabase_run.py `
  --config $supabaseConfig --service ai | ConvertFrom-Json
$aiLaunch

$workerLaunch = & services/ai/.venv/Scripts/python.exe scripts/supabase_run.py `
  --config $supabaseConfig --service worker | ConvertFrom-Json
$workerLaunch

$backendLaunch = & services/ai/.venv/Scripts/python.exe scripts/supabase_run.py `
  --config $supabaseConfig --service backend | ConvertFrom-Json
$backendLaunch
```

Launcher mở từng service ẩn, trả `service` và `launcher_pid`; không in mật khẩu/khóa.
PID chỉ xác nhận đã tạo tiến trình, **chưa xác nhận service khởi động thành công**;
tiếp tục kiểm tra health ở phần dưới. Không chạy lại khi tiến trình cũ còn hoạt động.

Launcher dùng profile HTTP `local` cho Web trên máy nhưng datasource/Storage vẫn là
Supabase; `local` ở đây không có nghĩa dùng database Docker. Launcher tắt Flyway,
các bộ nạp tài khoản local và dữ liệu sinh viên thử nghiệm. Nó không chạy migration,
không sao chép dữ liệu và không xóa volume.

### B4. Terminal Web

```powershell
Set-Location "E:\DATN\apps\web"
$env:NEXT_PUBLIC_API_URL = "http://127.0.0.1:8088/api/v1"
npm.cmd run dev -- --hostname 127.0.0.1
```

Mở **http://127.0.0.1:3000/login**. Frontend vẫn gọi Java local; không trỏ
`NEXT_PUBLIC_API_URL` vào Supabase, Python, database hay Storage.

### B5. Tài khoản demo dùng chung đã ghi nhận

| Vai trò | Tài khoản | Mật khẩu demo |
|---|---|---|
| Giảng viên C — Kỹ thuật số | `teacher.c@ptit.edu.vn` | `StudyFlow@123` |
| Sinh viên giữ dữ liệu demo | `student.local@stu.ptit.edu.vn` | `StudyFlow@123` |
| Admin | `admin.local` | `StudyFlow@123` |

Giảng viên A–G dùng `teacher.a@ptit.edu.vn` đến `teacher.g@ptit.edu.vn`;
Sinh viên A–J dùng `student.a@stu.ptit.edu.vn` đến `student.j@stu.ptit.edu.vn`.
Các tài khoản A–J không tự được ghi danh. Xem danh sách môn tại
[Backend README](services/backend/README.md). Tài khoản/mật khẩu trên chỉ dành cho
dữ liệu demo; đây không phải tài khoản Supabase Dashboard hoặc mật khẩu database.
Không giả định database local mới hoặc project Supabase mới cũng có các tài khoản này.

Project mới cần một lần provision/migrate được kiểm soát riêng; đọc
[hướng dẫn Supabase](infrastructure/supabase/README.md). **Không chạy lại
`supabase_migrate.py --apply`, restore hoặc seed để khởi động project đang có dữ liệu.**
Nâng schema cloud do một đầu mối quản trị thực hiện, không chạy tự động ở mỗi máy.

## Kiểm tra sau khi chạy — áp dụng cả A và B

Chờ Java/Python khởi động xong rồi chạy ở PowerShell khác:

```powershell
Invoke-RestMethod http://127.0.0.1:8088/actuator/health
(Invoke-WebRequest http://127.0.0.1:3000/login -UseBasicParsing).StatusCode
Invoke-RestMethod http://127.0.0.1:3001/health
```

Mong đợi Backend `status=UP`, trang login HTTP `200`, converter hoạt động.
AI health yêu cầu Bearer token nội bộ và schema version **5**. Nhập token tương ứng
với cách chạy đang dùng, không in token ra terminal:

```powershell
$healthToken = Read-Host "Nhap INTERNAL_SERVICE_TOKEN cua AI" -AsSecureString
$healthCredential = New-Object System.Net.NetworkCredential("token", $healthToken)
$aiHeaders = @{
    Authorization = "Bearer " + $healthCredential.Password
    "X-Request-Id" = "manual-health-check"
    "X-Schema-Version" = "5"
}
try {
    Invoke-RestMethod -Headers $aiHeaders http://127.0.0.1:8001/internal/v1/health
} finally {
    $aiHeaders.Clear()
    Remove-Variable healthToken, healthCredential, aiHeaders
}
```

Local theo mẫu dùng `studyflow-local-ai-token`; Supabase dùng token trong cấu hình
riêng. AI cần `UP/READY`; `READY` phản ánh đủ cấu hình, không thay thế kiểm tra
kết nối/grounding. Worker không có cổng HTTP: kiểm tra PID đang chạy và việc tài liệu
chuyển sang READY khi upload. Không có worker thì job index có thể nằm chờ.

Web đã xử lý hostname loopback để tránh lệch cookie giữa localhost/127.0.0.1;
vẫn nên dùng thống nhất link `127.0.0.1` ở trên. Xác nhận thêm đăng nhập và F5 giữ phiên.

## Dừng và đổi cách chạy

- Service chạy trực tiếp trong terminal (A và Web): `Ctrl+C` ở terminal tương ứng.
- Service Supabase chạy ẩn (B3): dùng đúng `launcher_pid` đã trả về, dừng cả cây
  tiến trình của riêng service. Ví dụ trong chính terminal B3:

```powershell
taskkill /PID $backendLaunch.launcher_pid /T
taskkill /PID $workerLaunch.launcher_pid /T
taskkill /PID $aiLaunch.launcher_pid /T
```

Nếu đã đóng terminal B3, xác định PID đúng trước khi dừng; không dừng tất cả tiến
trình `java`, `python` hoặc `node` trên máy. Nếu tiến trình không dừng được bằng
`taskkill /T`, chỉ thêm `/F` cho đúng PID của service đó. Khi cần dừng container local:

```powershell
Set-Location "E:\DATN"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/database.ps1 stop
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/storage.ps1 stop
docker compose --env-file infrastructure/docker/database.defaults `
  -f infrastructure/docker/compose.database.yml `
  stop mailpit presentation-converter
```

Không xóa Docker volume để dừng dự án. Khi chuyển A ↔ B, mở terminal mới và chạy
đúng bộ biến của cách đó. Dữ liệu mới trên Supabase không tự về local và ngược lại;
giữ nguyên nơi đang lưu dữ liệu nếu chưa có phương án đối soát/chuyển dữ liệu.

## Lỗi thường gặp

| Triệu chứng | Kiểm tra và xử lý |
|---|---|
| `npm.ps1 cannot be loaded` | Dùng `npm.cmd` trong PowerShell |
| `Bạn cần đăng nhập...` ngay sau login | Dùng link 127.0.0.1, tải lại Web; kiểm tra Java `UP` và profile `local` |
| Supabase `Tenant/User ... not found` | Kiểm tra trạng thái project, host và username có hậu tố project-ref theo Connect; không reset mật khẩu hoặc chuyển sang DB local để thử mò |
| Supabase Storage 5xx hoặc DB không kết nối | Kiểm tra Dashboard, chờ project hoạt động; chạy lại preflight nếu dùng cấu hình quản trị |
| Launcher trả PID nhưng Java không có health | Tiến trình có thể đã thoát; kiểm tra kết nối/schema/config, không chạy thêm bản trùng cổng |
| `Runtime configuration is not prepared` | Thiếu các biến runtime ở B1; mẫu quản trị và mẫu runtime có mục đích khác nhau |
| AI chưa READY hoặc thiếu key | Cấp OpenRouter key ở `.env`/môi trường AI, kiểm tra AI_DATABASE_URL, Storage và token Java/Python trùng nhau |
| PDF chờ xử lý | Kiểm tra worker đúng database và cấu hình embedding; không chỉ chạy AI API |
| PPTX chưa chuyển được | Kiểm tra Gotenberg cổng 3001 và bật PRESENTATION_CONVERTER_ENABLED cho Java |
| Không thấy PDF/tài khoản demo cũ | Kiểm tra đang chọn A hay B; pull code không sao chép database hoặc PDF |
| Không nhận OTP local | Xem Mailpit tại http://127.0.0.1:8025; đăng ký dùng đúng miền stu.ptit.edu.vn |
| Trùng cổng | Dừng đúng tiến trình cũ ở 3000/8088/8001 trước khi chạy lại; cổng 3001 dành cho converter |

## Kiểm thử khi sửa code

Các kiểm thử sau dùng môi trường/fixture theo từng service; không coi Supabase
đang dùng là database kiểm thử và không chạy seed/E2E ghi dữ liệu vào đó.

```powershell
Set-Location "E:\DATN\apps\web"
npm.cmd test
npm.cmd run lint
npm.cmd exec tsc -- --noEmit --incremental false
```

```powershell
Set-Location "E:\DATN\services\backend"
.\mvnw.cmd test
```

```powershell
Set-Location "E:\DATN\services\ai"
uv run ruff check .
uv run ruff format --check .
uv run pytest
```

Java integration test cần Docker cho PostgreSQL cách ly. Xem
[Web tests](apps/web/tests/README.md), [Backend tests](services/backend/src/test/java/com/studyflow/README.md)
và [AI README](services/ai/README.md) để chọn kiểm tra phù hợp.

## Tài liệu chính

- [Quy tắc agents](AGENTS.md)
- [Đặc tả chức năng](docs/specs/README.md)
- [Demo flow](docs/demo-flow.md)
- [Kiến trúc](docs/architecture.md)
- [API contract](docs/api-plan.md)
- [Database plan](docs/database-plan.md)
- [Web README](apps/web/README.md)
- [Backend README](services/backend/README.md)
- [AI README](services/ai/README.md)
- [Docker local](infrastructure/docker/README.md)
- [Supabase dùng chung](infrastructure/supabase/README.md)

Các file `.env`, `.env.supabase`, `.env.supabase.runtime`, key, PDF đã tải lên và
snapshot không nằm trong Git. Chỉ đặt biến `NEXT_PUBLIC_*` dành cho Java public API
ở Web; không đưa khóa database, Storage hoặc model lên trình duyệt.
