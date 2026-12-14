# StudyFlow Web

Frontend Next.js là giao diện thật cho ba vai trò và chỉ lấy dữ liệu qua Java `/api/v1`; không có chế độ demo lúc chạy. Route/chức năng được mô tả tại [`../../docs/frontend-implementation-plan.md`](../../docs/frontend-implementation-plan.md).

SPEC-13: Admin tạo Giảng viên tại `/admin/users/new`, chọn một môn phụ trách; không đổi vai trò khi sửa tài khoản. Teacher chỉ mở lớp thuộc môn được phân công; kho gồm kho mặc định và kho riêng theo tên. Màn sửa tài khoản bổ sung quyền AI theo SPEC-34. Thanh học kỳ chung đã bỏ cho cả ba vai trò; Dashboard Student chỉ đếm môn từ lớp đã được duyệt tham gia. Xem luồng nền tại [`../../docs/specs/13-admin-teacher-accounts-and-subject-assignment.md`](../../docs/specs/13-admin-teacher-accounts-and-subject-assignment.md).

## Chạy local

Từ thư mục `apps/web`, chạy:

```powershell
npm.cmd run dev
```

Lối tắt `docs/runtime/Start-StudyFlow.ps1` mặc định chạy Next.js bản production đã build. Lần chạy đầu hoặc sau khi sửa mã Web, Start sẽ build lại trước khi mở `/login`. Dùng `-Dev` khi đang sửa giao diện để có hot reload; lần đầu mở mỗi route ở chế độ này có thể chậm hơn. Cả hai chế độ đều gọi cùng Java API và dùng Supabase làm cơ sở dữ liệu.

Lệnh `dev` và `build` được cố định dùng Webpack. Không bỏ cờ này để quay lại Turbopack khi chưa
kiểm chứng, vì Turbopack của Next.js 16.3.6 từng dừng khi xử lý `globals.css` và làm
route `/login` trả HTTP 500 trên môi trường Windows local. Giao diện mặc định mở tại
`http://localhost:3000`.

Khi mở Web bằng `127.0.0.1` thay vì `localhost` (hoặc ngược lại), API client tự
đồng bộ hostname của URL Java nếu cả hai đều là loopback. Cổng, giao thức và đường
dẫn API giữ nguyên để cookie HttpOnly/SameSite đi cùng phiên đăng nhập. Không đổi
đích API khi cấu hình trỏ tới server từ xa; không cần nới cookie hoặc CORS.

## Cấu trúc mục tiêu

```text
apps/web/
├── public/branding/            # asset PTIT được phép sử dụng
├── src/
│   ├── app/                    # route Student, Teacher, Admin và auth
│   ├── components/             # UI primitive và feature component
│   ├── lib/                    # Java API client, session và helper
│   └── types/                  # public Java DTO và UI types
├── tests/                      # test FE bằng fixture tổng hợp
```

## Quy ước giao diện

- **Tên trang:** thanh điều hướng trên cùng hiển thị tên trang. Không lặp khối
  tiêu đề/mô tả giới thiệu trong nội dung của các trang chức năng Admin, Teacher
  và Student. Giữ tiêu đề semantic ở dạng chỉ dành cho trình đọc màn hình; các nút
  thêm/tải/lọc vẫn hiển thị. Tên tài liệu, bài tập, lớp/kho cụ thể và các tiêu đề
  nhóm dữ liệu vẫn là nội dung cần thiết. Biểu mẫu đăng nhập/đăng ký và lời chào
  cá nhân trên Dashboard giữ cách trình bày riêng.

- **Chiều rộng các màn chức năng:** AppShell dùng toàn bộ vùng nội dung còn lại sau sidebar, lề 16px trên mobile và 20px trên desktop. Khung `main` của các trang con giãn theo vùng này, bỏ giới hạn chiều rộng và lớp padding lặp gây khoảng trắng lớn ở danh sách/form/chi tiết. Các đoạn chữ, ô nhập đơn lẻ và hộp thoại vẫn dùng quy tắc riêng của component.

- **Yêu cầu mở lớp:** Hệ thống hiện môn Admin đã phân công; Teacher chọn học kỳ, nhập mã/tên nhóm lớp rồi gửi Admin duyệt/từ chối. Không nhập môn khác và không có lớp hoặc join code trước khi duyệt. Bảy môn local là dữ liệu thử, không phải giới hạn danh mục.
- **Quản lý tài liệu trong kho:** tìm kiếm theo tên/tệp, sửa tên, xóa có xác nhận và chọn nhiều tài liệu để chuyển sang kho khác. Chuyển kho chỉ đổi cách sắp xếp, giữ publication/index. Form tải slide/giáo trình có khung kéo thả và bấm chọn tệp.

