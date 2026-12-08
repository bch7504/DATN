# SPEC-40: Đưa nội dung được chọn trên slide vào AI Tutor

Ngày chốt kế hoạch và triển khai: 08/12/2026. Trạng thái: **Đã triển khai Frontend và kiểm thử bằng fixture; public/internal API giữ nguyên**.

## Mục tiêu và hiện trạng

Student khoanh tròn, tô sáng hoặc chọn chữ trên slide thì nội dung tương ứng tự hiện trong AI Tutor để đặt câu hỏi. Màu phủ phải nhạt để vẫn đọc rõ chữ. Việc chọn vùng chỉ chuẩn bị ngữ cảnh, không tự gửi câu hỏi hoặc phát sinh lời gọi model.

Hiện `SlideCanvas` có chọn/copy chữ, ellipse, highlight, pen và eraser; dấu riêng theo Student/document version/page được Java lưu qua API annotations. Highlight đang có opacity 0.3. Lớp chữ của Viewer đã có `{pageNumber,pageWidth,pageHeight,items:[{text,x,y,width,height}]}`. `SlideCanvas` chưa phát sự kiện chọn nội dung cho Tutor; `askTutor` chỉ gửi `{question}`, tối đa 2.000 ký tự, tới Java. Dấu vẽ tự nó không phải evidence của AI.

## Giao diện và luồng sử dụng dự kiến

1. Student mở công cụ, chọn **Khoanh tròn**, **Tô sáng** hoặc **Chọn chữ**.
2. Khi hoàn tất cử chỉ hợp lệ, Viewer lấy chữ từ đúng trang và vùng đang chọn. Hủy cử chỉ không tạo ngữ cảnh.
3. Nếu Tutor đang đóng, mở Tutor và đặt thẻ **Nội dung đã chọn · Trang N** ngay phía trên ô nhập. Hiện nguyên văn đoạn lấy được; đoạn dài có mở rộng/thu gọn, cùng nút **Bỏ chọn** và **Chọn lại trên slide**. Không đẩy thẻ lên lịch sử như một câu hỏi đã gửi.
4. Vùng mới thay thế thẻ ngữ cảnh chưa gửi trước đó; không tự cộng dồn mọi nét đã vẽ hoặc tự lấy toàn bộ dấu cũ khi mở tài liệu. Nội dung câu hỏi Student đang nhập được giữ nguyên. Có thông báo nhẹ nếu ngữ cảnh được thay.
5. Student nhập yêu cầu, ví dụ “Giải thích công thức này”, rồi bấm **Gửi**. Câu hỏi hiện ngay trong chat kèm đoạn đã chọn; đang chờ vẫn giữ trạng thái như Tutor hiện hành.
6. Java kiểm quyền và dựng scope như hiện tại; Python tìm bằng chứng ở trang hiện tại, cùng bài giảng rồi tài liệu hỗ trợ được phép. Nội dung chọn là một phần truy vấn của Student, không phải nguồn được tin cậy hoặc chỉ dẫn hệ thống. Thiếu bằng chứng vẫn trả `NO_EVIDENCE`.
7. Gửi thành công xóa thẻ chờ, giữ lại ngữ cảnh trong tin nhắn đã gửi. Gửi lỗi giữ cả câu hỏi và thẻ để thử lại. Xóa/tẩy/hoàn tác nét đang gắn với thẻ chưa gửi thì bỏ thẻ đó; lịch sử câu hỏi đã gửi không đổi. Bút vẽ vẫn là ghi dấu, không suy diễn nét bút thành vùng chữ trong đợt này.

Đổi trang hoặc document/version sẽ bỏ ngữ cảnh chưa gửi và thông báo ngắn để tránh hỏi nhầm trang; giữ câu hỏi nhập tay. Câu hỏi đang gửi gắn cố định với trang lúc gửi, không đổi theo trang mới. Khung slide/chat tiếp tục cuộn riêng và giữ thanh công cụ, ô nhập cố định.

## Độ rõ của vùng tô và cách lấy nội dung

