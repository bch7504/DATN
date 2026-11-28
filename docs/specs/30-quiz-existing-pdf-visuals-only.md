# SPEC-30 — Quiz chỉ dùng hình và biểu đồ có sẵn trong PDF

Ngày thực hiện: 28/11/2026.

## Yêu cầu và hiện trạng

Theo yêu cầu của người dùng, không tự sinh ảnh để làm Quiz. Chỉ sử dụng hình/biểu đồ
đã có trong PDF được cấp quyền. Kiểm tra mã hiện tại cho thấy không có lời gọi dịch vụ
sinh ảnh: Python chọn imageEvidenceId, Java render/cắt trang PDF gốc thành PNG. Lần này
làm rõ và siết quy tắc để model không đưa ảnh ngoài hoặc mã vẽ vào trường văn bản.

## Phạm vi thay đổi

- Prompt sinh Quiz có nguồn yêu cầu chỉ chọn hình/biểu đồ có sẵn trong evidence của PDF,
  không sinh, vẽ lại, dựng lại hoặc tải ảnh ngoài. Alt text là mô tả ảnh nguồn, không phải
  prompt vẽ. Nếu không có hình phù hợp, tạo câu độc lập bằng chữ với image null hoặc
  trả NO_EVIDENCE khi không đủ căn cứ; không tạo câu phụ thuộc một hình chưa tồn tại.
- Schema câu hỏi PDF-grounded chặn Markdown/HTML nhúng ảnh, data-image, SVG và khối mã
  Mermaid/Graphviz/PlantUML/TikZ trong câu hỏi, phương án, giải thích và alt text.
- Giữ kiểm tra grounding sẵn có: ID ảnh phải thuộc evidence được truy xuất, có caption
  hình và đồng thời được câu hỏi trích dẫn. Model không được gửi URL/base64/byte ảnh hay
  tự chọn document/version/page/bbox. Không đổi thuật toán Vision để đọc hình trong PDF.
- Java tiếp tục render nguyên nội dung từ đúng PDF nguồn; không vẽ thêm nội dung.
  Thêm kiểm thử PDF vector tổng hợp có hai vùng màu để đối chiếu pixel của ảnh toàn
  trang và vùng cắt, ngoài test giới hạn pixel và kiểm tra scope hiện có.
- Không thay giao diện, lifecycle/chấm Quiz, database schema, dữ liệu đang lưu hoặc
  các ảnh Quiz cũ. Không tự thay/xóa dữ liệu trên Supabase.

## Lưu trữ

Hình/biểu đồ gốc nằm trong PDF ở bucket private studyflow-documents. Chỉ khi một câu
Quiz cần hình, Java tạo bản render/cắt từ PDF vào quiz-images/... trong Object Storage.
Database lưu metadata document/version/page/bbox và object key; schema ai lưu chunk,
mô tả hình đã đọc và embedding. Không có kho ảnh do AI sinh.

## Contract

- Args/input: QuizGenerationArgs có số câu 1–30, độ khó và chủ đề tùy chọn; evidence là
  các chunk trong phạm vi Java đã cấp quyền. Provider chỉ được chọn imageEvidenceId
  thuộc evidence hình đã trích dẫn; imageAltText 1–300 ký tự, hai trường cùng có/cùng null.
- Output: MCQ_SINGLE với bốn lựa chọn và một đáp án đúng; image reference tin cậy hoặc
  null. Python không trả tệp ảnh. Java lưu PNG trích nguồn và trả image ID/URL Java.
- Errors: schema/grounding không hợp lệ bị từ chối theo lỗi provider-output hiện hành;
  không âm thầm bỏ ảnh để lưu câu phụ thuộc hình. Render nguồn thất bại vẫn trả
  QUIZ_IMAGE_MATERIALIZATION_FAILED; không có phương án gọi AI vẽ thay thế.
- Không đổi JSON wire shape, schema version 5, HTTP status hoặc public/internal endpoint.

## Kiểm tra và bàn giao

- `services/ai/.venv/Scripts/python.exe -m pytest tests/test_grounded_generation.py
  tests/test_openrouter_adapter.py tests/test_ai_operation_api.py` từ services/ai:
  **65 test đạt**. Bao gồm ảnh nguồn hợp lệ, image null với câu chỉ có chữ, evidence
  không có hình bị từ chối, 28 ca ảnh nhúng/mã vẽ ở các trường văn bản, bốn ca media
  field ngoài schema, provider trả ảnh nhúng bị từ chối và các internal API hiện có.
- Ruff check và format check đạt cho bốn file Python đã sửa.
- Maven chạy `QuizImageMaterializerTest,AiQuizServiceTest` với build directory riêng
  `.runtime/quiz-source-only-check`: **12 test đạt, không bỏ qua**. Kiểm tra pixel hai
  vùng màu có sẵn trong PDF ở cả ảnh toàn trang và crop; giữ test giới hạn raster,
  tham chiếu ảnh hợp lệ và ảnh ngoài citation bị từ chối.
- `git diff --check` đạt cho các file của lượt này.

Chỉ dùng fixture tổng hợp và HTTP transport giả, không đọc PDF thật hoặc gọi
provider/Storage live. Cần khởi động lại AI service để prompt/schema mới có hiệu lực;
không sửa Java production code nên không cần deploy Java riêng cho quy tắc bổ sung
này. Chưa nghiệm thu live, chưa commit/push trong lượt này.
