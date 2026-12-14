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

Các sơ đồ chỉ giữ hàm nghiệp vụ chính: không mở rộng mỗi lần đọc bản ghi hoặc ghi từng bảng thành một hàm vụn. Mỗi Entity tham gia vẫn có lifeline và lời gọi constructor riêng. Các sơ đồ lớp trong mục này sử dụng mô hình View–DAO–Entity theo form thống nhất của báo cáo. Các lớp được trình bày trên một mặt phẳng, không chia thành các khung riêng: View nằm ở phía trên, DAO ở giữa và Entity ở phía dưới. Nhóm View thể hiện màn hình người dùng thao tác. Nhóm DAO đại diện cho các điểm truy cập, kiểm tra phạm vi và trao đổi dữ liệu với phần nghiệp vụ hoặc phần AI; ký hiệu này không có nghĩa Frontend được phép gọi cơ sở dữ liệu trực tiếp, vì mọi yêu cầu vẫn phải đi qua API Java. Nhóm Entity chứa thuộc tính và constructor dùng để đóng gói dữ liệu thành đối tượng. Hàm đọc, tìm kiếm, kiểm tra, lưu và cập nhật thuộc DAO; không gọi các hàm này vào Entity. Bản ghi có kiểu XxxData chứa đúng các trường của lớp Xxx đang vẽ; DAO chuẩn bị/kiểm tra dữ liệu trước khi gọi constructor. Các lớp DAO đóng gói phản hồi không phải bảng dữ liệu mới. OpenRouterAPI mang stereotype external, mô tả giao tiếp tới dịch vụ ngoài với hai thao tác createEmbedding và createChatCompletion; không phải View, DAO hay Entity nội bộ. Chỉ các DAO phía Python gọi dịch vụ này. Đường phụ thuộc, liên kết, kết tập và hợp thành dùng ký hiệu UML tương ứng. Tên trong sơ đồ là tên thiết kế phục vụ báo cáo, không khẳng định toàn bộ các lớp đã được triển khai đầy đủ.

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

Giữ nguyên nội dung, endpoint và thứ tự các thông điệp nghiệp vụ. Phần thực thi tại ModelProvider được tính thành bước riêng, nằm sau lời gọi và trước phản hồi. Tổng cộng **110 bước**, gồm 102 thông điệp và 8 bước thực thi ModelProvider. View, DAO và Entity giữ cách thể hiện hiện có; các nhánh thay thế không chạy đồng thời.