- **Hệ nhận diện PTIT:**
  - Typography: `Be Vietnam Pro` cho nội dung thường (body), `Manrope` cho tiêu đề và số liệu (display/heading).
  - Bảng màu: Đỏ thắm PTIT (`#d71920`, `#a80f18`, nền `#fff1f2`), Vàng PTIT (`#f4c300`, `#b89c0e`), Slate (`#0f172a`, `#475569`, `#f8fafc`).
  - Biểu trưng PTIT (huy hiệu chính quy tỷ lệ 1:1) trên topbar thương hiệu.
- **Personal Document Assistant:**
  - Chỉ mở sau khi bấm **Hỏi đáp tài liệu cá nhân** trong `/personal-documents`; mặc định trang hiển thị kho PDF. Có nút **Quay lại kho tài liệu**, không có menu Assistant riêng.
  - Khung Chatbot đặt ở giữa, lịch sử bên trái và nguồn tài liệu bên phải; vừa một viewport, chỉ vùng tin nhắn cuộn. Mobile mở lịch sử/nguồn bằng nút trong khung.
  - Cột trái đặt nút **Phiên mới** và danh sách hội thoại; hiển thị **Đang tải lịch sử hội thoại…** trong lúc tải nền, không chặn chat. Lỗi tạm thời tự thử lại, dữ liệu đến muộn không xóa phiên mới.
  - Cột chọn nguồn tài liệu cá nhân đặt gọn ở bên **phải** (~280px) kèm tìm kiếm, nút chọn tất cả / bỏ chọn và badge trạng thái `READY`.
  - Single Orchestrator Agent tự chọn đúng một trong bốn tool: hỏi đáp, tóm tắt, tạo Quiz có nguồn hoặc nhập Quiz từ văn bản; khi chưa rõ ý định phải hỏi lại.
  - **In-Chat Citation Drawer:** Click vào chip trích dẫn trong tin nhắn để mở Drawer kiểm chứng trích đoạn (excerpt), số trang, file gốc và mã đối chiếu SHA-256 ngay trong khung chatbot.
- **Course Material PDF/PPTX:** Khi tải PDF hoặc PPTX, Teacher chọn `SLIDE_PDF` hoặc `REFERENCE_PDF` và có thể đính kèm tối đa 10 giáo trình PDF ngay lúc tải slide. `SLIDE_PDF` có Viewer/Note/Tutor; `SUPPORTING_PDF` được tạo từ tệp đính kèm; chỉ hỗ trợ Tutor khi còn READY và công bố cùng lớp với slide; `REFERENCE_PDF` chỉ tải xuống.
  - Viewer tải lại hội thoại AI Tutor đã được Java lưu, giữ ô nhập cố định và chỉ cuộn vùng tin nhắn. Chuyển trang không xóa hội thoại trước đó và không chèn thông báo chuyển trang vào khung chat.
  - **Công cụ đánh dấu** bật/tắt thanh khoanh tròn/elip, chọn chữ/copy, tô sáng, bút vẽ và tẩy. Tắt thanh trở về chọn chữ và vẫn giữ nét; nút **Ẩn/hiện đánh dấu** hoạt động riêng. Có màu, độ dày, hoàn tác/làm lại và xóa có xác nhận trên trang hiện tại.
  - SVG dùng tọa độ chuẩn hóa theo trang, bám đúng ảnh khi zoom/resize. Thanh công cụ giữ trên cùng, vùng slide cuộn riêng. Java lưu riêng theo Student + document version + page, tự lưu sau 700ms hoặc bấm Lưu. Xung đột giữ bản đang sửa và yêu cầu tải lại; cần migration V36 trước khi dùng API.
  - Khoanh/tô hoặc chọn chữ tự mở thẻ **Nội dung đã chọn · Trang N** trên ô hỏi AI Tutor; có thể xem/chỉnh/bỏ trước khi gửi. Tô sáng nhạt 15–18%; không gọi AI chỉ vì vẽ. Câu hỏi gộp với đoạn chọn tối đa 2.000 ký tự, dùng API Tutor hiện có; nguồn trả lời vẫn do Java/Python kiểm chứng. Vùng không chữ không tự OCR. Chuyển trang, version hoặc xóa/undo nét sẽ bỏ ngữ cảnh chưa gửi; lỗi AI giữ prompt và vùng chọn để thử lại.
  - Chi tiết lớp Teacher tái sử dụng metadata lớp đã lấy khi tải enrollment, tránh lấy danh sách lớp lần thứ hai. Kho PDF cá nhân chỉ nạp phần chat/toán khi mở hỏi đáp.
