# CHƯƠNG 3. PHA THIẾT KẾ HỆ THỐNG

Từ các yêu cầu đã phân tích ở Chương 2, chương này trình bày cách StudyFlow được chia thành các phần, cách dữ liệu được tổ chức và cách các phần phối hợp với nhau. Nội dung chuyên sâu tập trung vào ba chức năng AI: hỏi đáp và tóm tắt tài liệu cá nhân, hỏi đáp tài liệu bài giảng và sinh bộ câu hỏi trắc nghiệm cho Sinh viên hoặc Giảng viên.

Các sơ đồ trong chương thể hiện phương án thiết kế dự kiến. Chúng giúp nhóm thống nhất cách xây dựng hệ thống nhưng không được xem là bằng chứng tính năng đã hoàn thành. Tài liệu chi tiết dùng để đối chiếu gồm [đặc tả hệ thống](../specification.md), [kiến trúc](../architecture.md), [quy định trao đổi dữ liệu](../api-plan.md), [kế hoạch cơ sở dữ liệu](../database-plan.md), [kế hoạch AI](../ai-implementation-plan.md) và [hướng dẫn sử dụng bộ sơ đồ](../diagrams/README.md).

## 3.1. Thiết kế kiến trúc chung

### 3.1.1. Sơ đồ khối hệ thống

Hình 3.1 cho biết hệ thống gồm những phần nào, mỗi phần chịu trách nhiệm về việc gì và dữ liệu được chuyển theo hướng nào. Các mũi tên chỉ hướng trao đổi thông tin, không phải thứ tự thao tác của người dùng.

![Kiến trúc StudyFlow](../diagrams/chuong-3/component-01-kien-truc-he-thong.png)

*Hình 3.1. Kiến trúc tổng thể và ranh giới trách nhiệm của StudyFlow.*

Trang web là nơi người dùng thực hiện các thao tác. Mọi yêu cầu từ trang web đều được gửi đến hệ thống chính để kiểm tra tài khoản, quyền sử dụng tài liệu và các quy tắc học tập. Hệ thống chính cũng chịu trách nhiệm quản lý bộ câu hỏi từ lúc tạo đến lúc sử dụng, chấm điểm, ghi nhận tiến độ và quản lý kế hoạch học tập.

Phần AI chỉ nhận đúng tài liệu và phạm vi trang mà hệ thống chính đã cho phép. Phần này đọc nội dung PDF, tìm đoạn liên quan, trả lời câu hỏi, giải thích bài học, chỉ rõ trang nguồn và tạo bản nháp bộ câu hỏi. Phần AI không được tự xem thông tin cá nhân, kết quả học tập hoặc dữ liệu quản lý của Sinh viên.

Các logo đơn sắc đặt dưới từng khối cho biết công nghệ triển khai tương ứng: Next.js và TypeScript cho giao diện; Spring Boot và Java cho hệ thống chính; FastAPI, Python và LangChain cho phần AI; PostgreSQL, pgvector và S3 cho dữ liệu; OpenRouter cung cấp mô hình chat và embedding.

Dữ liệu được lưu trong cùng một hệ thống nhưng chia thành hai khu vực tách biệt: một khu vực chứa thông tin người dùng và hoạt động học tập, khu vực còn lại phục vụ việc xử lý tài liệu bằng AI. Mỗi phần chỉ được sử dụng khu vực dữ liệu thuộc trách nhiệm của mình. Tệp PDF gốc và các hình ảnh dùng để xem tài liệu được lưu trong một kho tệp riêng; cơ sở dữ liệu chỉ lưu thông tin mô tả và vị trí của tệp. Khóa dùng để kết nối với dịch vụ AI chỉ được giữ tại phần xử lý AI và không bao giờ được gửi xuống trình duyệt của người dùng.

### 3.1.2. Trách nhiệm của từng phần

| Phần của hệ thống | Nhiệm vụ chính | Không được thực hiện |
|---|---|---|
| Trang web, xây dựng bằng Next.js | Hiển thị màn hình cho Sinh viên, Giảng viên và Quản trị viên; gửi yêu cầu; hiển thị trạng thái và kết quả | Không gọi thẳng phần AI, không tự chấm điểm và không tự thay đổi tiến độ |
| Hệ thống chính, xây dựng bằng Java | Đăng nhập, kiểm tra quyền, quản lý lớp học phần, tài liệu, bộ câu hỏi, điểm số, tiến độ và kế hoạch học tập | Không tin các thông tin về quyền do trình duyệt tự gửi lên nếu chưa kiểm tra |
| Phần kết nối dữ liệu của hệ thống chính | Đọc và lưu dữ liệu học tập; gửi yêu cầu đã được kiểm tra sang phần AI; quản lý kho tệp | Không tự đọc hoặc sửa dữ liệu tìm kiếm chuyên dụng của phần AI |
| Phần xử lý AI, xây dựng bằng Python | Đọc PDF, chuẩn bị nội dung, tìm đoạn phù hợp, tạo câu trả lời, bản tóm tắt và bản nháp câu hỏi | Không duyệt bộ câu hỏi, không chấm điểm, không thay đổi thành viên lớp hoặc kế hoạch học tập |
| Dịch vụ AI bên ngoài | Hỗ trợ hiểu yêu cầu và tạo nội dung từ phần tài liệu được cung cấp | Không nhận khóa truy cập của người dùng và không quyết định người nào được xem tài liệu |

Mỗi yêu cầu trao đổi giữa hệ thống chính và phần AI phải có khóa xác nhận nội bộ, mã theo dõi và số phiên bản của cách trao đổi dữ liệu. Với yêu cầu có thể tạo hoặc thay đổi dữ liệu, hệ thống còn dùng một mã chống lặp để cùng một yêu cầu không bị thực hiện hai lần. Thông tin đăng nhập của người dùng không được dùng thay cho khóa xác nhận nội bộ.

Các công việc mất nhiều thời gian, như chuẩn bị một PDF hoặc sinh bộ câu hỏi, được tiếp nhận trước rồi xử lý ở phía sau. Trang web chỉ hỏi hệ thống chính về tình trạng công việc; trang web không hỏi trực tiếp phần AI. Nếu có lỗi hoặc hết thời gian chờ, hệ thống phải thông báo rõ và không tự tạo thêm một công việc trùng lặp.

### 3.1.3. Lý do lựa chọn cách chia hệ thống

Việc tách hệ thống chính và phần AI giúp nhóm có thể thay đổi cách xử lý AI mà không làm thay đổi các quy tắc về tài khoản, lớp học, điểm số và tiến độ. Đổi lại, kết quả đi qua hai phần nên phải được kiểm tra cả trước khi gửi và sau khi nhận. Hệ thống chính chỉ công nhận kết quả khi quyền sử dụng vẫn còn hiệu lực và dữ liệu trả về đầy đủ.

Để tìm đúng đoạn trong tài liệu, mỗi đoạn văn được chuyển thành một dãy 1.024 con số thể hiện ý nghĩa của đoạn đó. Câu hỏi của người dùng cũng được chuyển theo cùng cách để so sánh mức độ gần nhau. Nếu thay đổi cách chuyển đổi hoặc độ dài của dãy số, toàn bộ tài liệu cũ phải được xử lý lại; không được dùng lẫn kết quả của hai cách xử lý khác nhau.

## 3.2. Thiết kế thực thể và quan hệ nghiệp vụ

### 3.2.1. Biểu đồ thiết kế lớp thực thể

Hình 3.2 trình bày các lớp thực thể của hệ thống và mối quan hệ nghiệp vụ giữa chúng. Mỗi khung thể hiện tên lớp cùng các thuộc tính chính. Ba vai trò Student, Teacher và Admin được biểu diễn bằng thuộc tính `role` của lớp User để thống nhất với bảng `users` trong ERD. Hình thoi đặc đặt ở phía thực thể sở hữu thể hiện quan hệ hợp thành; đường liền thể hiện liên kết nghiệp vụ; đường nét đứt có mũi tên chỉ dùng cho tham chiếu logic từ dữ liệu AI sang dữ liệu nghiệp vụ. Các con số ở hai đầu đường nối cho biết một đối tượng có thể liên quan với bao nhiêu đối tượng khác.

![Biểu đồ thiết kế lớp thực thể StudyFlow](../diagrams/chuong-3/class-entity-02-studyflow-overview.png)

*Hình 3.2. Biểu đồ thiết kế lớp thực thể tổng quan của StudyFlow.*

Biểu đồ được bố trí theo các quan hệ dữ liệu chính của hệ thống nhưng không chia thành khung khu vực. Một lớp học phần gắn với một môn học, một học kỳ và một tài khoản Giảng viên; Sinh viên tham gia thông qua bản ghi ghi danh. Lớp học phần liên hệ với bản công bố tài liệu, Quiz và mục kế hoạch học. Tài liệu luôn có chủ sở hữu; việc Giảng viên công bố tài liệu cho lớp không làm thay đổi chủ sở hữu của tài liệu đó. PDF cá nhân của Sinh viên cũng không tự trở thành học liệu chung khi được dùng để hỏi đáp hoặc tạo câu hỏi.

Bộ câu hỏi cá nhân có thể không gắn với lớp học phần. Các lớp AI ở cuối sơ đồ chỉ lưu chỉ mục tài liệu, đoạn nội dung và lần xử lý; chúng liên hệ với dữ liệu học tập bằng mã tài liệu, phiên bản và mã hội thoại chứ không sở hữu tài khoản, kết quả làm bài hay kế hoạch học. Biểu đồ lớp này mô tả cấu trúc nghiệp vụ ở mức thiết kế; sơ đồ cơ sở dữ liệu vật lý tại mục 3.3 mới mô tả bảng, khóa và kiểu cột triển khai.

### 3.2.2. Các quy tắc bảo đảm dữ liệu đúng

- Hội thoại và bộ câu hỏi phải ghi lại đúng phiên bản tài liệu đã sử dụng. Khi tài liệu được thay mới, nguồn của kết quả cũ vẫn phải được xác định.
- Ghi chú theo trang thuộc riêng Sinh viên đã tạo ghi chú, không trở thành ghi chú chung của Giảng viên hoặc cả lớp.
- Mỗi câu trắc nghiệm có đúng bốn phương án, một đáp án đúng và nguồn theo trang. Mỗi lần làm bài được lưu thành một lượt riêng để không ghi đè lịch sử.
- Tiến độ đọc tài liệu được tính theo các trang đã xem và không được dùng như điểm kiểm tra. Ngày học được xác định theo múi giờ của Sinh viên.
- Nhiệm vụ và lịch tuần cùng lấy dữ liệu từ kế hoạch do Sinh viên tạo. Chuỗi ngày học liên tiếp và nội dung cần ôn lại được tính từ lịch sử hoạt động, không cần tạo thêm một bản dữ liệu độc lập.