1. `Student` gọi `openAssistant()` trên `PersonalDocumentsView`.
2. `PersonalDocumentsView` gọi `open()` trên `PersonalAssistantView`.
3. `PersonalAssistantView` trả `void` về `PersonalDocumentsView`, kết thúc lời gọi đang chờ.
4. `PersonalDocumentsView` trả `void - assistant displayed` về `Student`, kết thúc lời gọi đang chờ.
5. `Student` gọi `submitPrompt()` trên `PersonalAssistantView`.
6. `PersonalAssistantView` gọi `postMessage()` trên `PersonalAssistantDAO`.
7. `PersonalAssistantDAO` gọi constructor `MessageRequest()` của `MessageRequest` với bản ghi dữ liệu để đóng gói đối tượng.
8. Lớp `MessageRequest` thực hiện `MessageRequest()` để khởi tạo thực thể.
9. `MessageRequest` trả `request: MessageRequest` về `PersonalAssistantDAO`, kết thúc lời gọi đang chờ.
10. `PersonalAssistantDAO` gọi `run()` trên `ConversationDAO`.
11. `ConversationDAO` gọi `loadAuthorizedSnapshot()` trên `ConversationScopeDAO`.
12. `ConversationScopeDAO` gọi constructor `Student()` của `Student` với bản ghi dữ liệu để đóng gói đối tượng.
13. Lớp `Student` thực hiện `Student()` để khởi tạo thực thể.
14. `Student` trả `studentRecord: Student` về `ConversationScopeDAO`, kết thúc lời gọi đang chờ.
15. `ConversationScopeDAO` gọi constructor `ChatConversation()` của `ChatConversation` với bản ghi dữ liệu để đóng gói đối tượng.
16. Lớp `ChatConversation` thực hiện `ChatConversation()` để khởi tạo thực thể.
17. `ChatConversation` trả `conversation: ChatConversation` về `ConversationScopeDAO`, kết thúc lời gọi đang chờ.
18. `ConversationScopeDAO` gọi constructor `PersonalDocument()` của `PersonalDocument` với bản ghi dữ liệu để đóng gói đối tượng.
19. Lớp `PersonalDocument` thực hiện `PersonalDocument()` để khởi tạo thực thể.
20. `PersonalDocument` trả `document: PersonalDocument` về `ConversationScopeDAO`, kết thúc lời gọi đang chờ.
21. `ConversationScopeDAO` gọi constructor `ConversationDocument()` của `ConversationDocument` với bản ghi dữ liệu để đóng gói đối tượng.
22. Lớp `ConversationDocument` thực hiện `ConversationDocument()` để khởi tạo thực thể.
23. `ConversationDocument` trả `conversationSource: ConversationDocument` về `ConversationScopeDAO`, kết thúc lời gọi đang chờ.
24. `ConversationScopeDAO` trả `scope: AuthorizedScope or accessError` về `ConversationDAO`, kết thúc lời gọi đang chờ.
25. `ConversationDAO` gọi `runAssistant()` trên `AiGatewayDAO`.
26. `AiGatewayDAO` gọi `run()` trên `OrchestratorDAO`.
27. `OrchestratorDAO` gọi `createChatCompletion()` trên `ModelProvider`.
28. `ModelProvider` thực thi `createChatCompletion()` trong activation; kết quả được trả về ở bước 29.
29. `ModelProvider` trả `completion: ChatCompletionResponse` về `OrchestratorDAO`, kết thúc lời gọi đang chờ.
30. `OrchestratorDAO` gọi constructor `AgentRun()` của `AgentRun` với bản ghi dữ liệu để đóng gói đối tượng.
31. Lớp `AgentRun` thực hiện `AgentRun()` để khởi tạo thực thể.
32. `AgentRun` trả `run: AgentRun` về `OrchestratorDAO`, kết thúc lời gọi đang chờ.
33. `OrchestratorDAO` gọi `execute()` trên `AskDocumentDAO`.
34. `AskDocumentDAO` gọi `search()` trên `DocumentIndexDAO`.
35. `DocumentIndexDAO` gọi constructor `DocumentIndex()` của `DocumentIndex` với bản ghi dữ liệu để đóng gói đối tượng.
36. Lớp `DocumentIndex` thực hiện `DocumentIndex()` để khởi tạo thực thể.
37. `DocumentIndex` trả `index: DocumentIndex` về `DocumentIndexDAO`, kết thúc lời gọi đang chờ.
38. `DocumentIndexDAO` gọi `createEmbedding()` trên `ModelProvider`.
39. `ModelProvider` thực thi `createEmbedding()` trong activation; kết quả được trả về ở bước 40.
40. `ModelProvider` trả `embeddingResult: EmbeddingResponse` về `DocumentIndexDAO`, kết thúc lời gọi đang chờ.
41. `DocumentIndexDAO` gọi constructor `DocumentChunk()` của `DocumentChunk` với bản ghi dữ liệu để đóng gói đối tượng.
42. Lớp `DocumentChunk` thực hiện `DocumentChunk()` để khởi tạo thực thể.
43. `DocumentChunk` trả `chunk: DocumentChunk` về `DocumentIndexDAO`, kết thúc lời gọi đang chờ.
44. `DocumentIndexDAO` gọi `createChatCompletion()` trên `ModelProvider`.
45. `ModelProvider` thực thi `createChatCompletion()` trong activation; kết quả được trả về ở bước 46.
46. `ModelProvider` trả `completion: ChatCompletionResponse` về `DocumentIndexDAO`, kết thúc lời gọi đang chờ.
47. `DocumentIndexDAO` trả `evidence: EvidenceSet` về `AskDocumentDAO`, kết thúc lời gọi đang chờ.
48. `AskDocumentDAO` gọi `createChatCompletion()` trên `ModelProvider`.
49. `ModelProvider` thực thi `createChatCompletion()` trong activation; kết quả được trả về ở bước 50.
50. `ModelProvider` trả `completion: ChatCompletionResponse` về `AskDocumentDAO`, kết thúc lời gọi đang chờ.
51. `AskDocumentDAO` gọi `validate()` trên `GroundingValidationDAO`.
52. `GroundingValidationDAO` trả `validation: ValidationResult` về `AskDocumentDAO`, kết thúc lời gọi đang chờ.
53. `AskDocumentDAO` trả `result: AnswerResult or NO_EVIDENCE` về `OrchestratorDAO`, kết thúc lời gọi đang chờ.
54. `OrchestratorDAO` gọi `execute()` trên `SummarizeDocumentDAO`.
55. `SummarizeDocumentDAO` gọi `search()` trên `DocumentIndexDAO`.
56. `DocumentIndexDAO` trả `evidence: EvidenceSet` về `SummarizeDocumentDAO`, kết thúc lời gọi đang chờ.
57. `SummarizeDocumentDAO` gọi `createChatCompletion()` trên `ModelProvider`.
58. `ModelProvider` thực thi `createChatCompletion()` trong activation; kết quả được trả về ở bước 59.
59. `ModelProvider` trả `completion: ChatCompletionResponse` về `SummarizeDocumentDAO`, kết thúc lời gọi đang chờ.
60. `SummarizeDocumentDAO` gọi `validate()` trên `GroundingValidationDAO`.
61. `GroundingValidationDAO` trả `validation: ValidationResult` về `SummarizeDocumentDAO`, kết thúc lời gọi đang chờ.
62. `SummarizeDocumentDAO` trả `result: SummaryResult or NO_EVIDENCE` về `OrchestratorDAO`, kết thúc lời gọi đang chờ.
63. `OrchestratorDAO` gọi `execute()` trên `GenerateQuizDAO`.
64. `GenerateQuizDAO` gọi `search()` trên `DocumentIndexDAO`.
65. `DocumentIndexDAO` gọi `createEmbedding()` trên `ModelProvider`.
66. `ModelProvider` thực thi `createEmbedding()` trong activation; kết quả được trả về ở bước 67.
67. `ModelProvider` trả `embeddingResult: EmbeddingResponse` về `DocumentIndexDAO`, kết thúc lời gọi đang chờ.
68. `DocumentIndexDAO` gọi `createChatCompletion()` trên `ModelProvider`.
69. `ModelProvider` thực thi `createChatCompletion()` trong activation; kết quả được trả về ở bước 70.
70. `ModelProvider` trả `completion: ChatCompletionResponse` về `DocumentIndexDAO`, kết thúc lời gọi đang chờ.
71. `DocumentIndexDAO` trả `evidence: EvidenceSet` về `GenerateQuizDAO`, kết thúc lời gọi đang chờ.
72. `GenerateQuizDAO` gọi `createChatCompletion()` trên `ModelProvider`.
73. `ModelProvider` thực thi `createChatCompletion()` trong activation; kết quả được trả về ở bước 74.
74. `ModelProvider` trả `completion: ChatCompletionResponse` về `GenerateQuizDAO`, kết thúc lời gọi đang chờ.
75. `GenerateQuizDAO` gọi `validate()` trên `GroundingValidationDAO`.
76. `GroundingValidationDAO` trả `validation: ValidationResult` về `GenerateQuizDAO`, kết thúc lời gọi đang chờ.
77. `GenerateQuizDAO` gọi `createDraft()` trên `QuizDraftDAO`.
78. `QuizDraftDAO` gọi constructor `QuizDraft()` của `QuizDraft` với bản ghi dữ liệu để đóng gói đối tượng.
79. Lớp `QuizDraft` thực hiện `QuizDraft()` để khởi tạo thực thể.
80. `QuizDraft` trả `draft: QuizDraft` về `QuizDraftDAO`, kết thúc lời gọi đang chờ.
81. `QuizDraftDAO` trả `draft: QuizDraft` về `GenerateQuizDAO`, kết thúc lời gọi đang chờ.
82. `GenerateQuizDAO` trả `draft: QuizDraft or NO_EVIDENCE` về `OrchestratorDAO`, kết thúc lời gọi đang chờ.
83. `OrchestratorDAO` gọi `createResponse()` trên `AssistantResponseDAO`.
84. `AssistantResponseDAO` gọi constructor `PageCitation()` của `PageCitation` với bản ghi dữ liệu để đóng gói đối tượng.
85. Lớp `PageCitation` thực hiện `PageCitation()` để khởi tạo thực thể.
86. `PageCitation` trả `citation: PageCitation` về `AssistantResponseDAO`, kết thúc lời gọi đang chờ.
87. `AssistantResponseDAO` gọi constructor `AssistantResponse()` của `AssistantResponse` với bản ghi dữ liệu để đóng gói đối tượng.
88. Lớp `AssistantResponse` thực hiện `AssistantResponse()` để khởi tạo thực thể.
89. `AssistantResponse` trả `response: AssistantResponse` về `AssistantResponseDAO`, kết thúc lời gọi đang chờ.
90. `AssistantResponseDAO` trả `response: AssistantResponse` về `OrchestratorDAO`, kết thúc lời gọi đang chờ.
91. `OrchestratorDAO` trả `response: AssistantResponse` về `AiGatewayDAO`, kết thúc lời gọi đang chờ.
92. `AiGatewayDAO` trả `response: AssistantResponse` về `ConversationDAO`, kết thúc lời gọi đang chờ.
93. `ConversationDAO` gọi `validateResult()` trên `ConversationScopeDAO`.
94. `ConversationScopeDAO` trả `void or accessOrCitationError` về `ConversationDAO`, kết thúc lời gọi đang chờ.
95. `ConversationDAO` gọi `saveDraft()` trên `QuizStorageDAO`.
96. `QuizStorageDAO` gọi constructor `Quiz()` của `Quiz` với bản ghi dữ liệu để đóng gói đối tượng.
97. Lớp `Quiz` thực hiện `Quiz()` để khởi tạo thực thể.
98. `Quiz` trả `savedQuiz: Quiz` về `QuizStorageDAO`, kết thúc lời gọi đang chờ.
99. `QuizStorageDAO` trả `quiz: Quiz` về `ConversationDAO`, kết thúc lời gọi đang chờ.
100. `ConversationDAO` gọi constructor `ChatMessage()` của `ChatMessage` với bản ghi dữ liệu để đóng gói đối tượng.
101. Lớp `ChatMessage` thực hiện `ChatMessage()` để khởi tạo thực thể.
102. `ChatMessage` trả `message: ChatMessage` về `ConversationDAO`, kết thúc lời gọi đang chờ.
103. `ConversationDAO` trả `response: AssistantResponse or contractError` về `PersonalAssistantDAO`, kết thúc lời gọi đang chờ.
104. `PersonalAssistantDAO` trả `response: AssistantResponse or contractError` về `PersonalAssistantView`, kết thúc lời gọi đang chờ.
105. `PersonalAssistantView` hiển thị kết quả hoặc yêu cầu làm rõ cho `Student`.
106. `Student` gọi `openCitation()` trên `PersonalAssistantView`.
107. `PersonalAssistantView` gọi `open()` trên `CitationView`.
108. `CitationView` trả `void` về `PersonalAssistantView`, kết thúc lời gọi đang chờ.
109. `PersonalAssistantView` gọi `showDraft()` trên `QuizDraftReviewView`.
110. `QuizDraftReviewView` trả `void` về `PersonalAssistantView`, kết thúc lời gọi đang chờ.

