# SPEC-42: Route kho lớp và tên trang theo đúng chức năng

Ngày: 08/12/2026. Phạm vi: Frontend, routing/nhãn trang và kiểm thử; không sửa Java/Python, API hoặc dữ liệu công bố.

## Hiện trạng và yêu cầu

Kho lớp đang dùng URL dưới `/teacher/documents`, từng tài liệu có nút mở màn “Quản lý công bố” dù đã nằm trong lớp. Màn đó lại chọn nhiều lớp nên mất ngữ cảnh lớp hiện tại. Trang dùng tiêu đề chung “Kho tài liệu”, có dòng khu vực giảng viên, khung thông tin lớp lớn/nút quay lại phụ và dòng công bố lặp trên mỗi thẻ. Tên trên thanh điều hướng của nhiều màn tạo/sửa/chi tiết ở ba vai trò còn chung chung hoặc khác tên chức năng.

## Thay đổi đã triển khai

- Route chính kho lớp: `/teacher/course-offerings/{offeringId}/materials`; link từ chi tiết lớp/thẻ lớp/query cũ chuyển tới đúng route này. Sidebar và breadcrumb thuộc **Lớp học phần → Kho tài liệu lớp**. Nút quay lại trên thanh trên có đích cha là chi tiết lớp.
- `/teacher/documents/{offeringId}` chỉ redirect tới route chính. Màn `/teacher/documents/publications/{documentId}` được bỏ; URL cũ có một `offeringId` chuyển tới kho lớp, thiếu/rỗng/trùng tham số về kho Teacher. Không gọi API hoặc ghi công bố trong page chuyển hướng. Các hàm route có contract args/input/output/error với params/searchParams bất đồng bộ theo Next hiện tại.
- Bỏ nút Quản lý công bố, dòng “Đã công bố cho lớp …” và banner giải thích lặp trong kho lớp. Bỏ khung thông tin lớn/trạng thái/học kỳ/thống kê lớp và nút Danh sách lớp phụ. Tiêu đề **Kho tài liệu lớp**, dưới hiện một dòng **Lớp {mã lớp} · {tên lớp}**, ví dụ **Lớp KTS-01 · Kỹ thuật số**, để nhận diện đúng nhóm lớp khi cùng môn có nhiều lớp. Danh sách vẫn có số tài liệu; mỗi thẻ giữ loại, trạng thái xử lý, tên, mở/tải và gỡ khỏi lớp.
- Teacher tiếp tục thêm tài liệu có sẵn từ kho và gỡ khỏi lớp bằng Java publication API hiện có. Không bỏ kiểm quyền hoặc tự sửa phạm vi nguồn hỗ trợ AI. Gỡ khỏi lớp không xóa tệp gốc khỏi kho Teacher.
- Nhãn đường dẫn Student/Teacher/Admin tập trung trong `pageBreadcrumbs(pathname, role): string[]` ở `src/lib/navigation.ts`; nhận pathname, bỏ query/fragment và dấu slash cuối, trả nhãn tiếng Việt cho từng màn tạo/sửa/chi tiết, fallback trang tổng quan theo vai trò. Hàm thuần, không đọc API/dữ liệu tài khoản. `parentRoute` bổ sung đích cha của kho lớp mới.
- Chi tiết lớp cả ba vai trò thay nhãn chung bằng **Lớp {mã lớp}** từ metadata đã tải. Hook `usePageBreadcrumbs(labels)` nhận mảng nhãn memoized hoặc null, công bố theo pathname và owner, dọn khi rời trang; không thêm request hoặc dùng tên lớp cũ khi đổi ID. Student/Admin dùng mã lớp ở tiêu đề và bỏ nút quay lại lặp trong nội dung. Kho lớp Teacher thêm mã lớp vào giữa breadcrumb.
- Bỏ dòng “Khu vực giảng viên” khỏi header kho tài liệu; rà soát các màn Student/Admin không thêm nhãn khu vực vai trò lặp. Danh sách tên chức năng như danh mục môn/học kỳ, tạo/sửa tài khoản, cấu hình, Quiz và kế hoạch được phân biệt rõ. Breadcrumb thu gọn các cấp cha ở màn nhỏ, tên trang hiện tại không đẩy tràn chiều ngang; menu có `aria-current` để xác định mục hiện tại.

## File chính và contract

- `apps/web/src/app/teacher/documents/document-library.tsx`: bỏ bước công bố thừa/khung lặp; điều hướng lớp mới, giữ API thêm/gỡ.
- `apps/web/src/app/teacher/course-offerings/[offeringId]/materials/page.tsx`: route chính, nhận promised `offeringId`, trả màn kho lớp được Java cấp quyền.
- Các route kho lớp/công bố cũ là Server Component redirect, trả `Promise<never>` và không thực hiện mutation.
- `apps/web/src/lib/navigation.ts`, `apps/web/src/components/layout/app-shell.tsx`: tên trang, breadcrumb, menu và đích quay lại.
- README Web/kho Teacher/test, unit route và browser fixture được cập nhật. Không đổi public/internal request/response, không thêm dependency/migration.

## Kiểm tra và kết quả

- Toàn bộ unit Frontend: `node --test --test-reporter=dot tests/*.test.cjs` qua, gồm parent route và tên màn theo ba vai trò.
- TypeScript, ESLint phạm vi thay đổi và production build `next build --webpack` qua.
- Browser `--class-library-only` qua: đi từ chi tiết lớp, menu đúng, Back/F5, route cũ, URL công bố thiếu/trùng tham số không ghi dữ liệu; bỏ header/thẻ lặp; gỡ → chọn từ kho → thêm lại; tên trang Student/Teacher/Admin; không tràn ngang 1440/390px. Mọi API/tệp dùng fixture, không đổi công bố thật.
- Đã kiểm ảnh chụp giao diện kho lớp sau sửa và khởi động lại ứng dụng bằng cấu hình hiện có được người dùng cho phép.
- Browser hồi quy `--wide-layout-only` qua 13 màn danh sách/form/chi tiết ở ba vai trò, đo chiều rộng desktop và không tràn ngang mobile sau khi đổi nhãn breadcrumb.

Giới hạn: link cũ còn được giữ làm alias chuyển hướng để không làm hỏng bookmark; nghiệp vụ công bố ở Java vẫn cần thiết cho quyền xem, chỉ bỏ màn thao tác thừa trong lớp. Chưa phát sinh thay đổi dữ liệu thật.