## 3.3. Thiết kế cơ sở dữ liệu chung

### 3.3.1. Sơ đồ cơ sở dữ liệu tổng quan

Hình 3.3 trình bày 31 bảng dự kiến: 27 bảng lưu thông tin người dùng và hoạt động học tập, cùng 4 bảng phục vụ việc xử lý AI. Trong hình, PK là trường nhận diện duy nhất của một bản ghi; FK là trường dùng để liên kết sang bảng khác; trường cho phép để trống được đánh dấu riêng.

![ERD StudyFlow](../diagrams/chuong-3/erd-physical-03-studyflow-overview.png)

*Hình 3.3. Sơ đồ tổng quan gồm 27 bảng dữ liệu học tập và 4 bảng dữ liệu AI.*

Hai khu vực dữ liệu dùng các mã tài liệu và phiên bản để đối chiếu nhưng không liên kết cứng vào nhau. Cách này giúp phần AI không thể tự đi sang khu vực dữ liệu học tập để đọc thông tin người dùng. Do sơ đồ có nhiều bảng, hình nên được đặt ở trang ngang hoặc phụ lục khổ lớn và dùng bản PNG độ phân giải cao để chữ vẫn rõ khi chèn báo cáo.

Đây là thiết kế dự kiến, chưa phải ảnh chụp từ cơ sở dữ liệu đã vận hành. Độ dài văn bản, trường bắt buộc và một số nhóm trường kết hợp sẽ được chốt khi tạo cơ sở dữ liệu thực tế.

### 3.3.2. Danh mục bảng và ý nghĩa

Cột “Thông tin chính” dưới đây diễn đạt nội dung bằng tiếng Việt. Tên bảng được giữ nguyên để nhóm triển khai có thể đối chiếu với sơ đồ.

| Bảng | Thông tin chính | Ý nghĩa và quy tắc |
|---|---|---|
| app.users | Mã người dùng, email, tên đăng nhập, mật khẩu đã mã hóa, vai trò, trạng thái, múi giờ | Email và tên đăng nhập không được trùng; không lưu mật khẩu nguyên bản |
| app.refresh_tokens | Phiên đăng nhập còn hiệu lực, thời điểm hết hạn và thu hồi | Chỉ lưu dạng đã mã hóa; hỗ trợ đăng xuất và thu hồi phiên |
| app.subjects | Mã môn, tên môn và trạng thái | Quản trị viên quản lý danh mục môn; mã môn không trùng |
| app.semesters | Mã học kỳ, ngày bắt đầu, ngày kết thúc và trạng thái | Ngày kết thúc không được trước ngày bắt đầu |
| app.course_offerings | Môn học, học kỳ, Giảng viên, mã tham gia và trạng thái lớp | Giảng viên sở hữu lớp; mã tham gia được bảo vệ và không ghi vào nhật ký |
| app.course_enrollments | Lớp, Sinh viên, trạng thái yêu cầu và người xét duyệt | Một Sinh viên chỉ có một yêu cầu hiện hành cho mỗi lớp |
| app.documents | Chủ sở hữu, loại tài liệu, vị trí tệp, phiên bản, trạng thái xử lý và số trang | Chỉ nhận PDF có thể đọc được chữ; không gửi vị trí tệp nội bộ xuống trình duyệt |
| app.document_publications | Tài liệu, lớp học phần, người công bố và trạng thái | Một tài liệu chỉ có một trạng thái công bố trong cùng lớp |
| app.document_pages | Tài liệu, số trang và vị trí ảnh xem trước | Mỗi số trang chỉ xuất hiện một lần trong một tài liệu |
| app.page_notes | Sinh viên, tài liệu, số trang và nội dung ghi chú | Ghi chú thuộc riêng Sinh viên và phải kiểm tra quyền mỗi lần đọc hoặc sửa |
| app.chat_conversations | Sinh viên, tiêu đề, loại và trạng thái cuộc trò chuyện | Cuộc trò chuyện thuộc riêng người tạo |
| app.conversation_documents | Cuộc trò chuyện, tài liệu và phiên bản tài liệu | Ghi lại đúng nguồn đã dùng cho cuộc trò chuyện |
| app.chat_messages | Người gửi, nội dung, trạng thái trả lời, nguồn và mã theo dõi | Không sao chép nội dung trò chuyện vào nhật ký hệ thống |
| app.learning_progress | Sinh viên, tài liệu, lớp, trang gần nhất, số trang đã xem và phần trăm | Chỉ phản ánh tiến độ đọc, không suy đoán mức độ thành thạo |
| app.learning_events | Sinh viên, loại hoạt động, ngày và số lượng | Ngăn một hoạt động bị ghi nhận nhiều lần |
| app.daily_goals | Mục tiêu số trang, số câu và số nhiệm vụ trong ngày | Chỉ lưu mục tiêu; kết quả thực tế được tính từ hoạt động học |
| app.study_plans | Sinh viên và thông tin kế hoạch | Sinh viên tự quản lý; AI không tự lập kế hoạch |
| app.study_plan_items | Kế hoạch, lớp học phần nếu có, thời gian và trạng thái | Là nguồn để hiển thị nhiệm vụ và lịch tuần |
| app.quizzes | Người tạo, vai trò người tạo, lớp nếu có, trạng thái và bộ được tạo lại từ đâu | Hệ thống chính quản lý toàn bộ quá trình của bộ câu hỏi |
| app.quiz_sources | Bộ câu hỏi, tài liệu và phiên bản | Nguồn tạo câu hỏi độc lập với nơi bộ câu hỏi được sử dụng |
| app.quiz_questions | Nội dung câu, bốn phương án, đáp án đúng và lời giải thích | Mỗi câu phải có đúng bốn phương án và một đáp án đúng |
| app.quiz_question_sources | Câu hỏi, tài liệu, số trang và đoạn nguồn | Cho phép kiểm tra nguồn và mở lại nội dung cần ôn |
| app.quiz_attempts | Bộ câu hỏi, Sinh viên, thời gian bắt đầu, kết thúc và điểm | Mỗi lần làm bài là một bản ghi riêng |
| app.quiz_answers | Lượt làm, câu hỏi, lựa chọn của Sinh viên và kết quả đúng hoặc sai | Mỗi câu chỉ có một câu trả lời trong một lượt làm |
| app.feedback_reports | Người gửi, nội dung và trạng thái phản hồi | Dùng để xử lý phản hồi, không cấp thêm quyền xem dữ liệu cá nhân |
| app.system_logs | Người thực hiện, hành động, đối tượng và kết quả | Chỉ lưu thông tin cần thiết; không lưu câu hỏi riêng tư, nội dung PDF hoặc khóa truy cập |
| app.system_settings | Tên cấu hình và giá trị | Không dùng để lưu khóa kết nối dịch vụ AI |
| ai.index_jobs | Yêu cầu xử lý tài liệu, trạng thái, số lần thử và lỗi an toàn | Một yêu cầu lặp lại không tạo dữ liệu trùng; liên kết tải tệp tạm thời được xóa sau khi hoàn tất |
| ai.document_indexes | Tài liệu, phiên bản, cách xử lý và trạng thái | Theo dõi tài liệu đã được chuẩn bị bằng cách nào |
| ai.document_chunks | Đoạn nội dung, tài liệu, chủ sở hữu, số trang và dãy số phục vụ tìm kiếm | Chỉ tìm trong phạm vi được phép; một đoạn không bị lưu trùng |
| ai.agent_runs | Lần xử lý, yêu cầu tương ứng, loại việc được chọn, trạng thái và thời gian | Chỉ lưu thông tin phục vụ theo dõi; không lưu toàn bộ PDF hoặc khóa bí mật |

### 3.3.3. Tìm kiếm nhanh và ghi dữ liệu an toàn

Hệ thống tạo các dấu tra cứu để tìm nhanh người dùng, lớp, trạng thái và tài liệu. Riêng phần AI có thêm cách tìm các đoạn văn gần nghĩa với câu hỏi. Điều kiện về chủ sở hữu, tài liệu, phiên bản và loại nguồn phải được kiểm tra ngay trong lúc tìm; không được tìm trên toàn bộ dữ liệu rồi mới loại bỏ phần không có quyền.

Khi chấm bài, hệ thống lưu lượt làm và các câu trả lời như một công việc hoàn chỉnh. Nếu một phần bị lỗi, toàn bộ lần lưu đó phải được hủy để tránh dữ liệu dở dang. Hoạt động hoàn tất nhiệm vụ và xem trang cũng phải có cách ngăn ghi trùng.

Mục tiêu mỗi ngày cho phép đặt từ 0 đến 100 trang, 0 đến 200 câu hỏi và 0 đến 50 nhiệm vụ, nhưng tổng mục tiêu phải lớn hơn 0. Chuỗi ngày học liên tiếp chỉ tính ngày có ít nhất một hoạt động hợp lệ: xem trang tài liệu, hoàn tất nhiệm vụ hoặc hoàn thành bài trắc nghiệm. Đăng nhập, ghi chú và hỏi AI không được tính.

## 3.4. Thiết kế chi tiết ba chức năng AI

Các sơ đồ lớp trong mục này sử dụng mô hình View–DAO–Entity theo form thống nhất của báo cáo. Các lớp được trình bày trên một mặt phẳng, không chia thành các khung riêng: View nằm ở phía trên, DAO ở giữa và Entity ở phía dưới. Nhóm View thể hiện màn hình người dùng thao tác. Nhóm DAO đại diện cho các điểm truy cập, kiểm tra phạm vi và trao đổi dữ liệu với phần nghiệp vụ hoặc phần AI; ký hiệu này không có nghĩa Frontend được phép gọi cơ sở dữ liệu trực tiếp, vì mọi yêu cầu vẫn phải đi qua API Java. Nhóm Entity chứa thuộc tính và constructor dùng để đóng gói dữ liệu thành đối tượng. Hàm đọc, tìm kiếm, kiểm tra, lưu và cập nhật thuộc DAO; không gọi các hàm này vào Entity. Bản ghi có kiểu XxxData chứa đúng các trường của lớp Xxx đang vẽ; DAO chuẩn bị/kiểm tra dữ liệu trước khi gọi constructor. Các lớp DAO đóng gói phản hồi không phải bảng dữ liệu mới. Đường phụ thuộc, liên kết, kết tập và hợp thành dùng ký hiệu UML tương ứng. Tên trong sơ đồ là tên thiết kế phục vụ báo cáo, không khẳng định toàn bộ các lớp đã được triển khai đầy đủ.