### 3.5.5. Xem tài liệu, ghi chú và hỏi đáp bài giảng

Hình 3.11 mô tả đầy đủ các DAO trong Hình 3.5: lấy danh sách học liệu, mở trang/text layer, đọc/lưu Note và xử lý câu hỏi Tutor.

![Sequence Tutor](../diagrams/chuong-3/sequence-11-slide-tutor.png)

*Hình 3.11. Thứ tự xem tài liệu, ghi chú cá nhân và hỏi đáp bài giảng.*

Mỗi lần hỏi đều phải kiểm tra quyền hiện tại, kể cả khi Sinh viên đã hỏi trước đó trong cùng cuộc trò chuyện. Nếu Giảng viên thu hồi tài liệu trong lúc chờ, kết quả không được trả về. Nguồn của câu trả lời phải xác định đúng tài liệu và số trang.

#### Diễn giải trình tự Hình 3.11

Giữ nguyên nội dung, endpoint và thứ tự các thông điệp nghiệp vụ. Phần thực thi tại ModelProvider được tính thành bước riêng, nằm sau lời gọi và trước phản hồi. Tổng cộng **99 bước**, gồm 95 thông điệp và 4 bước thực thi ModelProvider. View, DAO và Entity giữ cách thể hiện hiện có; các nhánh thay thế không chạy đồng thời.

