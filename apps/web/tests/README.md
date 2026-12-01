# Web tests

Kiểm thử Route guard, role navigation, PDF-only policy, Personal Document Assistant, Quiz và Review bằng fixture tổng hợp. Giao/nộp bài, kho học liệu, kế hoạch và thông báo không trả dữ liệu demo khi API lỗi.

- `npm test`: kiểm tra frontend, gồm thực thi API client với transport giả lập để xác nhận phương thức, payload, phân trang và lỗi.
- `node tests/browser-navigation.cjs [frontend-origin]`: kiểm tra route của ba vai trò, Back/F5 và lượt làm Quiz trong Chrome headless. Mặc định dùng `http://localhost:3001`; cần chạy Next trước. Mọi API được chặn bằng fixture tổng hợp, không truy cập hay thay đổi Java/database thật. Runner chỉ đóng tiến trình Chrome riêng do nó khởi chạy.
- `node tests/browser-navigation.cjs http://127.0.0.1:3000 --feedback-only`: kiểm tra biểu tượng/form của Student và Teacher, giữ nội dung khi gửi lỗi, gửi lại thành công, Admin nhận cả hai và ghi kết quả xử lý. Chỉ dùng fixture trong trình duyệt, không gửi báo cáo thử lên Supabase.
- `node tests/browser-navigation.cjs http://127.0.0.1:3000 --admin-users-only`: kiểm tra Admin không có thanh học kỳ/request catalog tương ứng; cấp/thu hồi AI giữ sau reload; form Teacher responsive, email làm username, hiện/ẩn mật khẩu và gửi đúng quyền/môn. Toàn bộ API dùng fixture.
- `npm run lint` và `npm run build`: kiểm tra quy tắc code, TypeScript và build các route.
- `node tests/browser-navigation.cjs http://127.0.0.1:3000 --student-dashboard-only`: sinh viên chưa có lớp hiện 0 môn/0 lớp; đếm môn duy nhất từ lớp đã duyệt, loại lớp lưu trữ, không giả 0 khi API lỗi; Student/Teacher không tải catalog cho thanh học kỳ. Toàn bộ API dùng fixture.
- `node tests/browser-navigation.cjs http://127.0.0.1:3000 --admin-layout-only`: kiểm tra tám màn form/chi tiết Admin ở 1440/1024/390px; đo khoảng cách nút quay lại với tiêu đề, nhãn nút nằm trong viền và không tràn màn hình. Mọi API dùng fixture, không ghi dữ liệu thật.
- Từ `services/backend`, chạy `.\mvnw.cmd "-Dtest=RealHttpApiTest" "-Dstudyflow.web.contract=true" test` để khởi động Java trên cổng ngẫu nhiên rồi chạy **API client frontend thật** qua HTTP. Cần Node và dependency frontend đã cài. Runner `java-integration.cjs` chỉ nhận tài khoản/tệp tổng hợp qua stdin; không đọc `.env`, không gọi SMTP/S3 thật, không ghi session ra file.
- Luồng tích hợp: sửa/công bố bài → nộp PDF → tải bài → chấm → sinh viên xem điểm; tải/công bố/gỡ PDF; tạo/sửa/hoàn thành/hủy nhiệm vụ, đọc thông báo. Backend dùng security/service/JPA thật với H2; email và storage là test double.
- Đây chưa phải kiểm thử thao tác trình duyệt hay kiểm thử PostgreSQL/S3/SMTP triển khai thật. Không chạy runner độc lập với tài khoản thực.