- **Teacher AI Quiz Studio:** Teacher chọn lớp sử dụng Quiz và từ 1 đến 10 `SLIDE_PDF` `READY` trong lớp hoặc kho giảng viên, kể cả slide chưa công bố. Chọn nguồn **Tài liệu trong lớp** hoặc **Kho giảng viên**, sau đó cấu hình số câu, độ khó, chủ đề và khoảng trang dùng chung. Đổi nguồn/lớp xóa lựa chọn cũ; không tự chọn sẵn tài liệu. Java kiểm quyền sở hữu nguồn và lớp khi sinh bản nháp. `REFERENCE_PDF` không xuất hiện trong nguồn Quiz.
- **Kho tài liệu Teacher và kho lớp:** Chi tiết kho hiển thị bảng STT, loại tài liệu, trạng thái và checkbox. Teacher chọn nhiều tài liệu, chọn lớp rồi thêm hàng loạt; công bố slide tự công bố các giáo trình đã đính kèm từ lúc tải lên. Không sao chép tệp gốc.
  - Không có cửa sổ chọn nguồn trong kho lớp; giáo trình chỉ được đính kèm trong form tải slide lên. Khi còn job, kho tự cập nhật trạng thái mỗi 10 giây; tệp lỗi tải có nút **Thử xử lý lại** gọi Java.
- **Ảnh câu hỏi Quiz:** Nếu Java trả image ID cho một câu hỏi dựa trên sơ đồ/hình trong PDF, Web tải PNG qua Java bằng phiên đăng nhập và hiển thị trong bước duyệt; không dùng URL Object Storage trực tiếp.
- **Ôn tập (Review Hub - 2 tầng):**
  - **Sinh đề thi trắc nghiệm AI** mở `/quiz/create` (form PDF + prompt, bản nháp, accept); không redirect tới hỏi đáp. Form/bản nháp cố định theo viewport, nội dung cuộn riêng. Sau sinh, dưới từng câu có đáp án đúng và giải thích mở/đóng, không hiện trích nguồn; Java vẫn kiểm chứng nguồn. Nút **Dừng chờ** chỉ hủy chờ phía browser, thử lại cùng payload giữ key chống tạo trùng trong màn hiện tại. Chat vẫn có thể tạo Quiz nếu Student chủ động yêu cầu trong hội thoại.
  - **Level 1:** Course Offering được phép và Quiz cá nhân, kèm số Quiz, điểm trung bình và số câu cần ôn.
  - **Level 2:** Quiz `READY`, attempt history không ghi đè và nội dung cần ôn từ câu sai kèm link nguồn.
  - Viewing progress chỉ xuất hiện trên Dashboard, không lặp lại trong Ôn tập.
- **Kế hoạch & Lịch:** lịch tuần hiển thị mọi buổi học theo ngày và giờ đã chọn, không giới hạn ở khung giờ cố định; hỗ trợ chuyển tuần, thêm/sửa lịch, thêm task và đánh dấu hoàn thành. Daily Goal/Streak vẫn ở Dashboard.
  - Ngày/giờ nhập và hiển thị dùng múi giờ IANA của tài khoản. Web gửi UTC cho Java, tính đúng khoảng tuần theo múi giờ này và không đổi lịch khi máy tính dùng múi giờ khác. Giờ trùng/không tồn tại do đổi giờ mùa được báo tại form; giờ không sửa giữ nguyên instant cũ.
- **Thông báo học tập:** Student và Teacher đều có chuông bên cạnh nút Đăng xuất; mỗi vai trò chỉ lấy thông báo của chính mình từ Java, hiện số chưa đọc, lọc và đánh dấu đã đọc trong cửa sổ bật ra. Java phát thông báo học liệu, bài tập, ghi danh và hạn; browser chỉ hiển thị và dẫn tới đúng khu vực, không tự tính deadline. Route `/notifications` của Student vẫn truy cập trực tiếp được để tương thích liên kết cũ, nhưng không còn trong menu.
- **Phản hồi hệ thống:** Student/Teacher có biểu tượng hội thoại cạnh chuông ở topbar. Nhấn mở form loại phản hồi, tiêu đề và nội dung; chỉ gửi khi xác nhận, giữ bản nháp khi lỗi. Java lấy người gửi từ phiên đăng nhập. Admin mở **Phản hồi hệ thống** để lọc, làm mới, xem chi tiết và ghi cách xử lý; không có request bổ sung khi người dùng chưa gửi form.
- **Điều hướng quay lại:** thanh trên có nút quay lại cho các trang con. Chi tiết lớp, học liệu và bài tập được phản ánh trong URL/lịch sử để nút Back của trình duyệt trở về danh sách vừa xem; URL mở trực tiếp vẫn có đường về danh sách hoặc Dashboard theo vai trò.
  - Nhãn đường dẫn của ba vai trò tập trung ở `src/lib/navigation.ts`, phân biệt rõ tạo/sửa/chi tiết theo trang và dùng tiếng Việt. Trang chi tiết lớp bổ sung **Lớp {mã lớp}** bằng metadata đã được cấp quyền và tải sẵn, không gọi API lần nữa; chỉ dùng nút quay lại trên thanh trên. Không thêm dòng “Khu vực …” lặp dưới thanh điều hướng. Kho lớp dùng `/teacher/course-offerings/{offeringId}/materials`, hiện gọn mã và tên lớp dưới tiêu đề; bỏ màn/nút Quản lý công bố trong lớp. Thêm và gỡ học liệu vẫn qua Java API như trước.