1. `Student` gọi `loadMaterials()` trên `CourseMaterialLibraryView`.
2. `CourseMaterialLibraryView` gọi `listMaterials()` trên `StudentMaterialDAO`.
3. `StudentMaterialDAO` gọi constructor `CourseMaterial()` của `CourseMaterial` với bản ghi dữ liệu để đóng gói đối tượng.
4. Lớp `CourseMaterial` thực hiện `CourseMaterial()` để khởi tạo thực thể.
5. `CourseMaterial` trả `material: CourseMaterial` về `StudentMaterialDAO`, kết thúc lời gọi đang chờ.
6. `StudentMaterialDAO` trả `materials: CourseMaterial[]` về `CourseMaterialLibraryView`, kết thúc lời gọi đang chờ.
7. `CourseMaterialLibraryView` trả `materials: CourseMaterial[]` về `Student`, kết thúc lời gọi đang chờ.
8. `Student` gọi `openSlide()` trên `CourseMaterialLibraryView`.
9. `CourseMaterialLibraryView` gọi `showPage()` trên `SlideViewerView`.
10. `SlideViewerView` gọi `renderSlide()` trên `StudentMaterialDAO`.
11. `StudentMaterialDAO` gọi `authorizeView()` trên `MaterialAccessDAO`.
12. `MaterialAccessDAO` gọi constructor `Student()` của `Student` với bản ghi dữ liệu để đóng gói đối tượng.
13. Lớp `Student` thực hiện `Student()` để khởi tạo thực thể.
14. `Student` trả `studentRecord: Student` về `MaterialAccessDAO`, kết thúc lời gọi đang chờ.
15. `MaterialAccessDAO` gọi constructor `CourseOffering()` của `CourseOffering` với bản ghi dữ liệu để đóng gói đối tượng.
16. Lớp `CourseOffering` thực hiện `CourseOffering()` để khởi tạo thực thể.
17. `CourseOffering` trả `offering: CourseOffering` về `MaterialAccessDAO`, kết thúc lời gọi đang chờ.
18. `MaterialAccessDAO` gọi constructor `CourseEnrollment()` của `CourseEnrollment` với bản ghi dữ liệu để đóng gói đối tượng.
19. Lớp `CourseEnrollment` thực hiện `CourseEnrollment()` để khởi tạo thực thể.
20. `CourseEnrollment` trả `enrollment: CourseEnrollment` về `MaterialAccessDAO`, kết thúc lời gọi đang chờ.
21. `MaterialAccessDAO` gọi constructor `DocumentPublication()` của `DocumentPublication` với bản ghi dữ liệu để đóng gói đối tượng.
22. Lớp `DocumentPublication` thực hiện `DocumentPublication()` để khởi tạo thực thể.
23. `DocumentPublication` trả `publication: DocumentPublication` về `MaterialAccessDAO`, kết thúc lời gọi đang chờ.
24. `MaterialAccessDAO` gọi constructor `PageScope()` của `PageScope` với bản ghi dữ liệu để đóng gói đối tượng.
25. Lớp `PageScope` thực hiện `PageScope()` để khởi tạo thực thể.
26. `PageScope` trả `scope: PageScope` về `MaterialAccessDAO`, kết thúc lời gọi đang chờ.
27. `MaterialAccessDAO` trả `scope: PageScope or accessError` về `StudentMaterialDAO`, kết thúc lời gọi đang chờ.
28. `StudentMaterialDAO` gọi constructor `DocumentPage()` của `DocumentPage` với bản ghi dữ liệu để đóng gói đối tượng.
29. Lớp `DocumentPage` thực hiện `DocumentPage()` để khởi tạo thực thể.
30. `DocumentPage` trả `page: DocumentPage` về `StudentMaterialDAO`, kết thúc lời gọi đang chờ.
31. `StudentMaterialDAO` gọi constructor `LearningProgress()` của `LearningProgress` với bản ghi dữ liệu để đóng gói đối tượng.
32. Lớp `LearningProgress` thực hiện `LearningProgress()` để khởi tạo thực thể.
33. `LearningProgress` trả `progress: LearningProgress` về `StudentMaterialDAO`, kết thúc lời gọi đang chờ.
34. `StudentMaterialDAO` trả `page: DocumentPage or accessError` về `SlideViewerView`, kết thúc lời gọi đang chờ.
35. `SlideViewerView` gọi `open()` trên `AiTutorView`.
36. `AiTutorView` trả `void` về `SlideViewerView`, kết thúc lời gọi đang chờ.
37. `SlideViewerView` trả `void - slide displayed or access error` về `CourseMaterialLibraryView`, kết thúc lời gọi đang chờ.
38. `CourseMaterialLibraryView` trả `void - slide displayed or access error` về `Student`, kết thúc lời gọi đang chờ.
39. `Student` gọi `loadNote()` trên `PageNoteView`.
40. `PageNoteView` gọi `get()` trên `PageNoteDAO`.
41. `PageNoteDAO` gọi constructor `PageNote()` của `PageNote` với bản ghi dữ liệu để đóng gói đối tượng.
42. Lớp `PageNote` thực hiện `PageNote()` để khởi tạo thực thể.
43. `PageNote` trả `note: PageNote` về `PageNoteDAO`, kết thúc lời gọi đang chờ.
44. `PageNoteDAO` trả `note: PageNote or accessError` về `PageNoteView`, kết thúc lời gọi đang chờ.
45. `PageNoteView` trả `void - notes displayed or access error` về `Student`, kết thúc lời gọi đang chờ.
46. `Student` gọi `saveNote()` trên `PageNoteView`.
47. `PageNoteView` gọi `save()` trên `PageNoteDAO`.
48. `PageNoteDAO` gọi constructor `PageNote()` của `PageNote` với bản ghi dữ liệu để đóng gói đối tượng.
49. Lớp `PageNote` thực hiện `PageNote()` để khởi tạo thực thể.
50. `PageNote` trả `note: PageNote` về `PageNoteDAO`, kết thúc lời gọi đang chờ.
51. `PageNoteDAO` trả `note: PageNote or validationOrAccessError` về `PageNoteView`, kết thúc lời gọi đang chờ.
52. `PageNoteView` trả `void - note saved or error` về `Student`, kết thúc lời gọi đang chờ.
53. `Student` gọi `ask()` trên `AiTutorView`.
54. `AiTutorView` gọi `ask()` trên `CourseMaterialTutorDAO`.
55. `CourseMaterialTutorDAO` gọi constructor `PageQuestion()` của `PageQuestion` với bản ghi dữ liệu để đóng gói đối tượng.
56. Lớp `PageQuestion` thực hiện `PageQuestion()` để khởi tạo thực thể.
57. `PageQuestion` trả `pageQuestion: PageQuestion` về `CourseMaterialTutorDAO`, kết thúc lời gọi đang chờ.
58. `CourseMaterialTutorDAO` gọi `ask()` trên `TutorConversationDAO`.
59. `TutorConversationDAO` gọi `authorizeTutor()` trên `MaterialAccessDAO`.
60. `MaterialAccessDAO` trả `scope: PageScope or accessError` về `TutorConversationDAO`, kết thúc lời gọi đang chờ.
61. `TutorConversationDAO` gọi `askCourseMaterial()` trên `AiGatewayDAO`.
62. `AiGatewayDAO` gọi `run()` trên `TutorPipelineDAO`.
63. `TutorPipelineDAO` gọi `createChatCompletion()` trên `ModelProvider`.
64. `ModelProvider` thực thi `createChatCompletion()` trong activation; kết quả được trả về ở bước 65.
65. `ModelProvider` trả `completion: ChatCompletionResponse` về `TutorPipelineDAO`, kết thúc lời gọi đang chờ.
66. `TutorPipelineDAO` gọi `search()` trên `DocumentIndexDAO`.
67. `DocumentIndexDAO` gọi constructor `DocumentIndex()` của `DocumentIndex` với bản ghi dữ liệu để đóng gói đối tượng.
68. Lớp `DocumentIndex` thực hiện `DocumentIndex()` để khởi tạo thực thể.
69. `DocumentIndex` trả `index: DocumentIndex` về `DocumentIndexDAO`, kết thúc lời gọi đang chờ.
70. `DocumentIndexDAO` gọi `createEmbedding()` trên `ModelProvider`.
71. `ModelProvider` thực thi `createEmbedding()` trong activation; kết quả được trả về ở bước 72.
72. `ModelProvider` trả `embeddingResult: EmbeddingResponse` về `DocumentIndexDAO`, kết thúc lời gọi đang chờ.
73. `DocumentIndexDAO` gọi constructor `DocumentChunk()` của `DocumentChunk` với bản ghi dữ liệu để đóng gói đối tượng.
74. Lớp `DocumentChunk` thực hiện `DocumentChunk()` để khởi tạo thực thể.
75. `DocumentChunk` trả `chunk: DocumentChunk` về `DocumentIndexDAO`, kết thúc lời gọi đang chờ.
76. `DocumentIndexDAO` gọi `createChatCompletion()` trên `ModelProvider`.
77. `ModelProvider` thực thi `createChatCompletion()` trong activation; kết quả được trả về ở bước 78.
78. `ModelProvider` trả `completion: ChatCompletionResponse` về `DocumentIndexDAO`, kết thúc lời gọi đang chờ.
79. `DocumentIndexDAO` trả `evidence: EvidenceSet` về `TutorPipelineDAO`, kết thúc lời gọi đang chờ.
80. `TutorPipelineDAO` gọi `createChatCompletion()` trên `ModelProvider`.
81. `ModelProvider` thực thi `createChatCompletion()` trong activation; kết quả được trả về ở bước 82.
82. `ModelProvider` trả `completion: ChatCompletionResponse` về `TutorPipelineDAO`, kết thúc lời gọi đang chờ.
83. `TutorPipelineDAO` gọi `validate()` trên `GroundingValidationDAO`.
84. `GroundingValidationDAO` trả `validation: ValidationResult` về `TutorPipelineDAO`, kết thúc lời gọi đang chờ.
85. `TutorPipelineDAO` gọi `createResponse()` trên `AnswerResponseDAO`.
86. `AnswerResponseDAO` gọi constructor `PageCitation()` của `PageCitation` với bản ghi dữ liệu để đóng gói đối tượng.
87. Lớp `PageCitation` thực hiện `PageCitation()` để khởi tạo thực thể.
88. `PageCitation` trả `citation: PageCitation` về `AnswerResponseDAO`, kết thúc lời gọi đang chờ.
89. `AnswerResponseDAO` gọi constructor `AnswerResponse()` của `AnswerResponse` với bản ghi dữ liệu để đóng gói đối tượng.
90. Lớp `AnswerResponse` thực hiện `AnswerResponse()` để khởi tạo thực thể.
91. `AnswerResponse` trả `response: AnswerResponse` về `AnswerResponseDAO`, kết thúc lời gọi đang chờ.
92. `AnswerResponseDAO` trả `response: AnswerResponse` về `TutorPipelineDAO`, kết thúc lời gọi đang chờ.
93. `TutorPipelineDAO` trả `response: AnswerResponse` về `AiGatewayDAO`, kết thúc lời gọi đang chờ.
94. `AiGatewayDAO` trả `response: AnswerResponse` về `TutorConversationDAO`, kết thúc lời gọi đang chờ.
95. `TutorConversationDAO` gọi `authorizeTutor()` trên `MaterialAccessDAO`.
96. `MaterialAccessDAO` trả `currentScope: PageScope or accessError` về `TutorConversationDAO`, kết thúc lời gọi đang chờ.
97. `TutorConversationDAO` trả `response: AnswerResponse or contractError` về `CourseMaterialTutorDAO`, kết thúc lời gọi đang chờ.
98. `CourseMaterialTutorDAO` trả `response: AnswerResponse or contractError` về `AiTutorView`, kết thúc lời gọi đang chờ.
99. `AiTutorView` hiển thị câu trả lời hoặc thông báo lỗi cho `Student`.

