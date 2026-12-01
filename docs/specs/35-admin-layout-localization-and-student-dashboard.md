# SPEC-35 — Giao diện quản trị và tổng quan sinh viên

Ngày: 01/12/2026. Phạm vi: Web, kiểm thử trình duyệt và tài liệu bàn giao.

## Thay đổi

1. Sửa nút dùng chung Admin thành inline-flex để liên kết có đủ chiều cao, không
   chồng tiêu đề hoặc bị vỡ viền. Giữ nhãn trạng thái/nút một dòng. Bảng người dùng
   có cuộn ngang riêng, cột đủ rộng, email dài không đẩy tràn trang; không lặp username
   nếu giống email. Form chỉnh sửa ngắt email dài và cho nhóm nút xuống hàng khi cần.
2. Việt hóa bộ lọc, vai trò, trạng thái, loại phản hồi, menu Nhật ký hệ thống và các
   mã nhật ký đã biết qua adminLabel. Mã định danh/mã do hệ thống bổ sung chưa nhận
   diện vẫn được giữ để tra cứu. Không đổi enum gửi Java, quyền hoặc API.
3. Bỏ thanh học kỳ chung khỏi cả ba vai trò; AppShell không tải catalog cho thanh
   này. Chức năng quản lý học kỳ, học kỳ của từng lớp và yêu cầu mở lớp giữ nguyên.
4. Dashboard Student bỏ catalog môn/học kỳ toàn hệ thống. Chỉ lấy các lớp APPROVED
   qua GET /student/course-offerings, giữ lớp ACTIVE và đếm subjectId duy nhất.
   Sinh viên mới chưa tham gia lớp hiện 0 môn/0 lớp, không hiện bảy môn chung.
   Nhiều nhóm cùng môn chỉ tính một môn; lớp lưu trữ không tính vào đang học.
   Lỗi tải lớp hiện chưa tải được, không giả thành không có lớp. Goal/Streak vẫn độc lập.
5. Việt hóa nội dung tổng quan: chuỗi ngày học, lớp đã duyệt, câu trắc nghiệm và
   hướng dẫn trạng thái chưa tham gia lớp.

## Tài liệu Kỹ thuật số — xử lý dữ liệu hiện hành

Đối chiếu API Java của Giảng viên C: chín PDF READY còn tồn tại, tám mục trong kho
Tài liệu tải lên. Slide Chương 2 – Cổng logic thiếu liên kết kho. Đã thêm lại đúng
một reference DOCUMENT qua API của chính Teacher; kiểm tra kho có đủ chín mục.
Không thay PDF, embedding hoặc công bố. Đây là sửa dữ liệu Supabase hiện hành,
không phải seed/migration hay dữ liệu được đưa lên Git.

## Contract và kiểm tra

- Không đổi public/internal API, schema DB hoặc dependency production.
- adminLabel(code: string): string chỉ chuyển mã sang nhãn tiếng Việt để trình bày,
  mã chưa biết giữ nguyên; không có side effect hoặc lỗi nghiệp vụ.
- Dashboard nhận authorized offerings từ Java, không tự cấp enrollment; dữ liệu lỗi
  không có số đếm thay thế. Mục tiêu/ngày học dùng contract hiện có.
- npm test: 152 test đạt. TypeScript và ESLint các file đổi: đạt.
- Browser --admin-users-only: nhãn tiếng Việt nhưng value enum nguyên trạng; bảng
  desktop/tablet/mobile, quyền AI giữ sau reload và form tạo Teacher đạt.
- Browser --admin-layout-only: tám màn chi tiết/form Admin đạt ở 1440/1024/390px;
  không chồng nút quay lại/tiêu đề, không tràn trang, chữ nằm trong viền nút.
- Browser --student-dashboard-only: tài khoản mới 0/0; hai lớp cùng môn đếm 1 môn;
  loại lớp lưu trữ; lỗi API không thành 0; Student/Teacher không tải catalog topbar.
- Các kiểm thử dùng fixture, không đọc tài liệu thật hoặc ghi dữ liệu thử lên Supabase.

File chính: AppShell, Dashboard Student, admin-ui/admin-data-page, các trang Admin,
browser-navigation.cjs và README trong Web. Bàn giao cùng README local/Supabase,
SPEC-32, phản hồi SPEC-33 và quyền AI SPEC-34 theo yêu cầu commit toàn bộ thay đổi.
