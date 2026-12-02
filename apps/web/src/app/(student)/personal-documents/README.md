# Personal Documents

PDF library, processing status, multi-document selection và owner-scoped RAG.

Mở trợ lý tạo một bước lịch sử trên URL `#personal-ai-assistant`; nút về kho dùng Back hoặc thay URL khi truy cập trực tiếp, tránh vòng lặp khi bấm Back của trình duyệt.

Nguồn PDF được tải độc lập với lịch sử hội thoại: lịch sử chậm/lỗi không làm danh sách nguồn biến mất. Có trạng thái đang tải, kho trống, không khớp tìm kiếm và nút thử tải lại khi lỗi. Danh sách lịch sử tiếp tục tải nền, không tự dừng sau 15 giây; người dùng vẫn có thể chọn nguồn và chat. Lỗi mạng/5xx/408/429 được thử lại với khoảng chờ tăng từ 5 đến tối đa 30 giây, giữ trạng thái đang tải; lỗi quyền hoặc response sai schema vẫn báo rõ. Dữ liệu về muộn được gộp với phiên mới, không ghi đè hội thoại/nguồn đang dùng. Không tự chọn sẵn hai PDF khi chưa có phiên trước đó.

Desktop có ba cột: **Phiên mới/Lịch sử hội thoại** bên trái, nội dung chat ở giữa và nguồn PDF bên phải. Cột lịch sử hiện **Đang tải lịch sử hội thoại…** cùng khung chờ cho đến khi nhận danh sách; khi mở một phiên, chính dòng đó hiện **Đang tải…** rồi hiển thị nội dung đã lưu. Thông báo/lỗi lịch sử chỉ ở cột trái, không có banner lịch sử phía trên khung chat. Tải danh sách và tải phiên là hai trạng thái độc lập. Màn hình nhỏ dùng nút mở bảng lịch sử/nguồn; mỗi bảng có vùng cuộn riêng. Tạo phiên mới khóa nút trong khi chờ để tránh gửi trùng.

Trang Tài liệu cá nhân dùng toàn bộ chiều ngang vùng nội dung, bỏ giới hạn 1280px ở AppShell; lề trong 16–20px. Cột chat ở giữa giãn theo phần chiều ngang còn lại.

Khi mở hỏi đáp, AppShell và khung chat cố định trong chiều cao màn hình (`100dvh`), vùng tin nhắn có thanh cuộn riêng và ô nhập luôn ở dưới. Lịch sử và nguồn có vùng cuộn độc lập. Trên màn hình nhỏ, nút mở lịch sử/nguồn hiển thị bảng bên trong khung; đóng bảng để trở về chat, không xếp tất cả vùng thành trang dài. Quay lại kho khôi phục cuộn trang thông thường. Phản hồi mới chỉ cuộn vùng tin nhắn.

Khi đang hỏi có nút **Dừng**: hủy chờ HTTP của lượt hiện tại, giữ hội thoại và khôi phục câu hỏi vào ô nhập nếu ô đang trống; phản hồi đến muộn không ghi vào lượt mới. Máy chủ có thể vẫn xử lý và lưu kết quả; mở lại phiên để đọc lại. Không có API hủy tác vụ AI phía máy chủ.

Câu trả lời AI dùng trình hiển thị Markdown giới hạn (tiêu đề, đậm/nghiêng, danh sách, code) và KaTeX cho công thức; không thêm dependency. HTML từ model chỉ hiện như chữ, KaTeX không bật trust. Mã nội bộ `[chunk:…]`, `【chunk:…】`, `［chunk:…］` và `citechunk:…` (kể cả nhiều nguồn trong cùng dấu) được ẩn ở phần nội dung hiển thị; nút trích dẫn vẫn lấy từ structured citations Java trả về. Không thay đổi nội dung đã lưu hoặc contract Java/Python.

Cửa sổ nguồn rộng tối đa 768px, có tiêu đề/tên tài liệu cố định khi cuộn, chữ 16px và giãn dòng 32px. Frontend chuẩn hóa Unicode/ngắt dòng và ghép khoảng trắng bên trong các âm tiết tiếng Việt có dấu trong danh sách cho phép, như `tr ọng` → `trọng`, `đi ểm` → `điểm`. Không ghép các biến toán ASCII hoặc tự thêm chữ bị mất. Một đoạn lặp nguyên khối đủ dài được loại bỏ sau khi đối chiếu chính xác hai bản; `PTIT` chỉ được bỏ ở ranh giới của đoạn trùng đã xác nhận, không xóa tên trường trong nội dung thông thường. Hai glyph Symbol cũ được đổi sang dấu trừ/mũi tên Unicode, giữ nguyên số và thứ tự. Văn bản đã làm sạch được chia thành các nhóm câu; mục mở rộng vẫn hiện nguyên văn trích xuất. Chỉ đổi hiển thị Frontend, không cập nhật citation đã lưu, vector hoặc PDF, không dùng AI viết lại và không thêm API xem PDF gốc. Chữ/cấu trúc công thức đã mất từ lớp văn bản không thể tự khôi phục ở bước này.