### 3.5.6. Thứ tự sinh Quiz AI

Hình 3.12 chỉ mô tả cách sinh Quiz: chọn tài liệu và ràng buộc, kiểm quyền, truy xuất bằng chứng, sinh câu hỏi, kiểm định, lưu bản nháp và hiển thị kết quả. Yêu cầu được xử lý đồng bộ; Java lưu bản nháp hợp lệ ở REVIEW_REQUIRED rồi trả HTTP 200.

![Sequence Quiz](../diagrams/chuong-3/sequence-12-quiz.png)

*Hình 3.12. Thứ tự sinh và hiển thị bản nháp Quiz AI.*

Python tìm bằng chứng trong phạm vi Java đã cấp, dùng model sinh câu hỏi MCQ_SINGLE và kiểm tra cấu trúc/citation. Java kiểm tra output lần nữa, lưu Quiz, nguồn, câu hỏi và nguồn câu hỏi. Nếu thiếu bằng chứng hoặc dữ liệu không hợp lệ, hệ thống trả lỗi và không lưu câu hỏi giả. Hình kết thúc khi hiển thị bản nháp cho người tạo.

#### Diễn giải trình tự Hình 3.12

Biểu đồ mô tả **54 bước** sinh và hiển thị Quiz nháp, gồm 51 thông điệp và 3 bước thực thi tại ModelProvider. Các hàm lưu nội bộ kết thúc sau khi nhận đối tượng Entity, không vẽ thêm bốn thông điệp trả về trùng lặp. Khi sinh nhiều câu hỏi hoặc dùng nhiều tài liệu, các bước xử lý tương ứng được lặp lại. Các nhánh lỗi là trường hợp thay thế cho luồng thành công.