- Dùng tô sáng vàng nhạt mặc định; opacity dự kiến 0.18, màu tối tối đa 0.15. CSS chọn chữ dùng nền tương tự. Nét ellipse không phủ nền. Đánh giá trên slide nền trắng và nền màu trước khi chốt.
- Dấu highlight cũ có thể được giới hạn opacity khi hiển thị để dễ đọc; không tự ghi lại toàn bộ dữ liệu cũ chỉ vì thay cách hiển thị. Mức lưu mới phải nằm trong contract annotations `[0.15,1]`.
- Tọa độ được chuyển về hệ trang gốc/chuẩn hóa như dấu hiện tại, độc lập zoom và kích thước cửa sổ. Chỉ tính toán sau khi hoàn tất cử chỉ; không gọi API theo mỗi lần di chuột.
- Chọn chữ lấy nội dung của Range nằm trong lớp chữ của trang, không lấy selection ở menu/ô chat. Khoanh/tô lấy các text item giao vùng một cách có ngưỡng, sắp xếp theo dòng rồi trái sang phải; loại trùng các item. Với ellipse phải xét hình ellipse, không lấy mọi chữ ở bốn góc khung bao.
- Text item hiện tại có thể chứa nhiều ký tự; nếu chỉ chọn một phần thì bản đầu có thể lấy thêm chữ lân cận trong cùng item. Thẻ xem trước phải thể hiện đúng phần thực sự sẽ gửi và cho Student chỉnh/bỏ. Không khẳng định trích chính xác từng ký tự nếu nguồn chỉ có hộp chữ lớn. Kiểm thử PDF nhiều cột và công thức trước khi quyết định cần API vị trí từng từ.
- Không tự sửa công thức, suy đoán ký hiệu lỗi hoặc ghép chữ thành kết quả mới. Nếu vùng chỉ là hình/sơ đồ hoặc không lấy được chữ, báo **Vùng này chưa có chữ để trích xuất; hãy nhập câu hỏi về hình trên trang này**. Không OCR, không thêm model thị giác trong đợt này.
- Nếu text-layer đang tải, giữ vùng chọn và hiện **Đang lấy nội dung đã chọn…**; kết quả đến muộn chỉ cập nhật khi document/version/page và mã selection vẫn khớp. Lỗi text-layer không chặn xem slide hoặc hỏi thông thường, có nút thử lấy lại.

## Phạm vi kỹ thuật và contract dự kiến

Đợt đầu chỉ thay Frontend; tái sử dụng Java API hiện có và không tạo bảng/migration mới. Không sửa quy tắc quyền, lưu annotations hoặc pipeline RAG. Không gửi ảnh chụp vùng chọn ra model.

### Dữ liệu Frontend

`TutorSelection` dự kiến gồm:

- `selectionId: string` bắt buộc, mã duy nhất cho cử chỉ/ngữ cảnh; `markId?: string` nếu xuất phát từ nét vẽ.
- `documentId: string`, `documentVersion: number`, `pageNumber: number`: bắt buộc; version/trang nguyên dương, lấy từ trạng thái tài liệu đã được Java cấp.
- `kind: "ellipse" | "highlight" | "text"` bắt buộc.
- `bounds: {x:number,y:number,width:number,height:number}` bắt buộc, hữu hạn và chuẩn hóa trong trang; với text selection nhiều dòng có thể lưu danh sách `rects` theo cùng schema.
- `text: string` bắt buộc với trạng thái sẵn sàng; giữ dấu tiếng Việt và công thức nguồn.
- `state: "loading" | "ready" | "empty" | "error"` để hiển thị rõ tiến trình; không dùng state lỗi như nội dung câu hỏi.

### Hàm/callback cần triển khai