### 3.4.1. Hỏi đáp và tóm tắt tài liệu cá nhân — AI-F01

Hình 3.4 cho thấy đầy đủ đường đi từ trang Tài liệu cá nhân và bảng hội thoại, qua lớp kiểm tra phạm vi và Single Agent, đến các thực thể tài liệu, hội thoại, chỉ mục và kết quả trả về.

![Lớp Personal RAG](../diagrams/chuong-3/class-04-personal-rag.png)

*Hình 3.4. Biểu đồ lớp View–DAO–Entity của chức năng hỏi đáp, tóm tắt và tạo Quiz từ tài liệu cá nhân.*

Sinh viên chọn PDF và nhập yêu cầu ngay trên trang Tài liệu cá nhân. Lớp View gửi yêu cầu qua DAO của hệ thống chính. Các DAO kiểm tra tài liệu có thuộc Sinh viên hay không, cố định phiên bản và phạm vi hội thoại, sau đó điểm truy cập AI chọn đúng một khả năng hỏi đáp, tóm tắt hoặc tạo Quiz. Các Entity biểu diễn dữ liệu Sinh viên, tài liệu, hội thoại, tin nhắn, chỉ mục và lần chạy; DAO mới thực hiện lưu dữ liệu. AssistantResponseDAO gọi constructor AssistantResponse để đóng gói trạng thái, khả năng, nội dung, Quiz nháp và citation. ConversationDAO, AiGatewayDAO và PersonalAssistantDAO nhận/chuyển tiếp đối tượng phản hồi theo trách nhiệm của từng tầng. Kết quả phải có trạng thái và trang nguồn trước khi giao diện hiển thị.

### 3.4.2. Hỏi đáp tài liệu bài giảng — AI-F02

Hình 3.5 thể hiện từ thư viện học liệu, trình xem từng trang PDF, bảng ghi chú và AI Tutor đến lớp kiểm quyền, xử lý hỏi đáp và các entity lớp học phần, publication, tài liệu, trang, ghi chú và tiến độ.

![Lớp Course Material PDF Tutor](../diagrams/chuong-3/class-05-slide-tutor.png)

*Hình 3.5. Biểu đồ lớp View–DAO–Entity của Viewer, ghi chú và Course Material AI Tutor.*

Giao diện phân biệt SLIDE_PDF để mở Viewer/Tutor và REFERENCE_PDF chỉ để tải xuống. Hệ thống chính xác định enrollment, publication, phiên bản tài liệu, trang đang xem và những trang Sinh viên được phép sử dụng. Phần AI chỉ tìm trong phạm vi này; sau khi AI trả kết quả, hệ thống chính kiểm tra lại quyền và citation trước khi hiển thị. AnswerResponseDAO gọi constructor AnswerResponse để đóng gói trạng thái, câu trả lời và citation. Entity không tự kiểm quyền hoặc truy vấn chỉ mục; các hàm đó thuộc MaterialAccessDAO và DocumentIndexDAO. Ghi chú và tiến độ là dữ liệu riêng do hệ thống chính quản lý, không phải kết quả do AI tự cập nhật.

### 3.4.3. Sinh bộ câu hỏi trắc nghiệm — AI-F03

Hình 3.6 thể hiện các màn hình tạo, duyệt, làm và xem kết quả Quiz; đồng thời tách lớp sinh bản nháp AI khỏi lớp chấm điểm của hệ thống chính.

![Lớp sinh Quiz](../diagrams/chuong-3/class-06-quiz.png)

*Hình 3.6. Biểu đồ lớp View–DAO–Entity của quá trình sinh, duyệt, làm và chấm Quiz.*

Lớp View gửi cấu hình tạo Quiz qua các DAO. DAO kiểm tra vai trò, tài liệu và lớp học phần trước khi giao công việc sinh bản nháp cho AI. Mỗi câu trong bản nháp phải có bốn phương án, một đáp án đúng, lời giải thích và trang nguồn. QuizDraftDAO gọi constructor QuizDraft để đóng gói bản nháp đã kiểm tra; QuizSummaryDAO gọi constructor QuizSummary để đóng gói kết quả thay đổi trạng thái. Các Entity biểu diễn Quiz, nguồn, câu hỏi, lượt làm và câu trả lời, còn DAO thực hiện lưu và cập nhật. Hệ thống Java vẫn quản lý duyệt/công bố, tạo lượt làm và chấm điểm; phần AI không thực hiện các công việc này.

### 3.4.4. Quy định dữ liệu vào và kết quả trả về

| Trường hợp | Thông tin cần cung cấp | Kết quả hợp lệ | Khi không thể tiếp tục |
|---|---|---|---|
| Hỏi hoặc tóm tắt PDF cá nhân | Nội dung yêu cầu và từ một đến mười PDF thuộc Sinh viên | Câu trả lời, bản tóm tắt, bản nháp câu hỏi, yêu cầu bổ sung thông tin hoặc thông báo không tìm thấy căn cứ | Dừng khi tài liệu không thuộc người dùng, sai phiên bản hoặc chưa sẵn sàng |
| Hỏi tài liệu bài giảng | Câu hỏi, tài liệu và trang đang xem | Câu trả lời có trang nguồn; không tự tăng tiến độ từ hành động hỏi AI | Từ chối khi Sinh viên không còn quyền, tài liệu chưa công bố hoặc trang không hợp lệ |
| Sinh bộ câu hỏi | Người tạo, tài liệu, số câu, mức độ, chủ đề và phạm vi trang | Tiếp nhận yêu cầu và tạo bản nháp chờ xem lại | Không tạo khi nguồn không hợp lệ; ghi nhận thất bại nếu AI không thể tạo bộ đúng quy tắc |
| Trao đổi giữa hệ thống chính và phần AI | Khóa xác nhận nội bộ, mã theo dõi và phạm vi tài liệu được phép | Kết quả có cấu trúc rõ ràng để hệ thống chính kiểm tra | Từ chối khi thiếu khóa, sai phiên bản hoặc phạm vi không hợp lệ |
| Xử lý sinh Quiz đồng bộ | QuizRequest và phạm vi tài liệu đã cấp quyền | Java kiểm tra, lưu bản nháp hợp lệ và trả HTTP 200 với REVIEW_REQUIRED | Không lưu câu hỏi không hợp lệ; lỗi trả theo contract, không mô tả worker hoặc polling |

Tên trường, địa chỉ gửi yêu cầu và mã lỗi dành cho người triển khai được quy định tại [kế hoạch API](../api-plan.md). Chương này tập trung giải thích ý nghĩa và trách nhiệm, không lặp lại toàn bộ thông số kỹ thuật.

### 3.4.5. Phần của các thành viên còn lại

Sáu chức năng do hai thành viên phụ trách phần hệ thống chính vẫn cần được chốt trong Chương 2 trước khi bổ sung sơ đồ chi tiết. Khi đã lựa chọn, mỗi chức năng phải có mô tả trách nhiệm, dữ liệu vào và ra, các bước xử lý, trường hợp thay thế, ngoại lệ và tiêu chí kiểm thử theo cùng một mẫu.

## 3.5. Thiết kế các luồng hoạt động

Ba loại sơ đồ được sử dụng với ba mục đích khác nhau. Activity Diagram mô tả các bước và nhánh lựa chọn. Sequence Diagram cho biết các thành phần trao đổi theo thứ tự nào. State Machine Diagram cho biết một đối tượng có thể chuyển qua những trạng thái nào. Mỗi hình đều có đoạn giải thích ngay sau hình để người đọc biết điểm cần quan sát.

### 3.5.1. Các bước hỏi đáp tài liệu cá nhân

Hình 3.7 mô tả quá trình từ lúc Sinh viên gửi yêu cầu đến lúc nhận câu trả lời, bản tóm tắt hoặc bản nháp bộ câu hỏi.

![Activity RAG](../diagrams/chuong-3/activity-07-personal-rag.png)

*Hình 3.7. Các bước lựa chọn hỏi đáp, tóm tắt hoặc tạo bộ câu hỏi.*

Quyền sử dụng tài liệu được kiểm tra trước khi tìm nội dung. Nếu tài liệu không có căn cứ phù hợp, hệ thống dừng và thông báo không tìm thấy căn cứ. Nếu có căn cứ, AI tạo kết quả và hệ thống kiểm tra lại nguồn. Khi kết quả chưa đạt, AI chỉ được sửa lại một lần và không được đổi sang tài liệu khác.

### 3.5.2. Các bước hỏi đáp tài liệu bài giảng

Hình 3.8 thể hiện việc hỏi đáp trong phạm vi PDF đã được Giảng viên công bố cho lớp học phần.

![Activity Tutor](../diagrams/chuong-3/activity-08-slide-tutor.png)

*Hình 3.8. Các bước hỏi đáp tài liệu bài giảng theo trang.*

Hệ thống kiểm tra Sinh viên đã được chấp nhận vào lớp và tài liệu vẫn đang được công bố. Trang hiện tại được ưu tiên, nhưng AI chỉ được dùng những trang đã được cho phép trong cùng tài liệu. Kết quả luôn kèm trang nguồn. Hành động hỏi AI không được tính là một ngày học trong chuỗi ngày học liên tiếp.

### 3.5.3. Các bước sinh bộ câu hỏi

Hình 3.9 mô tả quá trình tạo bản nháp, kiểm tra và chuyển quyền quyết định cho Sinh viên hoặc Giảng viên.

![Activity Quiz](../diagrams/chuong-3/activity-09-quiz-generation.png)

*Hình 3.9. Các bước sinh và xem lại bộ câu hỏi bằng AI.*

Hệ thống chính ghi nhận bộ câu hỏi ở trạng thái đang tạo để trang web không phải chờ liên tục. AI tạo nội dung và kiểm tra nguồn; hệ thống chính tiếp tục kiểm tra mỗi câu có đủ bốn phương án và một đáp án đúng. Sinh viên phải chấp nhận trước khi ôn. Giảng viên có thể sửa rồi mới công bố cho lớp. Kết quả do AI tạo không được chuyển thẳng sang bước làm bài.

### 3.5.4. Thứ tự xử lý yêu cầu tài liệu cá nhân