1. Sinh viên hoặc giảng viên chọn tài liệu nguồn, nhập yêu cầu sinh câu hỏi và gửi biểu mẫu trên `QuizCreateView` thông qua `submit()`.

2. `QuizCreateView` gọi `QuizDAO.generate()` để gửi yêu cầu tạo bộ câu hỏi.

3. `QuizDAO` gọi `QuizLifecycleDAO.create()` để xử lý yêu cầu theo người dùng đang đăng nhập.

4. `QuizLifecycleDAO` gọi `QuizAccessDAO.authorizeGeneration()` để kiểm tra quyền sinh Quiz và phạm vi tài liệu được sử dụng.

5. `QuizAccessDAO` thực hiện hàm nội bộ `loadDocument()` để đọc thông tin tài liệu nguồn.

6. `QuizAccessDAO` gọi constructor `Document()` của lớp `Document` để đóng gói thông tin tài liệu.

7. Lớp `Document` thực hiện `Document()` để khởi tạo thực thể tài liệu.

8. Lớp `Document` trả đối tượng `document: Document` về `QuizAccessDAO`.

9. Hàm nội bộ `loadDocument()` nhận `document: Document` và kết thúc lượt đọc; lặp bước 5–9 cho từng tài liệu được chọn.

10. `QuizAccessDAO` trả `scope: AuthorizedScope` về `QuizLifecycleDAO` sau khi xác nhận quyền truy cập, trạng thái sẵn sàng và phiên bản tài liệu hợp lệ.