| Hàm | args/input | output và side effect | errors/cách xử lý |
|---|---|---|---|
| `extractTutorSelection(...)` | Text-layer của đúng trang; loại vùng và tọa độ chuẩn hóa bắt buộc; chỉ dùng chữ Java đã trả cho Viewer | Kết quả có kiểu phân biệt `ready/empty/unavailable`, text và các hộp chữ đã chọn; không network, không sửa nguồn | Tọa độ không hợp lệ hoặc sai trang: từ chối; không có chữ: `empty`; chưa có lớp chữ: `unavailable` |
| `onTutorSelectionChange(selection)` | `TutorSelection | null`, callback bắt buộc từ trang Viewer; `null` để bỏ ngữ cảnh | `void`; cập nhật thẻ và mở Tutor khi có selection mới; giữ câu hỏi nhập tay | Kết quả cũ/sai document/version/page bị bỏ qua; không tự gửi câu hỏi |
| `composeTutorQuestion(question, selection)` | Câu hỏi nhập tay không rỗng; selection sẵn sàng hoặc `null`; cùng document/version/page | Kết quả có kiểu phân biệt `valid/invalid`; chuỗi câu hỏi gồm đoạn chọn và yêu cầu của Student, tổng tối đa 2.000 ký tự | Quá dài: báo tại form và cho thu hẹp vùng/rút câu hỏi; không âm thầm cắt nội dung; selection cũ/sai trang: yêu cầu chọn lại |

Mỗi hàm khi triển khai phải có signature TypeScript và mô tả input/output/error. Không gọi thêm một chuỗi hàm trung gian nếu chỉ chuyển dữ liệu giữa hai component.

### API được giữ nguyên trong đợt đầu

- `GET .../slides/{pageNumber}/text-layer`: lấy lớp chữ có tọa độ, đúng quyền Viewer.
- `GET/PUT .../pages/{pageNumber}/annotations`: lưu dấu như hiện tại, không lưu kết quả AI vào annotations.
- `POST /api/v1/student/materials/{documentId}/pages/{pageNumber}/tutor`, body `{question: string}`: gộp đoạn chọn vào câu hỏi, tổng từ 1 đến 2.000 ký tự; response/error schema và status code giữ nguyên. Java vẫn coi toàn bộ câu hỏi là input không tin cậy.
- Không thêm `selectedText` hoặc `region` vào payload mà Java chưa nhận. Lịch sử hiện tại sẽ lưu câu hỏi đã gộp; sau tải lại vẫn đọc được ngữ cảnh dưới dạng nội dung câu hỏi, không tuyên bố có metadata selection riêng.

Nếu nghiệm thu cho thấy cần hỗ trợ đoạn dài, truy hồi chính xác theo vùng, công thức hoặc hình ảnh thì phải lập phần mở rộng contract riêng trong `docs/api-plan.md` trước khi sửa Java/Python; không gọi Python/model trực tiếp từ browser. Chưa đưa phần mở rộng đó vào đợt này.

## Thứ tự triển khai và kiểm thử nghiệm thu

1. Hạ độ phủ màu; thêm kiểu selection và helper hình học/trích chữ. Test bằng lớp chữ tổng hợp: vùng đúng/sai, ellipse bỏ chữ góc, nhiều dòng, nhiều cột và không có chữ.
2. Nối sự kiện hoàn tất vùng/chọn chữ từ `SlideCanvas` về Viewer, thêm thẻ ngữ cảnh ở Tutor. Test chọn liên tiếp, chuyển trang/tài khoản/version, text-layer đến muộn, undo/tẩy và giữ prompt đang nhập.
3. Gộp truy vấn có kiểm giới hạn 2.000 ký tự; kiểm trường hợp hợp lệ, rỗng, quá dài; giữ nguyên DTO đáp án và đường kiểm quyền Java. Không phát request AI khi chỉ vẽ/chọn.
4. Browser fixture: khoanh đoạn tiếng Việt → thẻ đúng nội dung/trang; bôi chọn khi zoom 50–250%; đổi kích thước; Tutor đang đóng; vùng không chữ; API lỗi; nội dung dài; keyboard selection; con trỏ/touch; dấu chồng nhau vẫn đọc rõ.
5. Chạy TypeScript, lint, test Frontend và build phù hợp; không dùng PDF/prompt thật làm fixture. Sau đó kiểm tra trực quan với slide đã được phép dùng và ghi rõ kết quả/giới hạn.