Hình 3.10 cho biết thứ tự trao đổi giữa Sinh viên, trang web, hệ thống chính, phần AI, nơi lưu dữ liệu tìm kiếm và dịch vụ AI bên ngoài.

![Sequence RAG](../diagrams/chuong-3/sequence-10-personal-rag.png)

*Hình 3.10. Thứ tự xử lý yêu cầu hỏi đáp tài liệu cá nhân.*

Hệ thống phân biệt rõ bốn trường hợp: người dùng không có quyền, yêu cầu còn thiếu thông tin, tài liệu không đủ căn cứ và tài liệu có đủ căn cứ. AI có thể nhận biết người dùng muốn hỏi, tóm tắt hay tạo câu hỏi, nhưng hệ thống chính vẫn quyết định tài liệu nào được dùng và kiểm tra lại kết quả. Không đủ căn cứ thì không tạo nội dung.

#### Diễn giải trình tự Hình 3.10

Sinh viên thao tác trong khu vực AI của trang Tài liệu cá nhân. DAO thực hiện kiểm quyền, đọc dữ liệu, điều phối công cụ và lưu kết quả. Mỗi lời gọi vào Entity là constructor nhận dữ liệu có kiểu để đóng gói đối tượng; Entity không tự truy vấn, lưu hoặc chọn công cụ. AssistantResponseDAO và QuizDraftDAO đóng gói kết quả AI; QuizStorageDAO thuộc Java lưu Quiz hợp lệ ở REVIEW_REQUIRED trước khi liên kết vào hội thoại. OrchestratorDAO chỉ lưu metadata AgentRun trong schema ai; Java quản lý hội thoại và Quiz trong schema app. Ba nhánh hỏi đáp, tóm tắt và tạo Quiz thay thế nhau; xem citation và mở Quiz nháp là tùy chọn. Tổng cộng **117 thông điệp**; số thứ tự liên tục dùng đối chiếu hình, không có nghĩa mọi nhánh đều chạy trong một lượt.