11. `QuizLifecycleDAO` gọi `AiGatewayDAO.generate()` với yêu cầu nội bộ chứa phạm vi tài liệu đã được cấp quyền và cấu hình sinh Quiz.

12. `AiGatewayDAO` gọi `QuizGeneratorDAO.generate()` để sinh bộ câu hỏi theo các ràng buộc đã chọn.

13. `QuizGeneratorDAO` gọi `DocumentIndexDAO.search()` để truy xuất bằng chứng trong phạm vi tài liệu được phép.

14. `DocumentIndexDAO` gọi `ModelProvider.embedding()` để yêu cầu tạo vector biểu diễn truy vấn.

15. `ModelProvider` thực hiện `embedding()` để tạo vector truy vấn.

16. `ModelProvider` trả `queryVector: QueryVector` về `DocumentIndexDAO`.

17. Sau khi kết hợp tìm kiếm từ khóa và vector để lấy các đoạn ứng viên, `DocumentIndexDAO` gọi `ModelProvider.rerank()` để xếp hạng lại bằng chứng.

18. `ModelProvider` thực hiện `rerank()` để đánh giá và sắp xếp các đoạn ứng viên theo mức độ liên quan.

19. `ModelProvider` trả `rankedEvidence: RankedEvidence` về `DocumentIndexDAO`.

20. `DocumentIndexDAO` tổng hợp bằng chứng theo trang và trả `evidence: EvidenceSet` về `QuizGeneratorDAO`.

21. Khi đủ bằng chứng, `QuizGeneratorDAO` gọi `ModelProvider.generateQuiz()` để yêu cầu sinh câu hỏi theo JSON Schema.

22. `ModelProvider` thực hiện `generateQuiz()` để sinh các câu hỏi `MCQ_SINGLE`, mỗi câu có bốn lựa chọn, một đáp án đúng và lời giải thích dựa trên bằng chứng.

23. `ModelProvider` trả dữ liệu sinh thô `generatedData: QuizDraftData` về `QuizGeneratorDAO`.

24. `QuizGeneratorDAO` gọi `QuizValidationDAO.validate()` để kiểm tra cấu trúc câu hỏi, đáp án và nguồn bằng chứng.

