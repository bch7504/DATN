# Bộ slide môn học PTIT

Ngày: 08/12/2026. Bộ bàn giao không gồm môn Tiếng Anh.

| Môn | Tệp PDF | Trang |
| --- | ---: | ---: |
| Kỹ thuật số | 4 | 55 |
| Giải tích 2 | 6 | 31 |
| Xác suất thống kê | 6 | 31 |
| Vật lí thí nghiệm 1 | 13 | 43 |
| Kinh tế chính trị Mác-LêNin | 13 | 52 |
| Tin học cơ sở 2 | 6 | 29 |
| **Tổng** | **48** | **241** |

Các PDF nằm trong `Ptit document/Ptit document/<môn>/Slide PDF` từ root repository. Đây là slide tóm lược/bài giảng theo tài liệu được cung cấp, không thay thế toàn bộ giáo trình. Kỹ thuật số được làm lại trước; các môn khác có bộ tổng quan theo từng chương. Giáo trình gốc được giữ nguyên. Vật lí bám phần lý thuyết trong nguồn, không tự tạo quy trình thực nghiệm. Kinh tế chính trị bám phiên bản giáo trình được cung cấp, không tuyên bố cập nhật chính sách hiện hành.

Khổ 16:9, nền trắng, điểm nhấn đỏ và biểu trưng PTIT. Công thức được xuất bằng TeX dạng vector rồi đặt vào khối riêng; nội dung/tables/diagrams có lớp chữ. Nhận diện tham khảo: [Ý nghĩa logo Học viện](https://ptit.edu.vn/gioi-thieu/tong-quan-hoc-vien/y-nghia-logo-hoc-vien/). Màu đỏ sử dụng lại từ asset thương hiệu của dự án; không khẳng định đó là mã màu chuẩn do trang này công bố.

## Biên soạn lại tại máy

Nguồn trong thư mục này gồm renderer, mô hình dữ liệu, nội dung sáu môn và logo PDF. Không cần đọc lại giáo trình để build; các nội dung biên soạn nằm trong `content_*.py`.

Môi trường đã dùng: Windows, Python 3.12, PyMuPDF, ReportLab, Pillow, Tectonic; font Arial, Consolas, Cambria Math từ Windows. Đây là công cụ biên soạn tài liệu, không thêm dependency production của StudyFlow. Tectonic có thể tải gói TeX công khai khi chưa có cache; nội dung slide được biên dịch tại máy, không gửi tới model API.

Từ root, ví dụ:

```powershell
& services/ai/.venv/Scripts/python.exe docs/slide-authoring/build_slides.py --content content_kts --stage E:/DATN/tmp/slide-kts
```

Đổi `--content` thành `content_other_math`, `content_physics`, `content_economics` hoặc `content_programming` để xuất các bộ khác. `--stage` là thư mục kết quả riêng; renderer không thay file gốc hoặc tự upload. Kết quả gồm PDF, ảnh render từng trang và `validation.json` chứa provenance/số trang/SHA-256. Lỗi TeX, block quá khổ, thiếu lớp chữ hoặc sai tỷ lệ sẽ dừng build.

Đã render toàn bộ trang để rà bố cục và xem công thức/bảng/code; kiểm kích thước 960×540, text layer, ký tự thay thế, raw TeX, vùng chữ nằm trong trang và checksum của 48 PDF. Một số ví dụ số học/xác suất đã đối chiếu; mẫu C đã rà nội dung, chưa chạy trình biên dịch C. `danh-muc-slide.json` là danh mục kiểm số trang và hash của bản bàn giao.

## Dùng trong StudyFlow

Đây là tệp local/Git. Các PDF mới **chưa được upload hoặc lập chỉ mục lại trên Supabase**. Viewer vẫn lấy phiên bản học liệu đã công bố trước đó. Khi muốn dùng bản mới, Teacher tải slide qua form học liệu, đính kèm giáo trình phục vụ hỏi đáp ngay lúc tải và công bố bộ nguồn vào lớp sau khi xử lý xong.

ZIP bàn giao local: `output/pdf/Slide-PTIT-6-mon-2026-12-08.zip`. Các ZIP giữ bản Kỹ thuật số trước khi sửa nằm trong `output/pdf`; phiên bản cũ của bốn PDF cũng còn trong lịch sử Git. Không đưa preview, cache TeX hoặc thư mục tmp/output vào commit.