## Kết quả hiện tại và bàn giao

Đã đối chiếu `slide-canvas.tsx`, các DTO `SlideTextLayer/SlideMark`, hàm `askTutor` và `docs/api-plan.md` mục Viewer/Tutor. Nội dung phía trên giữ kế hoạch ban đầu; kết quả triển khai ở dưới là trạng thái bàn giao hiện hành.

Việc biên soạn lại tệp slide là công việc tài liệu riêng; theo yêu cầu mới không làm môn Tiếng Anh. Không ghi lịch sử biên soạn slide hoặc chỉnh biểu đồ/báo cáo vào spec hệ thống này.

## Kết quả triển khai

- Thêm kiểu `TutorSelection/SlideSelectionBounds` và helper `slide-tutor-selection.ts`: lọc text item theo vùng, xét hình ellipse thực, sắp xếp dòng/x, loại trùng, giữ ký hiệu nguồn; kiểm scope/trạng thái và tổng 2.000 ký tự trước khi gửi. Partial text item vẫn lấy nguyên item để Student kiểm tra/chỉnh, không khẳng định chính xác từng từ.
- `SlideCanvas` phát selection sau cử chỉ hoàn tất hoặc native Range ở đúng lớp chữ; tự phân giải selection chờ khi text-layer đến muộn. Hủy cử chỉ, bút vẽ và nạp dấu cũ không tự gọi Tutor. Dấu gắn với thẻ bị undo/tẩy/xóa hoặc đổi version sẽ bỏ ngữ cảnh chưa gửi. Opacity mới/hiển thị giới hạn 15–18%, không tự ghi lại marks cũ.
- Viewer mở Tutor và hiện thẻ trên ô hỏi, cho xem/chỉnh/bỏ/chọn lại; nhận biết vùng không chữ, lỗi lớp chữ và cho thử lại. Ảnh trang tải độc lập với text-layer. Chuyển trang bỏ ngữ cảnh nhưng giữ câu hỏi nhập tay; request đang chờ giữ trang lúc gửi.
- Chỉ lúc bấm gửi mới gộp text vào `{question}`; Java/Python vẫn kiểm quyền, retrieval và evidence/citation như trước. Lỗi giữ prompt/context; thành công bỏ đúng context đã gửi, không xóa selection mới hoặc nội dung đã được chỉnh trong lúc chờ.
- Không thêm dependency, API, database migration, OCR hoặc model thị giác. Không dùng nét vẽ làm evidence.

Kiểm tra đã qua: toàn bộ unit Frontend `node --test --test-reporter=dot tests/*.test.cjs`; 7 test logic mới cho vùng/góc ellipse, scope, text và giới hạn 2.000 ký tự; TypeScript; production build Webpack; ESLint không có lỗi (còn cảnh báo native `<img>` dùng cho ảnh trang có xác thực). Browser `--slide-selection-only` dùng fixture kiểm delayed text, preview tự mở, không gọi AI khi chỉ chọn, gửi/retry, undo, chọn chữ native, đổi trang và vùng trống. Các vòng hồi quy Viewer/Tutor/annotations được ghi ở phần kiểm tra cuối lượt nếu có bổ sung.

Giới hạn: không OCR hoặc đọc hình; mức chi tiết trích chữ phụ thuộc hộp text nguồn. Browser test dùng dữ liệu tổng hợp, không gửi prompt thử hoặc ghi nét lên tài liệu thật.

Hồi quy cuối: `--teacher-upload-only`, `--slide-annotations-only` và `--slide-tutor-only` đều qua cùng lượt kiểm tra. Thử selection còn xác nhận giữ đoạn đã chọn khi zoom và chặn quá 2.000 ký tự trước request. Xung đột/quyền chặn annotations cũng bỏ ngữ cảnh chưa gửi, không gắn selection từ trạng thái bị khóa.