25. `QuizValidationDAO` trả `validation: ValidationResult` về `QuizGeneratorDAO`.

26. Khi dữ liệu hợp lệ, `QuizGeneratorDAO` gọi `QuizDraftDAO.createDraft()` để đóng gói bộ câu hỏi nháp.

27. `QuizDraftDAO` gọi constructor `QuizDraft()` của lớp `QuizDraft` để đóng gói dữ liệu bản nháp.

28. Lớp `QuizDraft` thực hiện `QuizDraft()` để khởi tạo đối tượng bản nháp.

29. Lớp `QuizDraft` trả đối tượng `draft: QuizDraft` về `QuizDraftDAO`.

30. `QuizDraftDAO` trả đối tượng `draft: QuizDraft` về `QuizGeneratorDAO`.

31. `QuizGeneratorDAO` trả `draft: QuizDraft` về `AiGatewayDAO`; nếu thiếu bằng chứng hoặc sinh dữ liệu không hợp lệ thì trả trạng thái hoặc lỗi tương ứng.

32. `AiGatewayDAO` trả `draft: QuizDraft` hoặc lỗi sinh nội dung về `QuizLifecycleDAO`.

33. `QuizLifecycleDAO` thực hiện `validateQuizOutput()` để kiểm tra lại quyền hiện tại, số câu, bốn lựa chọn, một đáp án đúng và nguồn của từng câu.

34. Hàm `validateQuizOutput()` hoàn tất với `void` khi dữ liệu hợp lệ; nếu kiểm tra không đạt thì trả lỗi và không tiếp tục lưu bản nháp.

35. `QuizLifecycleDAO` thực hiện hàm nội bộ `saveQuiz()` để lưu thông tin bộ câu hỏi ở trạng thái `REVIEW_REQUIRED`.

36. `QuizLifecycleDAO` gọi constructor `Quiz()` của lớp `Quiz` để đóng gói thông tin bộ câu hỏi cần lưu.

37. Lớp `Quiz` thực hiện `Quiz()` để khởi tạo thực thể.

38. Lớp `Quiz` trả đối tượng `quiz: Quiz` về `QuizLifecycleDAO`; hàm lưu bộ câu hỏi hoàn tất trong cùng luồng xử lý.

39. `QuizLifecycleDAO` thực hiện `saveSource()` để lưu thông tin tài liệu nguồn, phiên bản và phạm vi trang đã sử dụng.

40. `QuizLifecycleDAO` gọi constructor `QuizSource()` của lớp `QuizSource` để đóng gói nguồn của bộ câu hỏi.

41. Lớp `QuizSource` thực hiện `QuizSource()` để khởi tạo thực thể nguồn.

42. Lớp `QuizSource` trả đối tượng `source: QuizSource` về `QuizLifecycleDAO`; lặp bước 39–42 cho từng tài liệu nguồn.

43. `QuizLifecycleDAO` thực hiện `saveQuestion()` để lưu nội dung câu hỏi, các lựa chọn, đáp án đúng và lời giải thích.

44. `QuizLifecycleDAO` gọi constructor `QuizQuestion()` của lớp `QuizQuestion` để đóng gói câu hỏi cần lưu.

45. Lớp `QuizQuestion` thực hiện `QuizQuestion()` để khởi tạo thực thể câu hỏi.

46. Lớp `QuizQuestion` trả đối tượng `question: QuizQuestion` về `QuizLifecycleDAO`.

47. `QuizLifecycleDAO` thực hiện `saveQuestionSource()` để lưu mã tài liệu, số trang và đoạn trích làm nguồn cho câu hỏi.

48. `QuizLifecycleDAO` gọi constructor `QuizQuestionSource()` của lớp `QuizQuestionSource` để đóng gói thông tin nguồn của câu hỏi.

49. Lớp `QuizQuestionSource` thực hiện `QuizQuestionSource()` để khởi tạo thực thể nguồn câu hỏi.

50. Lớp `QuizQuestionSource` trả đối tượng `questionSource: QuizQuestionSource` về `QuizLifecycleDAO`; lặp bước 43–50 cho từng câu hỏi và các nguồn tương ứng.

51. Sau khi lưu thành công bộ câu hỏi và các nguồn, `QuizLifecycleDAO` trả `savedDraft: QuizDraft`, có mã Quiz và trạng thái `REVIEW_REQUIRED`, về `QuizDAO`.

52. `QuizDAO` trả phản hồi HTTP `200` chứa `savedDraft: QuizDraft` về `QuizCreateView`; nếu có lỗi thì trả lỗi theo contract.

53. `QuizCreateView` mở `QuizReviewView` thông qua `showQuestions()` để người tạo xem lại bộ câu hỏi.

54. `QuizReviewView` hiển thị bản nháp cho sinh viên hoặc giảng viên thông qua `displayDraft()`. Luồng kết thúc ở bước xem bản nháp, trước khi chấp nhận hoặc công bố Quiz.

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