## Boundary bắt buộc

- Browser chỉ gọi public Java `/api/v1`.
- Không gọi Python, database, pgvector, Object Storage hoặc model provider trực tiếp.
- Không tính score, progress, Streak hoặc Daily Goal actual ở client.
- Dashboard hiển thị aggregate và tiến độ từng Course Offering; không có màn Progress riêng.
- Student quản lý Personal PDF, hỏi đáp, tóm tắt và tạo Quiz ngay trên cùng trang Tài liệu cá nhân. Teacher tạo Quiz từ Course Material PDF qua AI Quiz Studio riêng; cả hai đều qua Java và ở trạng thái review trước khi sử dụng/công bố.
- Dữ liệu tổng hợp chỉ được dùng trong test; giao diện đang chạy không fallback sang học liệu, lớp hoặc Quiz giả khi API lỗi.

Kế hoạch triển khai nằm tại [`../../docs/frontend-implementation-plan.md`](../../docs/frontend-implementation-plan.md).

Khung toàn bộ giao diện và lịch sử thay đổi: [`../../docs/ui-design.md`](../../docs/ui-design.md).

## Điều hướng các màn nghiệp vụ

Màn danh sách, tạo, sửa và chi tiết có route riêng. Route module chỉ chọn màn; các form và phần tải dữ liệu chung được tái sử dụng bằng component có props rõ ràng. Bộ lọc danh sách vẫn dùng query hoặc state; hộp xác nhận và xem trước tệp là popup ngắn.

| Khu vực | Đường dẫn |
| --- | --- |
| Bài tập giảng viên | `/teacher/assignments`, `/new`, `/{assignmentId}`, `/{assignmentId}/edit` |
| Bài tập sinh viên | `/assignments`, `/assignments/{assignmentId}` |
| Mở lớp giảng viên | `/teacher/course-offerings/new` |
| Kho và học liệu giảng viên | `/teacher/documents`, `/teacher/documents/upload`, `/teacher/documents/libraries/{libraryId}`; kho lớp: `/teacher/course-offerings/{offeringId}/materials`. Các URL kho lớp/công bố cũ được redirect; không còn màn Quản lý công bố. Kho lớp nhận tài liệu từ kho giảng viên. |
| Lớp và học liệu sinh viên | `/course-offerings/{offeringId}`, `/materials/class/{offeringId}`, `/materials/{documentId}/viewer` |
| Quiz giảng viên | `/teacher/quizzes/create`, `/teacher/quizzes/{quizId}` |
| Quiz sinh viên | `/quiz/create`, `/quiz/drafts/{draftId}`, `/quiz/drafts/{draftId}/accept` |
| Ôn tập và lượt làm | `/review/{courseId}`, `/items`, `/attempts/{attemptId}`, `/attempts/{attemptId}/result` |
| Kế hoạch | `/plan`, `/plan/new`, `/plan/{planId}/edit`, `/plan/{planId}/items/new`, `/plan/{planId}/items/{itemId}/edit` |
| Quản trị | `/admin/users/{userId}/edit`, `/admin/feedback/{reportId}`, `/admin/course-offerings/{offeringId}` |
| Danh mục quản trị | `/admin/catalog/subjects` và `/admin/catalog/semesters`, mỗi khu vực có `/new` và `/{entityId}/edit` |

Liên kết query cũ tới chi tiết bài tập/lớp/học liệu được chuyển tiếp sang route mới. Mỗi màn con có nút về danh sách/màn cha; Back của trình duyệt dùng lịch sử điều hướng Next.

Lượt làm Quiz chỉ được tạo bằng thao tác bấm bắt đầu, không tạo lại khi tải trang. Câu hỏi, lựa chọn đang làm và kết quả chấm thực từ Java được giữ trong `sessionStorage` theo tài khoản + lượt làm để khôi phục trong cùng thẻ. Contract hiện chưa có GET lượt đang làm; mở URL đó ở thẻ mới không tự tạo một lượt khác. Kết quả dùng phản hồi chấm của Java, không chấm tại frontend.

`node tests/browser-navigation.cjs` chạy Chrome headless với API fixtures tổng hợp để kiểm tra các route, Back, F5, tạo bài và nộp Quiz; toàn bộ request `/api/v1` của lượt kiểm thử được chặn và trả fixture, không ghi dữ liệu vào Java thật.