1. `openAssistant(ids)` — Sinh viên chọn tài liệu và gọi đồng bộ `PersonalDocumentsView` để mở khu vực hội thoại với danh sách đã chọn, sau đó chờ phản hồi.
2. `open(ids)` — `PersonalDocumentsView` gọi phương thức của `PersonalAssistantView` và chờ kết quả.
3. `void` — `PersonalAssistantView` trả kết quả về `PersonalDocumentsView`.
4. `void - assistant displayed` — `PersonalDocumentsView` phản hồi về Sinh viên sau khi khu vực hội thoại đã được hiển thị và sẵn sàng nhập prompt.
5. `submitPrompt(message)` — Sinh viên gửi thao tác đến `PersonalAssistantView`.
6. `postMessage(conversationId, MessageRequest)` — `PersonalAssistantView` gọi phương thức của `PersonalAssistantDAO` và chờ kết quả.
7. `run(studentId, conversationId, request)` — `PersonalAssistantDAO` gọi phương thức của `ConversationDAO` và chờ kết quả.
8. `loadAuthorizedSnapshot(studentId, conversationId)` — `ConversationDAO` gọi phương thức của `ConversationScopeDAO` và chờ kết quả.
9. `loadConversation(studentId, conversationId)` — `ConversationScopeDAO` tự đọc dữ liệu phù hợp với phạm vi và chuẩn bị bản ghi có kiểu để khởi tạo đối tượng; việc đọc dữ liệu thuộc DAO.
10. `ChatConversation(conversationData)` — `ConversationScopeDAO` gọi constructor `ChatConversation` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
11. `conversation: ChatConversation` — Đối tượng `ChatConversation` vừa được đóng gói được trả về `ConversationScopeDAO`.
12. `conversation: ChatConversation` — Lời gọi nội bộ của `ConversationScopeDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
13. `loadDocument(documentId)` — `ConversationScopeDAO` tự đọc dữ liệu phù hợp với phạm vi và chuẩn bị bản ghi có kiểu để khởi tạo đối tượng; việc đọc dữ liệu thuộc DAO.
14. `PersonalDocument(documentData)` — `ConversationScopeDAO` gọi constructor `PersonalDocument` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
15. `document: PersonalDocument` — Đối tượng `PersonalDocument` vừa được đóng gói được trả về `ConversationScopeDAO`.
16. `document: PersonalDocument` — Lời gọi nội bộ của `ConversationScopeDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
17. `AuthorizedScope or access error` — `ConversationScopeDAO` trả kết quả về `ConversationDAO`.
18. `runAssistant(InternalAssistantRequest)` — `ConversationDAO` gọi phương thức của `AiGatewayDAO` và chờ kết quả.
19. `run(request)` — `AiGatewayDAO` gọi phương thức của `OrchestratorDAO` và chờ kết quả.
20. `selectTool(message)` — `OrchestratorDAO` tự chọn công cụ từ yêu cầu; nếu chưa rõ ý định thì chưa chọn công cụ và trả câu hỏi làm rõ.
21. `ToolName or null` — Lời gọi nội bộ của `OrchestratorDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
22. `saveRun(runData)` — `OrchestratorDAO` chuẩn bị metadata, khởi tạo AgentRun và tự lưu metadata thực thi trong schema ai.
23. `AgentRun(runData)` — `OrchestratorDAO` gọi constructor `AgentRun` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
24. `run: AgentRun` — Đối tượng `AgentRun` vừa được đóng gói được trả về `OrchestratorDAO`.
25. `run: AgentRun` — Lời gọi nội bộ của `OrchestratorDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
26. `execute(AskArgs, scope)` — `OrchestratorDAO` gọi phương thức của `AskDocumentDAO` và chờ kết quả.
27. `search(scope, query)` — `AskDocumentDAO` gọi phương thức của `DocumentIndexDAO` và chờ kết quả.
28. `loadIndex(documentId, documentVersion)` — `DocumentIndexDAO` tự đọc dữ liệu phù hợp với phạm vi và chuẩn bị bản ghi có kiểu để khởi tạo đối tượng; việc đọc dữ liệu thuộc DAO.
29. `DocumentIndex(indexData)` — `DocumentIndexDAO` gọi constructor `DocumentIndex` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
30. `index: DocumentIndex` — Đối tượng `DocumentIndex` vừa được đóng gói được trả về `DocumentIndexDAO`.
31. `index: DocumentIndex` — Lời gọi nội bộ của `DocumentIndexDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
32. `embedding(query)` — `DocumentIndexDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` và chờ dữ liệu trả về; DAO kiểm tra dữ liệu trước khi sử dụng.
33. `QueryVector` — `Model Provider` trả kết quả về `DocumentIndexDAO`.
34. `findChunks(scope, query, QueryVector)` — `DocumentIndexDAO` tự tìm từ khóa/vector trong phạm vi được cấp quyền và đóng gói từng dòng dữ liệu thành DocumentChunk.
35. `DocumentChunk(chunkData)` — `DocumentIndexDAO` gọi constructor `DocumentChunk` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
36. `chunk: DocumentChunk` — Đối tượng `DocumentChunk` vừa được đóng gói được trả về `DocumentIndexDAO`.
37. `CandidateChunks: DocumentChunk[]` — Lời gọi nội bộ của `DocumentIndexDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
38. `rerank(query, CandidateChunks)` — `DocumentIndexDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` và chờ dữ liệu trả về; DAO kiểm tra dữ liệu trước khi sử dụng.
39. `RankedEvidence` — `Model Provider` trả kết quả về `DocumentIndexDAO`.
40. `EvidenceSet by page` — `DocumentIndexDAO` trả kết quả về `AskDocumentDAO`.
41. `generate content from EvidenceSet` — `AskDocumentDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` và chờ dữ liệu trả về; DAO kiểm tra dữ liệu trước khi sử dụng.
42. `AnswerResult` — `Model Provider` trả kết quả về `AskDocumentDAO`.
43. `validate(result, evidence)` — `AskDocumentDAO` gọi phương thức của `GroundingValidationDAO` và chờ kết quả.
44. `ValidationResult` — `GroundingValidationDAO` trả kết quả về `AskDocumentDAO`.
45. `ANSWERED or NO_EVIDENCE` — `AskDocumentDAO` trả kết quả về `OrchestratorDAO`.
46. `execute(SummaryArgs, scope)` — `OrchestratorDAO` gọi phương thức của `SummarizeDocumentDAO` và chờ kết quả.
47. `search(scope, query)` — `SummarizeDocumentDAO` gọi phương thức của `DocumentIndexDAO` và chờ kết quả.
48. `loadIndex(documentId, documentVersion)` — `DocumentIndexDAO` tự đọc dữ liệu phù hợp với phạm vi và chuẩn bị bản ghi có kiểu để khởi tạo đối tượng; việc đọc dữ liệu thuộc DAO.
49. `DocumentIndex(indexData)` — `DocumentIndexDAO` gọi constructor `DocumentIndex` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
50. `index: DocumentIndex` — Đối tượng `DocumentIndex` vừa được đóng gói được trả về `DocumentIndexDAO`.
51. `index: DocumentIndex` — Lời gọi nội bộ của `DocumentIndexDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
52. `embedding(query)` — `DocumentIndexDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` và chờ dữ liệu trả về; DAO kiểm tra dữ liệu trước khi sử dụng.
53. `QueryVector` — `Model Provider` trả kết quả về `DocumentIndexDAO`.
54. `findChunks(scope, query, QueryVector)` — `DocumentIndexDAO` tự tìm từ khóa/vector trong phạm vi được cấp quyền và đóng gói từng dòng dữ liệu thành DocumentChunk.
55. `DocumentChunk(chunkData)` — `DocumentIndexDAO` gọi constructor `DocumentChunk` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
56. `chunk: DocumentChunk` — Đối tượng `DocumentChunk` vừa được đóng gói được trả về `DocumentIndexDAO`.
57. `CandidateChunks: DocumentChunk[]` — Lời gọi nội bộ của `DocumentIndexDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
58. `rerank(query, CandidateChunks)` — `DocumentIndexDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` và chờ dữ liệu trả về; DAO kiểm tra dữ liệu trước khi sử dụng.
59. `RankedEvidence` — `Model Provider` trả kết quả về `DocumentIndexDAO`.
60. `EvidenceSet by page` — `DocumentIndexDAO` trả kết quả về `SummarizeDocumentDAO`.
61. `generate content from EvidenceSet` — `SummarizeDocumentDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` và chờ dữ liệu trả về; DAO kiểm tra dữ liệu trước khi sử dụng.
62. `SummaryResult` — `Model Provider` trả kết quả về `SummarizeDocumentDAO`.
63. `validate(result, evidence)` — `SummarizeDocumentDAO` gọi phương thức của `GroundingValidationDAO` và chờ kết quả.
64. `ValidationResult` — `GroundingValidationDAO` trả kết quả về `SummarizeDocumentDAO`.
65. `SUMMARIZED or NO_EVIDENCE` — `SummarizeDocumentDAO` trả kết quả về `OrchestratorDAO`.
66. `execute(QuizArgs, scope)` — `OrchestratorDAO` gọi phương thức của `GenerateQuizDAO` và chờ kết quả.
67. `search(scope, query)` — `GenerateQuizDAO` gọi phương thức của `DocumentIndexDAO` và chờ kết quả.
68. `loadIndex(documentId, documentVersion)` — `DocumentIndexDAO` tự đọc dữ liệu phù hợp với phạm vi và chuẩn bị bản ghi có kiểu để khởi tạo đối tượng; việc đọc dữ liệu thuộc DAO.
69. `DocumentIndex(indexData)` — `DocumentIndexDAO` gọi constructor `DocumentIndex` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
70. `index: DocumentIndex` — Đối tượng `DocumentIndex` vừa được đóng gói được trả về `DocumentIndexDAO`.
71. `index: DocumentIndex` — Lời gọi nội bộ của `DocumentIndexDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
72. `embedding(query)` — `DocumentIndexDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` và chờ dữ liệu trả về; DAO kiểm tra dữ liệu trước khi sử dụng.
73. `QueryVector` — `Model Provider` trả kết quả về `DocumentIndexDAO`.
74. `findChunks(scope, query, QueryVector)` — `DocumentIndexDAO` tự tìm từ khóa/vector trong phạm vi được cấp quyền và đóng gói từng dòng dữ liệu thành DocumentChunk.
75. `DocumentChunk(chunkData)` — `DocumentIndexDAO` gọi constructor `DocumentChunk` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
76. `chunk: DocumentChunk` — Đối tượng `DocumentChunk` vừa được đóng gói được trả về `DocumentIndexDAO`.
77. `CandidateChunks: DocumentChunk[]` — Lời gọi nội bộ của `DocumentIndexDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
78. `rerank(query, CandidateChunks)` — `DocumentIndexDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` và chờ dữ liệu trả về; DAO kiểm tra dữ liệu trước khi sử dụng.
79. `RankedEvidence` — `Model Provider` trả kết quả về `DocumentIndexDAO`.
80. `EvidenceSet by page` — `DocumentIndexDAO` trả kết quả về `GenerateQuizDAO`.
81. `generate content from EvidenceSet` — `GenerateQuizDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` và chờ dữ liệu trả về; DAO kiểm tra dữ liệu trước khi sử dụng.
82. `generatedData: QuizDraftData` — `Model Provider` trả kết quả về `GenerateQuizDAO`.
83. `validate(generatedData, evidence)` — `GenerateQuizDAO` gọi phương thức của `GroundingValidationDAO` và chờ kết quả.
84. `ValidationResult` — `GroundingValidationDAO` trả kết quả về `GenerateQuizDAO`.
85. `createDraft(generatedData)` — `GenerateQuizDAO` gọi `QuizDraftDAO` để đóng gói dữ liệu thành đối tượng kết quả, rồi chờ đối tượng được trả về.
86. `QuizDraft(generatedData)` — `QuizDraftDAO` gọi constructor `QuizDraft` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
87. `draft: QuizDraft` — Đối tượng `QuizDraft` vừa được đóng gói được trả về `QuizDraftDAO`.
88. `draft: QuizDraft` — `QuizDraftDAO` trả kết quả về `GenerateQuizDAO`.
89. `QUIZ_CREATED or NO_EVIDENCE` — `GenerateQuizDAO` trả kết quả về `OrchestratorDAO`.
90. `saveRun(runData)` — `OrchestratorDAO` chuẩn bị metadata, khởi tạo AgentRun và tự lưu metadata thực thi trong schema ai.
91. `AgentRun(runData)` — `OrchestratorDAO` gọi constructor `AgentRun` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
92. `run: AgentRun` — Đối tượng `AgentRun` vừa được đóng gói được trả về `OrchestratorDAO`.
93. `run: AgentRun` — Lời gọi nội bộ của `OrchestratorDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
94. `createResponse(responseData)` — `OrchestratorDAO` gọi `AssistantResponseDAO` để đóng gói dữ liệu thành đối tượng kết quả, rồi chờ đối tượng được trả về.
95. `AssistantResponse(responseData)` — `AssistantResponseDAO` gọi constructor `AssistantResponse` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
96. `response: AssistantResponse` — Đối tượng `AssistantResponse` vừa được đóng gói được trả về `AssistantResponseDAO`.
97. `response: AssistantResponse` — `AssistantResponseDAO` trả kết quả về `OrchestratorDAO`.
98. `AssistantResponse` — `OrchestratorDAO` trả kết quả về `AiGatewayDAO`.
99. `AssistantResponse` — `AiGatewayDAO` trả kết quả về `ConversationDAO`.
100. `validateResult(scope, response)` — `ConversationDAO` gọi phương thức của `ConversationScopeDAO` và chờ kết quả.
101. `void or access/citation error` — `ConversationScopeDAO` trả kết quả về `ConversationDAO`.
102. `saveDraft(studentId, scope, response.quizDraft)` — `ConversationDAO` gọi `QuizStorageDAO` để Java lưu Quiz nháp, câu hỏi và nguồn đã kiểm tra với trạng thái REVIEW_REQUIRED; không tự chấp nhận Quiz.
103. `Quiz(quizData)` — `QuizStorageDAO` gọi constructor `Quiz` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
104. `quiz: Quiz` — Đối tượng `Quiz` vừa được đóng gói được trả về `QuizStorageDAO`.
105. `quiz: Quiz` — `QuizStorageDAO` trả kết quả về `ConversationDAO`.
106. `saveMessage(messageData)` — `ConversationDAO` chuẩn bị dữ liệu có kiểu, khởi tạo ChatMessage và tự lưu nội dung hội thoại hợp lệ trong schema app.
107. `ChatMessage(messageData)` — `ConversationDAO` gọi constructor `ChatMessage` để đóng gói dữ liệu thành đối tượng; không giao việc truy vấn hay lưu dữ liệu cho Entity.
108. `message: ChatMessage` — Đối tượng `ChatMessage` vừa được đóng gói được trả về `ConversationDAO`.
109. `message: ChatMessage` — Lời gọi nội bộ của `ConversationDAO` hoàn tất và trả kết quả về luồng xử lý đang gọi trong chính DAO này.
110. `AssistantResponse or contract error` — `ConversationDAO` trả kết quả về `PersonalAssistantDAO`.
111. `AssistantResponse or contract error` — `PersonalAssistantDAO` trả kết quả về `PersonalAssistantView`.
112. `display result or clarification` — `PersonalAssistantView` hiển thị kết quả hoặc câu hỏi làm rõ cho Sinh viên.
113. `select citation` — Sinh viên gửi thao tác đến `PersonalAssistantView`.
114. `open(citation)` — `PersonalAssistantView` gọi phương thức của `CitationView` và chờ kết quả.
115. `void` — `CitationView` trả kết quả về `PersonalAssistantView`.
116. `showDraft(response.quizDraft)` — `PersonalAssistantView` gọi phương thức của `QuizDraftReviewView` và chờ kết quả.
117. `void` — `QuizDraftReviewView` trả kết quả về `PersonalAssistantView`.

### 3.5.5. Xem tài liệu, ghi chú và hỏi đáp bài giảng

Hình 3.11 mô tả đầy đủ các DAO trong Hình 3.5: lấy danh sách học liệu, mở trang/text layer, đọc/lưu Note và xử lý câu hỏi Tutor.

![Sequence Tutor](../diagrams/chuong-3/sequence-11-slide-tutor.png)

*Hình 3.11. Thứ tự xem tài liệu, ghi chú cá nhân và hỏi đáp bài giảng.*

Mỗi lần hỏi đều phải kiểm tra quyền hiện tại, kể cả khi Sinh viên đã hỏi trước đó trong cùng cuộc trò chuyện. Nếu Giảng viên thu hồi tài liệu trong lúc chờ, kết quả không được trả về. Nguồn của câu trả lời phải xác định đúng tài liệu và số trang.

#### Diễn giải trình tự Hình 3.11

Luồng lấy class Hình 3.5 làm chuẩn: Student mở danh sách học liệu, StudentMaterialDAO lấy tài liệu và trang/text layer được cấp quyền; PageNoteDAO đọc/lưu Note cá nhân; sau đó các DAO Tutor xử lý câu hỏi. MaterialAccessDAO kiểm quyền hiện tại trước mỗi thao tác đọc hoặc ghi. Constructor Entity chỉ đóng gói đối tượng, DAO mới truy vấn và lưu. Các nhánh ghi chú là tùy chọn; quyền không hợp lệ thì không mở nội dung bảo vệ hay gọi AI. Tổng cộng **112 thông điệp**; các nhánh alt/opt không có nghĩa đều chạy trong một lượt.

1. `loadMaterials()` — Sinh viên gửi thao tác đến `CourseMaterialLibraryView`.
2. `listMaterials(studentId)` — `CourseMaterialLibraryView` gọi phương thức của `StudentMaterialDAO` và chờ kết quả.
3. `CourseMaterial(materialData)` — `StudentMaterialDAO` gọi constructor `CourseMaterial` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
4. `material: CourseMaterial` — Đối tượng `CourseMaterial` vừa được đóng gói được trả về `StudentMaterialDAO`.
5. `materials: CourseMaterial[]` — `StudentMaterialDAO` trả kết quả về `CourseMaterialLibraryView`.
6. `display material list` — `CourseMaterialLibraryView` hiển thị kết quả hoặc thông báo tương ứng cho người dùng.
7. `openSlide(documentId)` — Sinh viên gửi thao tác đến `CourseMaterialLibraryView`.
8. `showPage(pageNumber)` — `CourseMaterialLibraryView` gọi phương thức của `SlideViewerView` và chờ kết quả.
9. `renderSlide(documentId, pageNumber)` — `SlideViewerView` gọi phương thức của `StudentMaterialDAO` và chờ kết quả.
10. `authorizeView(studentId, documentId, pageNumber)` — `StudentMaterialDAO` gọi phương thức của `MaterialAccessDAO` và chờ kết quả.
11. `PageScope(scopeData)` — `MaterialAccessDAO` gọi constructor `PageScope` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
12. `scope: PageScope` — Đối tượng `PageScope` vừa được đóng gói được trả về `MaterialAccessDAO`.
13. `PageScope or access error` — `MaterialAccessDAO` trả kết quả về `StudentMaterialDAO`.
14. `DocumentPage(pageData)` — `StudentMaterialDAO` gọi constructor `DocumentPage` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
15. `page: DocumentPage` — Đối tượng `DocumentPage` vừa được đóng gói được trả về `StudentMaterialDAO`.
16. `PageImage or access error` — `StudentMaterialDAO` trả kết quả về `SlideViewerView`.
17. `getTextLayer(documentId, pageNumber)` — `SlideViewerView` gọi phương thức của `StudentMaterialDAO` và chờ kết quả.
18. `authorizeView(studentId, documentId, pageNumber)` — `StudentMaterialDAO` gọi phương thức của `MaterialAccessDAO` và chờ kết quả.
19. `PageScope(scopeData)` — `MaterialAccessDAO` gọi constructor `PageScope` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
20. `scope: PageScope` — Đối tượng `PageScope` vừa được đóng gói được trả về `MaterialAccessDAO`.
21. `PageScope or access error` — `MaterialAccessDAO` trả kết quả về `StudentMaterialDAO`.
22. `TextLayer or access error` — `StudentMaterialDAO` trả kết quả về `SlideViewerView`.
23. `open(documentId, pageNumber)` — `SlideViewerView` gọi phương thức của `AiTutorView` và chờ kết quả.
24. `void` — `AiTutorView` trả kết quả về `SlideViewerView`.
25. `void or viewer error` — `SlideViewerView` trả kết quả về `CourseMaterialLibraryView`.
26. `void - slide displayed or access error` — `CourseMaterialLibraryView` trả kết quả về người dùng.
27. `toggleNotes()` — Sinh viên gửi thao tác đến `SlideViewerView`.
28. `loadNote(pageNumber)` — `SlideViewerView` gọi phương thức của `PageNoteView` và chờ kết quả.
29. `get(documentId, pageNumber)` — `PageNoteView` gọi phương thức của `PageNoteDAO` và chờ kết quả.
30. `authorizeView(studentId, documentId, pageNumber)` — `PageNoteDAO` gọi phương thức của `MaterialAccessDAO` và chờ kết quả.
31. `PageScope(scopeData)` — `MaterialAccessDAO` gọi constructor `PageScope` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
32. `scope: PageScope` — Đối tượng `PageScope` vừa được đóng gói được trả về `MaterialAccessDAO`.
33. `PageScope or access error` — `MaterialAccessDAO` trả kết quả về `PageNoteDAO`.
34. `PageNote(noteData)` — `PageNoteDAO` gọi constructor `PageNote` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
35. `note: PageNote` — Đối tượng `PageNote` vừa được đóng gói được trả về `PageNoteDAO`.
36. `PageNote or access error` — `PageNoteDAO` trả kết quả về `PageNoteView`.
37. `void - notes displayed or access error` — `PageNoteView` trả kết quả về `SlideViewerView`.
38. `display personal notes or error` — `SlideViewerView` hiển thị kết quả hoặc thông báo tương ứng cho người dùng.
39. `saveNote(content)` — Sinh viên gửi thao tác đến `PageNoteView`.
40. `save(documentId, pageNumber, SaveNoteRequest)` — `PageNoteView` gọi `PageNoteDAO` để kiểm quyền hiện tại và lưu Note của chính Sinh viên.
41. `authorizeView(studentId, documentId, pageNumber)` — `PageNoteDAO` gọi phương thức của `MaterialAccessDAO` và chờ kết quả.
42. `PageScope(scopeData)` — `MaterialAccessDAO` gọi constructor `PageScope` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
43. `scope: PageScope` — Đối tượng `PageScope` vừa được đóng gói được trả về `MaterialAccessDAO`.
44. `PageScope or access error` — `MaterialAccessDAO` trả kết quả về `PageNoteDAO`.
45. `PageNote(noteData)` — `PageNoteDAO` gọi constructor `PageNote` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
46. `note: PageNote` — Đối tượng `PageNote` vừa được đóng gói được trả về `PageNoteDAO`.
47. `PageNote or validation/access error` — `PageNoteDAO` trả kết quả về `PageNoteView`.
48. `display note saved or error` — `PageNoteView` hiển thị kết quả hoặc thông báo tương ứng cho người dùng.
49. `ask(question)` — Sinh viên gửi thao tác đến `AiTutorView`.
50. `ask(documentId, pageNumber, PageQuestion)` — `AiTutorView` gọi phương thức của `CourseMaterialTutorDAO` và chờ kết quả.
51. `ask(studentId, documentId, pageNumber, question)` — `CourseMaterialTutorDAO` gọi phương thức của `TutorConversationDAO` và chờ kết quả.
52. `authorizeTutor(studentId, documentId, pageNumber)` — `TutorConversationDAO` gọi phương thức của `MaterialAccessDAO` và chờ kết quả.
53. `loadEnrollment(studentId, courseOfferingId)` — `MaterialAccessDAO` tự thực hiện hàm xử lý, lấy/kiểm tra hoặc lưu dữ liệu theo phạm vi được cấp quyền; nghiệp vụ thuộc DAO.
54. `CourseEnrollment(enrollmentData)` — `MaterialAccessDAO` gọi constructor `CourseEnrollment` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
55. `enrollment: CourseEnrollment` — Đối tượng `CourseEnrollment` vừa được đóng gói được trả về `MaterialAccessDAO`.
56. `enrollment: CourseEnrollment` — Lời gọi nội bộ của `MaterialAccessDAO` trả kết quả về luồng xử lý đang gọi trong chính DAO này.
57. `loadPublication(documentId, courseOfferingId)` — `MaterialAccessDAO` tự thực hiện hàm xử lý, lấy/kiểm tra hoặc lưu dữ liệu theo phạm vi được cấp quyền; nghiệp vụ thuộc DAO.
58. `DocumentPublication(publicationData)` — `MaterialAccessDAO` gọi constructor `DocumentPublication` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
59. `publication: DocumentPublication` — Đối tượng `DocumentPublication` vừa được đóng gói được trả về `MaterialAccessDAO`.
60. `publication: DocumentPublication` — Lời gọi nội bộ của `MaterialAccessDAO` trả kết quả về luồng xử lý đang gọi trong chính DAO này.
61. `loadMaterial(documentId)` — `MaterialAccessDAO` tự thực hiện hàm xử lý, lấy/kiểm tra hoặc lưu dữ liệu theo phạm vi được cấp quyền; nghiệp vụ thuộc DAO.
62. `CourseMaterial(materialData)` — `MaterialAccessDAO` gọi constructor `CourseMaterial` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
63. `material: CourseMaterial` — Đối tượng `CourseMaterial` vừa được đóng gói được trả về `MaterialAccessDAO`.
64. `material: CourseMaterial` — Lời gọi nội bộ của `MaterialAccessDAO` trả kết quả về luồng xử lý đang gọi trong chính DAO này.
65. `PageScope(scopeData)` — `MaterialAccessDAO` gọi constructor `PageScope` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
66. `scope: PageScope` — Đối tượng `PageScope` vừa được đóng gói được trả về `MaterialAccessDAO`.
67. `PageScope or access/material-type error` — `MaterialAccessDAO` trả kết quả về `TutorConversationDAO`.
68. `askCourseMaterial(scope, question)` — `TutorConversationDAO` gọi phương thức của `AiGatewayDAO` và chờ kết quả.
69. `run(scope, question)` — `AiGatewayDAO` gọi phương thức của `TutorPipelineDAO` và chờ kết quả.
70. `search(scope, question)` — `TutorPipelineDAO` gọi phương thức của `DocumentIndexDAO` và chờ kết quả.
71. `loadIndex(documentId, documentVersion)` — `DocumentIndexDAO` tự thực hiện hàm xử lý, lấy/kiểm tra hoặc lưu dữ liệu theo phạm vi được cấp quyền; nghiệp vụ thuộc DAO.
72. `DocumentIndex(indexData)` — `DocumentIndexDAO` gọi constructor `DocumentIndex` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
73. `index: DocumentIndex` — Đối tượng `DocumentIndex` vừa được đóng gói được trả về `DocumentIndexDAO`.
74. `index: DocumentIndex` — Lời gọi nội bộ của `DocumentIndexDAO` trả kết quả về luồng xử lý đang gọi trong chính DAO này.
75. `embedding(question)` — `DocumentIndexDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` rồi chờ dữ liệu để DAO kiểm tra và sử dụng.
76. `QueryVector` — `Model Provider` trả kết quả về `DocumentIndexDAO`.
77. `findChunks(scope, question, QueryVector)` — `DocumentIndexDAO` tự thực hiện hàm xử lý, lấy/kiểm tra hoặc lưu dữ liệu theo phạm vi được cấp quyền; nghiệp vụ thuộc DAO.
78. `DocumentChunk(chunkData)` — `DocumentIndexDAO` gọi constructor `DocumentChunk` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
79. `chunk: DocumentChunk` — Đối tượng `DocumentChunk` vừa được đóng gói được trả về `DocumentIndexDAO`.
80. `CandidateChunks: DocumentChunk[]` — Lời gọi nội bộ của `DocumentIndexDAO` trả kết quả về luồng xử lý đang gọi trong chính DAO này.
81. `rerank(question, CandidateChunks)` — `DocumentIndexDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` rồi chờ dữ liệu để DAO kiểm tra và sử dụng.
82. `RankedEvidence` — `Model Provider` trả kết quả về `DocumentIndexDAO`.
83. `EvidenceSet by page` — `DocumentIndexDAO` trả kết quả về `TutorPipelineDAO`.
84. `generate answer from evidence` — `TutorPipelineDAO` gửi yêu cầu đến dịch vụ ngoài `Model Provider` rồi chờ dữ liệu để DAO kiểm tra và sử dụng.
85. `GeneratedAnswer + citations` — `Model Provider` trả kết quả về `TutorPipelineDAO`.
86. `validate(answer, evidence)` — `TutorPipelineDAO` gọi phương thức của `GroundingValidationDAO` và chờ kết quả.
87. `ValidationResult` — `GroundingValidationDAO` trả kết quả về `TutorPipelineDAO`.
88. `createResponse(responseData)` — `TutorPipelineDAO` gọi phương thức của `AnswerResponseDAO` và chờ kết quả.
89. `AnswerResponse(responseData)` — `AnswerResponseDAO` gọi constructor `AnswerResponse` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
90. `response: AnswerResponse` — Đối tượng `AnswerResponse` vừa được đóng gói được trả về `AnswerResponseDAO`.
91. `response: AnswerResponse` — `AnswerResponseDAO` trả kết quả về `TutorPipelineDAO`.
92. `AnswerResponse` — `TutorPipelineDAO` trả kết quả về `AiGatewayDAO`.
93. `AnswerResponse` — `AiGatewayDAO` trả kết quả về `TutorConversationDAO`.
94. `authorizeTutor(studentId, documentId, pageNumber)` — `TutorConversationDAO` gọi phương thức của `MaterialAccessDAO` và chờ kết quả.
95. `loadEnrollment(studentId, courseOfferingId)` — `MaterialAccessDAO` tự thực hiện hàm xử lý, lấy/kiểm tra hoặc lưu dữ liệu theo phạm vi được cấp quyền; nghiệp vụ thuộc DAO.
96. `CourseEnrollment(enrollmentData)` — `MaterialAccessDAO` gọi constructor `CourseEnrollment` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
97. `enrollment: CourseEnrollment` — Đối tượng `CourseEnrollment` vừa được đóng gói được trả về `MaterialAccessDAO`.
98. `enrollment: CourseEnrollment` — Lời gọi nội bộ của `MaterialAccessDAO` trả kết quả về luồng xử lý đang gọi trong chính DAO này.
99. `loadPublication(documentId, courseOfferingId)` — `MaterialAccessDAO` tự thực hiện hàm xử lý, lấy/kiểm tra hoặc lưu dữ liệu theo phạm vi được cấp quyền; nghiệp vụ thuộc DAO.
100. `DocumentPublication(publicationData)` — `MaterialAccessDAO` gọi constructor `DocumentPublication` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
101. `publication: DocumentPublication` — Đối tượng `DocumentPublication` vừa được đóng gói được trả về `MaterialAccessDAO`.
102. `publication: DocumentPublication` — Lời gọi nội bộ của `MaterialAccessDAO` trả kết quả về luồng xử lý đang gọi trong chính DAO này.
103. `loadMaterial(documentId)` — `MaterialAccessDAO` tự thực hiện hàm xử lý, lấy/kiểm tra hoặc lưu dữ liệu theo phạm vi được cấp quyền; nghiệp vụ thuộc DAO.
104. `CourseMaterial(materialData)` — `MaterialAccessDAO` gọi constructor `CourseMaterial` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
105. `material: CourseMaterial` — Đối tượng `CourseMaterial` vừa được đóng gói được trả về `MaterialAccessDAO`.
106. `material: CourseMaterial` — Lời gọi nội bộ của `MaterialAccessDAO` trả kết quả về luồng xử lý đang gọi trong chính DAO này.
107. `PageScope(scopeData)` — `MaterialAccessDAO` gọi constructor `PageScope` để đóng gói dữ liệu thành đối tượng, không giao xử lý hoặc lưu dữ liệu cho Entity.
108. `scope: PageScope` — Đối tượng `PageScope` vừa được đóng gói được trả về `MaterialAccessDAO`.
109. `current PageScope or access error` — `MaterialAccessDAO` trả kết quả về `TutorConversationDAO`.
110. `AnswerResponse or contract error` — `TutorConversationDAO` trả kết quả về `CourseMaterialTutorDAO`.
111. `AnswerResponse or contract error` — `CourseMaterialTutorDAO` trả kết quả về `AiTutorView`.
112. `display result` — `AiTutorView` hiển thị kết quả hoặc thông báo tương ứng cho người dùng.

### 3.5.6. Thứ tự sinh Quiz AI

Hình 3.12 chỉ mô tả cách sinh Quiz: chọn tài liệu và ràng buộc, kiểm quyền, truy xuất bằng chứng, sinh câu hỏi, kiểm định, lưu bản nháp và hiển thị kết quả. Yêu cầu được xử lý đồng bộ; Java lưu bản nháp hợp lệ ở REVIEW_REQUIRED rồi trả HTTP 200.

![Sequence Quiz](../diagrams/chuong-3/sequence-12-quiz.png)

*Hình 3.12. Thứ tự sinh và hiển thị bản nháp Quiz AI.*

Python tìm bằng chứng trong phạm vi Java đã cấp, dùng model sinh câu hỏi MCQ_SINGLE và kiểm tra cấu trúc/citation. Java kiểm tra output lần nữa, lưu Quiz, nguồn, câu hỏi và nguồn câu hỏi. Nếu thiếu bằng chứng hoặc dữ liệu không hợp lệ, hệ thống trả lỗi và không lưu câu hỏi giả. Hình kết thúc khi hiển thị bản nháp cho người tạo.

#### Diễn giải trình tự Hình 3.12

Phạm vi là quiz-generation, gồm 8 DAO và 14 phương thức liên quan đến sinh Quiz trong class Hình 3.6. Class vẫn mô tả chức năng Quiz tổng thể; các thao tác duyệt, công bố, làm bài, nộp bài và chấm điểm nằm ngoài sequence này. DAO thực hiện xử lý và lưu dữ liệu; Entity chỉ nhận dữ liệu có kiểu qua constructor để đóng gói đối tượng. Tổng cộng **50 thông điệp**; các nhánh lỗi/thành công thay thế nhau.

1. `submit(QuizRequest)` — Sinh viên/Giảng viên chọn tài liệu, nhập điều kiện và gửi yêu cầu tới `QuizCreateView`.
2. `generate(QuizRequest)` — `QuizCreateView` gọi phương thức của `QuizDAO` và chờ kết quả.
3. `create(actorId, request)` — `QuizDAO` gọi phương thức của `QuizLifecycleDAO` và chờ kết quả.
4. `authorizeGeneration(actorId, request)` — `QuizLifecycleDAO` gọi phương thức của `QuizAccessDAO` và chờ kết quả.
5. `loadDocument(documentId)` — `QuizAccessDAO` tự thực hiện xử lý hoặc lấy/kiểm tra/lưu dữ liệu; thao tác thuộc DAO.
6. `Document(documentData)` — `QuizAccessDAO` gọi constructor `Document` để đóng gói dữ liệu thành đối tượng; Entity không tự xử lý hoặc ghi dữ liệu.
7. `document: Document` — Đối tượng `Document` được đóng gói và trả về `QuizAccessDAO`.
8. `document: Document` — Lời gọi nội bộ của `QuizAccessDAO` hoàn tất và trả kết quả về DAO này.
9. `AuthorizedScope or access/validation error` — `QuizAccessDAO` trả kết quả về `QuizLifecycleDAO`.
10. `generate(InternalQuizRequest)` — `QuizLifecycleDAO` gọi phương thức của `AiGatewayDAO` và chờ kết quả.
11. `generate(scope, constraints)` — `AiGatewayDAO` gọi phương thức của `QuizGeneratorDAO` và chờ kết quả.
12. `search(scope, constraints)` — `QuizGeneratorDAO` gọi phương thức của `DocumentIndexDAO` và chờ kết quả.
13. `embedding(query)` — `DocumentIndexDAO` gọi dịch vụ ngoài `Model Provider` và chờ dữ liệu để kiểm tra trước khi sử dụng.
14. `QueryVector` — `Model Provider` trả kết quả về `DocumentIndexDAO`.
15. `rerank(query, CandidateChunks)` — `DocumentIndexDAO` gọi dịch vụ ngoài `Model Provider` và chờ dữ liệu để kiểm tra trước khi sử dụng.
16. `RankedEvidence` — `Model Provider` trả kết quả về `DocumentIndexDAO`.
17. `EvidenceSet by page` — `DocumentIndexDAO` trả kết quả về `QuizGeneratorDAO`.
18. `generate MCQ_SINGLE using JSON Schema and evidence` — `QuizGeneratorDAO` gọi dịch vụ ngoài `Model Provider` và chờ dữ liệu để kiểm tra trước khi sử dụng.
19. `generatedData: QuizDraftData` — `Model Provider` trả kết quả về `QuizGeneratorDAO`.
20. `validate(generatedData, evidence)` — `QuizGeneratorDAO` gọi phương thức của `QuizValidationDAO` và chờ kết quả.
21. `ValidationResult` — `QuizValidationDAO` trả kết quả về `QuizGeneratorDAO`.
22. `createDraft(generatedData)` — `QuizGeneratorDAO` gọi phương thức của `QuizDraftDAO` và chờ kết quả.
23. `QuizDraft(generatedData)` — `QuizDraftDAO` gọi constructor `QuizDraft` để đóng gói dữ liệu thành đối tượng; Entity không tự xử lý hoặc ghi dữ liệu.
24. `draft: QuizDraft` — Đối tượng `QuizDraft` được đóng gói và trả về `QuizDraftDAO`.
25. `draft: QuizDraft` — `QuizDraftDAO` trả kết quả về `QuizGeneratorDAO`.
26. `QuizDraft or NO_EVIDENCE/generation error` — `QuizGeneratorDAO` trả kết quả về `AiGatewayDAO`.
27. `QuizDraft or generation error` — `AiGatewayDAO` trả kết quả về `QuizLifecycleDAO`.
28. `validateQuizOutput(draft, documents, scope, expectedCount)` — `QuizLifecycleDAO` tự thực hiện xử lý hoặc lấy/kiểm tra/lưu dữ liệu; thao tác thuộc DAO.
29. `void or output-validation error` — Lời gọi nội bộ của `QuizLifecycleDAO` hoàn tất và trả kết quả về DAO này.
30. `saveQuiz(quizData)` — `QuizLifecycleDAO` tự thực hiện xử lý hoặc lấy/kiểm tra/lưu dữ liệu; thao tác thuộc DAO.
31. `Quiz(quizData)` — `QuizLifecycleDAO` gọi constructor `Quiz` để đóng gói dữ liệu thành đối tượng; Entity không tự xử lý hoặc ghi dữ liệu.
32. `quiz: Quiz` — Đối tượng `Quiz` được đóng gói và trả về `QuizLifecycleDAO`.
33. `quiz: Quiz` — Lời gọi nội bộ của `QuizLifecycleDAO` hoàn tất và trả kết quả về DAO này.
34. `saveSource(sourceData)` — `QuizLifecycleDAO` tự thực hiện xử lý hoặc lấy/kiểm tra/lưu dữ liệu; thao tác thuộc DAO.
35. `QuizSource(sourceData)` — `QuizLifecycleDAO` gọi constructor `QuizSource` để đóng gói dữ liệu thành đối tượng; Entity không tự xử lý hoặc ghi dữ liệu.
36. `source: QuizSource` — Đối tượng `QuizSource` được đóng gói và trả về `QuizLifecycleDAO`.
37. `source: QuizSource` — Lời gọi nội bộ của `QuizLifecycleDAO` hoàn tất và trả kết quả về DAO này.
38. `saveQuestion(questionData)` — `QuizLifecycleDAO` tự thực hiện xử lý hoặc lấy/kiểm tra/lưu dữ liệu; thao tác thuộc DAO.
39. `QuizQuestion(questionData)` — `QuizLifecycleDAO` gọi constructor `QuizQuestion` để đóng gói dữ liệu thành đối tượng; Entity không tự xử lý hoặc ghi dữ liệu.
40. `question: QuizQuestion` — Đối tượng `QuizQuestion` được đóng gói và trả về `QuizLifecycleDAO`.
41. `question: QuizQuestion` — Lời gọi nội bộ của `QuizLifecycleDAO` hoàn tất và trả kết quả về DAO này.
42. `saveQuestionSource(sourceData)` — `QuizLifecycleDAO` tự thực hiện xử lý hoặc lấy/kiểm tra/lưu dữ liệu; thao tác thuộc DAO.
43. `QuizQuestionSource(sourceData)` — `QuizLifecycleDAO` gọi constructor `QuizQuestionSource` để đóng gói dữ liệu thành đối tượng; Entity không tự xử lý hoặc ghi dữ liệu.
44. `questionSource: QuizQuestionSource` — Đối tượng `QuizQuestionSource` được đóng gói và trả về `QuizLifecycleDAO`.
45. `questionSource: QuizQuestionSource` — Lời gọi nội bộ của `QuizLifecycleDAO` hoàn tất và trả kết quả về DAO này.
46. `QuizDraft(REVIEW_REQUIRED) or contract error` — `QuizLifecycleDAO` trả kết quả về `QuizDAO`.
47. `HTTP 200 QuizDraft or contract error` — `QuizDAO` trả kết quả về `QuizCreateView`.
48. `displayError(errorCode)` — `QuizCreateView` hiển thị bản nháp hoặc lỗi tương ứng cho người dùng.
49. `showQuestions(quiz)` — `QuizCreateView` gọi phương thức của `QuizReviewView` và chờ kết quả.
50. `displayDraft(quiz)` — `QuizReviewView` hiển thị bản nháp hoặc lỗi tương ứng cho người dùng.

### 3.5.7. Luồng chuẩn bị tài liệu

Hình 3.13 áp dụng cho cả PDF cá nhân và PDF bài giảng. Tài liệu được đọc theo từng trang để giữ nguồn chính xác.

![Sequence index](../diagrams/chuong-3/sequence-14-document-indexing.png)

*Hình 3.13. Tiếp nhận, chuẩn bị và đồng bộ trạng thái tài liệu.*

Phần AI xác nhận đã nhận công việc trước, sau đó mới xử lý phía sau. Hệ thống chính định kỳ hỏi tình trạng và cập nhật cho người dùng. Chỉ PDF có thể đọc được chữ mới được chấp nhận. PDF bị khóa hoặc chỉ gồm hình ảnh phải được báo lỗi rõ ràng. Tài liệu xử lý xong vẫn cần Giảng viên chủ động công bố trước khi Sinh viên sử dụng.

### 3.5.8. Các trạng thái của bộ câu hỏi

Hình 3.14 thể hiện những trạng thái mà một bộ câu hỏi có thể đi qua, tách biệt với các lần Sinh viên làm bài.

![State Quiz](../diagrams/chuong-3/state-machine-15-quiz-lifecycle.png)

*Hình 3.14. Trạng thái của bộ câu hỏi và điều kiện chuyển trạng thái.*

Bộ câu hỏi chỉ chuyển từ đang tạo sang chờ duyệt khi toàn bộ câu hỏi hợp lệ. Sinh viên chấp nhận bộ cá nhân để bắt đầu ôn; Giảng viên công bố bộ của lớp sau khi xem lại. Mỗi lần làm bài tạo một lịch sử riêng và không đưa bộ câu hỏi quay lại trạng thái đang tạo. Yêu cầu tạo lại sinh một bộ mới, không ghi đè bộ cũ. Hệ thống chính chấm điểm, AI không chấm.

## 3.6. Thiết kế bảo mật và phân quyền

### 3.6.1. Quyền của từng vai trò

| Nhóm dữ liệu hoặc chức năng | Sinh viên | Giảng viên | Quản trị viên | Phần AI |
|---|---|---|---|---|
| Lớp học phần và thành viên | Gửi yêu cầu và xem lớp đã được phép tham gia | Tạo, quản lý lớp của mình và duyệt Sinh viên | Quản lý danh mục, giám sát và khóa khi cần | Không đọc dữ liệu thành viên lớp |
| PDF bài giảng | Xem, ghi chú và hỏi đáp khi đã được duyệt | Tải lên, công bố, thu hồi và dùng làm nguồn tạo câu hỏi | Chỉ giám sát thông tin cần thiết | Chỉ xử lý đúng tài liệu và trang được hệ thống chính cho phép |
| PDF cá nhân và cuộc trò chuyện | Chỉ chủ sở hữu được sử dụng | Không được đọc | Không mặc định được đọc | Chỉ xử lý trong từng yêu cầu đã được cho phép |
| Bộ câu hỏi, lượt làm và kết quả | Tạo, xem lại và làm bộ cá nhân hoặc bộ của lớp | Tạo, xem lại và công bố bộ của lớp | Không quản lý bộ câu hỏi cá nhân | Chỉ tạo bản nháp có nguồn, không chấm điểm |
| Dashboard, ghi chú và kế hoạch | Chủ sở hữu được xem và thay đổi trong phạm vi cho phép | Không quản lý dữ liệu học riêng của Sinh viên | Không sửa tiến độ cá nhân | Không tính điểm, tiến độ hoặc kế hoạch |

### 3.6.2. Bảo vệ dữ liệu và kiểm tra quyền

Kiểm tra vai trò chỉ là bước đầu. Mỗi thao tác còn phải kiểm tra người dùng có sở hữu tài liệu hay không, có còn thuộc lớp hay không, tài liệu có đang được công bố không và có đúng phiên bản không. Việc ẩn một nút trên trang web không thay thế việc kiểm tra tại hệ thống chính.

Liên kết dùng để xem PDF chỉ có hiệu lực trong thời gian ngắn và chỉ được cấp sau khi kiểm tra quyền. Khi Giảng viên thu hồi tài liệu, yêu cầu tiếp theo phải bị từ chối. Nội dung PDF và câu hỏi của người dùng chỉ được xem là dữ liệu tham khảo, không được coi là lệnh có thể thay đổi quy tắc hệ thống.

Thông báo lỗi không được để lộ vị trí tệp nội bộ, khóa truy cập hoặc thông tin của dịch vụ AI. Mật khẩu cơ sở dữ liệu và khóa kết nối không được ghi vào mã nguồn hoặc báo cáo. Nhật ký chỉ lưu ai đã làm gì, với đối tượng nào và kết quả ra sao; không lưu toàn bộ câu hỏi, câu trả lời hoặc nội dung PDF.

### 3.6.3. Kế hoạch kiểm tra thiết kế

| Nhóm kiểm tra | Nội dung cần kiểm tra | Minh chứng cần lưu |
|---|---|---|
| Trao đổi dữ liệu | Dữ liệu đúng và sai; trường bắt buộc; phiên bản trao đổi | Kết quả kiểm tra ở cả hệ thống chính và phần AI |
| Tách biệt người dùng | Chủ sở hữu, tài liệu, phiên bản, trang được phép và việc thu hồi trong lúc chờ | Dữ liệu mẫu và mã theo dõi không chứa thông tin riêng tư |
| Hỏi đáp tài liệu | Tìm đúng nội dung, trả lời đúng nguồn, từ chối khi thiếu căn cứ và không làm theo lệnh ẩn trong PDF | Phiên bản bộ dữ liệu, nguồn tham chiếu, cách chấm và kết quả theo từng nhóm câu hỏi |
| Sinh bộ câu hỏi | Đúng bốn phương án, một đáp án, nguồn đúng và quy trình duyệt | Kết quả kiểm tra quy tắc cùng các mẫu lỗi đã kiểm soát |
| Công việc xử lý phía sau | Trạng thái, hết thời gian chờ, thử lại và không tạo dữ liệu trùng | Lịch sử trạng thái và số lượng bản ghi, không lưu nội dung riêng tư vào nhật ký |
| Giao diện và luồng đầy đủ | Ba vai trò, quy định tải PDF, nguồn theo trang, xem lại bộ câu hỏi, Dashboard và lịch tuần | Kết quả chạy luồng và ảnh chụp dữ liệu minh họa có nhãn |
| Chất lượng sử dụng | Hiển thị trên màn hình nhỏ, dùng bàn phím, thời gian phản hồi và nhiều người dùng cùng lúc | Cấu hình môi trường, số trường hợp thử, cách đo và kết quả |

Không ghi các con số về độ chính xác hoặc thời gian phản hồi như kết quả thực tế nếu chưa có lần đo hợp lệ. Việc đánh giá hỏi đáp phải tách hai vấn đề: hệ thống có tìm đúng đoạn nguồn hay không và câu trả lời có bám đúng đoạn đó hay không. Với câu hỏi không có câu trả lời trong tài liệu, khả năng từ chối đúng cũng là một tiêu chí đánh giá.

## 3.7. Tổng kết chương

Chương 3 đã chuyển các yêu cầu thành thiết kế có thể triển khai và kiểm tra. Phần chung gồm kiến trúc, các nhóm dữ liệu, lớp học phần, xử lý tài liệu, trạng thái bộ câu hỏi, kế hoạch học tập, Dashboard và phân quyền. Ba chức năng AI được mô tả bằng sơ đồ lớp, sơ đồ hoạt động và sơ đồ trình tự để làm rõ phần nào kiểm tra quyền, phần nào xử lý nội dung và phần nào quyết định kết quả cuối cùng.

Mỗi hình đều có câu dẫn, chú thích và đoạn giải thích. Màu sắc được lựa chọn theo loại sơ đồ tham khảo từ Visual Paradigm, không bắt buộc tất cả dùng màu xám. Thiết kế không đồng nghĩa tính năng đã hoàn tất hoặc chất lượng AI đã đạt yêu cầu; các kết luận đó chỉ được đưa ra sau khi có mã nguồn và kết quả kiểm thử thực tế.
