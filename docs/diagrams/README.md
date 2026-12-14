# Sơ đồ báo cáo StudyFlow

Mở [inventory UML](uml-inventory.md) để xem danh sách và vị trí chèn hình. Bộ này là thiết kế, không phải ảnh chứng minh hệ thống đã chạy.

## Nguồn và cách dùng

- `.puml`: nguồn UML chính để chỉnh sửa; `.png`: ảnh độ phân giải cao dùng trong báo cáo; `.xmi`: bản trao đổi của bảy sơ đồ được chọn để nhập vào Visual Paradigm. Không duy trì SVG, Mermaid, PDF hoặc gallery ảnh riêng.
- ERD vật lý dùng nguồn `chuong-3/erd-physical-03-studyflow-overview.puml` và ảnh cùng tên. Đây là thiết kế mục tiêu 27 bảng `app` + 4 bảng `ai`, chưa phải bằng chứng migration đã chạy.
- Word: dùng PNG cùng tên với nguồn PUML. Đường nối dùng đoạn thẳng/vuông góc và hạn chế giao cắt. Chỉ hình có nhiều bước/cột mới dùng bố cục và trang ngang; hình ngắn dùng dọc. Sequence vẫn tiến triển thời gian từ trên xuống, Activity chia swimlane; ERD tổng quan dùng trang phù hợp hoặc phụ lục khổ lớn, không xoay chữ hay thu nhỏ tới mức không đọc được.
- Trước mỗi ảnh có câu dẫn; dưới ảnh có số hình/tên; sau ảnh có đoạn giải thích. Không lấy số hình của bản PDF cũ làm số hình hiện hành.
- Màu sắc theo mẫu tham khảo của từng loại biểu đồ Visual Paradigm; không bắt buộc màu xám hay một palette duy nhất cho mọi hình. Phân biệt trạng thái/nhánh bằng ký hiệu và nhãn, không chỉ bằng màu.
- Hai biểu đồ kiến trúc/phạm vi, Use Case tổng quát, ba Sequence và ba Class chức năng dùng nền trắng, khối trắng, chữ/viền/mũi tên màu đen theo ảnh mẫu báo cáo. Class Diagram đặt toàn bộ lớp trên một canvas, không chia bằng package hoặc khung khu vực: `view` ở trên, `DAO` ở giữa và `entity` ở dưới. Dependency dùng nét đứt có mũi tên mở; association dùng nét liền; aggregation/composition dùng hình thoi rỗng/đặc theo ký pháp Visual Paradigm.
- Ảnh có nền trắng được nhúng trực tiếp vào file. Theo yêu cầu mới, ba Sequence được đo sát nội dung, chỉ chừa mép 4 px mỗi phía ở hệ tọa độ render (8 px trong PNG 2x) để tránh cắt nét. Các loại biểu đồ khác giữ lề trái 100 px, phải 150 px, trên/dưới 80 px. Đường nối dùng đoạn thẳng hoặc vuông góc, không dùng đường cong.
- Activity Diagram có khung ngoài khép kín bốn cạnh, hàng tiêu đề riêng và các đường phân chia swimlane nối đúng từ cạnh trên tới cạnh dưới của khung; khung này được nhúng trong PNG, không phải viền của trình xem.

### Bảng màu đang sử dụng

| Loại hình | Mẫu tham khảo và cách áp dụng |
|---|---|
| Use Case | Elip/actor xanh nhạt `#7ACFF5`, viền và association tối; boundary nền trắng để dễ đọc. [Mẫu Use Case](https://cdn-images.visual-paradigm.com/guide/uml/what-is-use-case-diagram/02-use-case-diagram-annotated.png) |
| Activity | Action/decision xanh nhạt, nút đầu/cuối và control flow đen. [Mẫu Activity](https://cdn-images.visual-paradigm.com/guide/uml/what-is-activity-diagram/02-basic-activity-diagram.png) |
| Class / Entity | Nền và khung lớp màu trắng, chữ/viền/connector màu đen; View nằm trên, DAO ở giữa, Entity ở dưới. Stereotype, thuộc tính, phương thức, bội số và loại quan hệ được ghi bằng ký pháp UML. [Mẫu Class](https://cdn-images.visual-paradigm.com/guide/uml/what-is-class-diagram/02-simple-class.png) |
| Sequence | Header participant/activation xanh nhạt, lifeline và thông điệp tối, khung alt/loop nền trắng. [Mẫu Sequence](https://cdn-images.visual-paradigm.com/guide/uml/what-is-sequence-diagram/01-sequence-diagram-example.png) |
| State | State xanh nhạt; initial/final đen, transition có nhãn điều kiện. [Mẫu State](https://cdn-images.visual-paradigm.com/guide/uml/what-is-state-machine-diagram/05-simple-state-machine-diagram.png) |
| ERD | Bảng cam nhạt `#F5B879`, nhãn PK/FK rõ ràng và đường chân quạ tối. [Mẫu Physical ERD](https://cdn-images.visual-paradigm.com/guide/data-modeling/what-is-erd/12-physical-data-model-example.png) |
| Kiến trúc / phạm vi | Nền trắng, khung/khối/chữ/mũi tên màu đen; các khung lồng thể hiện Platform → Frontend/Backend/AI → Data/Storage. Luồng sử dụng chính đi từ trên xuống dưới, còn kho dữ liệu và Model Provider là các nhánh phụ hoặc dịch vụ bên ngoài |

Các mẫu UML trên cùng dùng xanh nhạt; tham khảo theo từng loại không có nghĩa mỗi loại bắt buộc phải khác màu. Màu đỏ chỉ dẫn trong ảnh mẫu là chú giải giảng dạy, không được sao chép thành màu trạng thái nghiệp vụ. Ghi chú StudyFlow dùng nền vàng nhạt dễ đọc. Đây là lựa chọn trình bày dựa trên các mẫu đã dẫn, không phải quy định màu duy nhất của Visual Paradigm.

## Ký pháp tham khảo Visual Paradigm

Use Case dùng actor ngoài system boundary, mục tiêu người dùng trong elip và association đường liền. `include` biểu diễn hành vi bắt buộc được dùng lại; `extend` là hành vi tùy chọn và hướng về Use Case gốc. Không dùng chúng thay cho quan hệ trước/sau. [Hướng dẫn Use Case](https://www.visual-paradigm.com/guide/uml-unified-modeling-language/what-is-use-case-diagram/).

Activity dùng nút bắt đầu/kết thúc, action, decision, nhãn điều kiện và swimlane để phân trách nhiệm Student/Frontend/Java/Python/Teacher khi có nhiều bên tham gia. [Hướng dẫn Activity](https://www.visual-paradigm.com/guide/uml-unified-modeling-language/what-is-activity-diagram/).

Sequence dùng lifeline, lời gọi/phản hồi và các khung `alt`, `opt`, `loop`; thứ tự dọc là thời gian, không xoay toàn bộ biểu đồ để ép ngang. [Hướng dẫn Sequence](https://www.visual-paradigm.com/guide/uml-unified-modeling-language/what-is-sequence-diagram/).

Ba Sequence AI dùng `->` cho lời gọi đồng bộ, `-->` cho kết quả trả về đúng bên gọi và `->>` cho sự kiện giao diện/công việc bất đồng bộ. Khi A gọi B, B có thể gọi C; C phải trả về B trước khi B tiếp tục rồi trả về A. Không nối máy móc mọi bước từ đối tượng nhận của bước ngay trước. Mỗi đầu mũi tên gọi và trả về phải chạm một activation. Activation kéo dài từ lúc nhận lời gọi đến lúc trả kết quả, kể cả khi đang chờ lời gọi con. Tác nhân và giao diện có activation cho lượt tương tác; lời gọi vào chính đối tượng dùng activation lồng. PNG và XMI cùng giữ thời điểm bắt đầu/kết thúc. Sequence Quiz dùng luồng đồng bộ hiện hành: chờ AI sinh xong, Java kiểm tra/lưu `REVIEW_REQUIRED`, trả HTTP `200`, mở bản nháp và hiển thị cho người dùng trước khi chấp nhận/công bố/từ chối; không có worker hoặc polling trong luồng này. Các số bước trong Chương 3 khớp các thông điệp và bước thực thi ModelProvider có đánh số trên hình; các nhánh `alt` là thay thế nhau. Chú thích triển khai dài được giữ dưới dạng comment PUML và trong diễn giải báo cáo để ảnh tập trung vào lời gọi, tham số và phản hồi.

Class dùng tên lớp, thuộc tính/phương thức có kiểu, bội số và dependency; lớp miền không đồng nhất với bảng vật lý. Ba biểu đồ lớp chức năng Chương 3 dùng form View–DAO–Entity: View thể hiện giao diện, DAO thể hiện điểm truy cập hoặc trao đổi dữ liệu và Entity thể hiện dữ liệu miền. Biểu đồ lớp thực thể tổng quan ở Hình 3.2 chỉ mô tả miền dữ liệu nên không lặp lại View và DAO. [Hướng dẫn Class](https://www.visual-paradigm.com/guide/uml-unified-modeling-language/what-is-class-diagram/).

Theo nhận xét của giảng viên, ba cặp Class–Sequence AI dùng quy ước **DAO thực hiện hàm, Entity chỉ đóng gói đối tượng**. Các hàm đọc, tìm kiếm, kiểm tra, lưu hoặc đổi trạng thái thuộc DAO. Theo mẫu được cung cấp, DAO gọi `ClassName(data)` với bản ghi `ClassNameData` có kiểu sang cột Entity; constructor này tự gọi `ClassName()` trên activation lồng, sau đó đóng gói các thuộc tính và trả đối tượng về DAO. Class khai báo cả hai constructor quá tải để khớp tham số của Sequence. Lời tự gọi trên Entity chỉ mô tả khởi tạo. Activation lồng kết thúc trước khi Entity trả kết quả về DAO; phản hồi cục bộ không được đánh số thành thông điệp riêng. `AssistantResponseDAO`, `AnswerResponseDAO`, `QuizDraftDAO` và `QuizSummaryDAO` là các bộ đóng gói đối tượng của thiết kế báo cáo, không phải bảng mới và không khẳng định runtime có lớp cùng tên. Việc nhiều phương thức cùng trả `AssistantResponse` chỉ thể hiện chuyển tiếp kết quả đã đóng gói. Java vẫn sở hữu schema `app`, còn Python sở hữu chỉ mục, chunk và metadata `AgentRun` ở schema `ai`.

**Class là chuẩn tên lớp, phương thức và số tham số.** Sequence giữ đủ View, DAO và Entity tham gia luồng. Mỗi Entity có cột riêng; DAO gọi sang Entity, Entity có self-call khởi tạo rồi trả đối tượng về DAO; không lược Entity để giảm số bước. Các thao tác đọc/lưu giữ mức chi tiết như hình tham chiếu; không gộp hoặc tách thêm bước nghiệp vụ. Riêng các lượt gọi OpenRouter được vẽ tường minh tới cột **ModelProvider**, kèm phản hồi và activation. Lớp `ModelProvider <<external>>` trong mỗi class diagram khai báo `createEmbedding(body)` và `createChatCompletion(body)`; đây là giao tiếp ngoài, không phải Entity hay DAO nội bộ.

Ba profile bám hình tham chiếu là `personal-reference` (13 DAO/14 hàm và 13 Entity tham gia), `tutor-reference` (10 DAO/13 hàm và 14 Entity tham gia), `quiz-reference` (8 DAO/14 hàm và 6 Entity tham gia). Các Entity khác vẫn nằm trong Class nhưng không được tự ý thêm bước vào Sequence. Tổng số thông điệp sau khi thêm tự gọi constructor: Personal RAG 102, Slide Tutor 95, Quiz 51.

Các bước nghiệp vụ và thứ tự trao đổi được giữ theo bản tham chiếu; chỉ bổ sung `call`, `return` kèm dữ liệu và lời tự gọi khởi tạo Entity. Không thêm luồng tạo hội thoại hoặc tải lại Quiz nháp. Các hàm lưu Quiz, nguồn, câu hỏi và nguồn từng câu trong hình được giữ riêng. Fixture dưới `tests/fixtures/*-reference.json` khóa thứ tự và endpoint của các thông điệp gốc. `labelCorrections` ghi riêng các sửa đổi tên biến đầu vào/đầu ra; không thêm bước nghiệp vụ.

Toàn bộ nhãn hiển thị trên Class–Sequence dùng tiếng Anh. Lời gọi giữa hai đối tượng ghi `call method(args)` trên mũi tên liền; lời trả về ghi `return value` trên mũi tên nét đứt; Entity tự gọi `Entity()` trên activation lồng trước khi trả đối tượng về DAO. Giá trị trả về được giữ trong comment `ReturnData`, ownedComment XMI và diễn giải báo cáo. Tên phương thức và số tham số phải khớp Class.

Cột `ModelProvider` giữ vai trò dịch vụ mô hình trong hình tham chiếu. Personal RAG và Tutor giữ các lời gọi embedding/chat completion. Quiz giữ các thao tác logic embedding, rerank và sinh MCQ_SINGLE; nhãn mô tả sinh Quiz được chuẩn hóa thành `generateQuiz(evidence, schema)`. Đây là giao tiếp thiết kế được triển khai qua OpenRouter, không thêm endpoint HTTP hoặc thay contract ứng dụng. Chỉ Python gọi provider; lỗi provider không được biến thành NO_EVIDENCE hoặc nội dung giả.

State Diagram dùng initial/final pseudo-state, state bo góc, transition có sự kiện/điều kiện; composite state chỉ dùng khi cần gom một giai đoạn có trạng thái con. [Hướng dẫn State Machine](https://www.visual-paradigm.com/guide/uml-unified-modeling-language/what-is-state-machine-diagram/).

ERD dùng entity dạng bảng, cột có kiểu, ký hiệu PK/FK/nullable và quan hệ chân quạ. Đây là ERD vật lý đề xuất nên không thay thế bằng Class Diagram. [Hướng dẫn ERD](https://www.visual-paradigm.com/guide/data-modeling/what-is-entity-relationship-diagram/).

Tất cả hình hiện hành được dựng bằng PlantUML theo ký pháp UML tham khảo Visual Paradigm. PUML không phải file dự án Visual Paradigm `.vpp`; nếu cần chỉnh sửa, sửa nguồn PUML rồi render lại PNG và tạo lại XMI liên quan.

## XMI dùng với Visual Paradigm

Thư mục `visual-paradigm/` chứa bảy file XMI cho Use Case tổng quát, ba biểu đồ lớp AI và ba biểu đồ tuần tự AI. XMI giữ các phần tử và quan hệ UML để nhập vào Visual Paradigm; vị trí hiển thị có thể cần căn lại sau khi import. PUML vẫn là nguồn chuẩn của nội dung.

## Vị trí chèn trong báo cáo hiện hành

| Chương / phần | Hình | Nội dung |
|---|---|---|
| Chương 1, mục 1.2 | 1.1 | Phạm vi và hai nguồn học liệu |
| Chương 2, mục 2.4.1–2.4.4 | 2.1–2.4 | Use Case tổng quát và ba vai trò |
| Chương 3, mục 3.1–3.3 | 3.1–3.3 | Kiến trúc, biểu đồ lớp thực thể, ERD vật lý |
| Chương 3, mục 3.4.1–3.4.3 | 3.4–3.6 | Lớp xử lý ba chức năng AI |
| Chương 3, mục 3.5.1–3.5.3 | 3.7–3.9 | Activity RAG, Tutor, Quiz |
| Chương 3, mục 3.5.4–3.5.6 | 3.10–3.12 | Sequence RAG, Tutor, Quiz |
| Chương 3, mục 3.5.7–3.5.8 | 3.13–3.14 | Lập chỉ mục tài liệu và vòng đời Quiz |

## Đối chiếu bản `bao_cao_chuong_1_2_3.pdf` cũ

Số trang dưới đây tính từ trang đầu file PDF, không phải số in ở chân trang. Bản PDF gốc được giữ nguyên; ảnh thay thế đã chèn vào Markdown theo cấu trúc mới Chương 2 phân tích / Chương 3 thiết kế.

| Trang PDF cũ | Nhận xét / sửa cần thiết | Hình hiện hành thay thế |
|---|---|---|
| 19–20 | Chuẩn hóa actor/elip/boundary; bỏ quan hệ thao tác trước/sau trong Use Case | 2.1–2.4 |
| 24 | Giữ luồng Teacher duyệt; làm rõ PENDING chưa có quyền học | 3.13 |
| 25–26 | Personal Assistant chọn tool hỏi/tóm tắt/tạo Quiz; không cần hỏi trước khi tạo Quiz; nguồn câu sai là trang Personal PDF; Student tự lập lịch | 3.7, 3.9, 3.15, 3.16 |
| 27 | Giữ ba event tính Streak; không yêu cầu Daily Goal 100% | 3.17 |
| 28 | Sửa endpoint Tutor thành `/student/materials/{documentId}/pages/{pageNumber}/tutor` | 3.11 |
| 29 | Dùng luồng sinh Quiz đồng bộ HTTP 200 hiện hành, kiểm tra/lưu bản nháp rồi hiển thị trước thao tác duyệt | 3.12 |
| 30 | Evidence gate trước model sinh đáp án; rewrite giới hạn cùng snapshot | 3.10 |
| 31–32 | Index trả 202/jobId, Java poll; không vẽ callback hay chờ đồng bộ đến READY | 3.1, 3.14 |
| 33 | Bổ sung grounding/no-evidence, đúng scope, đúng bốn phương án | 3.7–3.9 |
| 57–66 | Thay hình cũ theo mẫu từng loại của Visual Paradigm; caption ngoài hình; citation theo documentId và vị trí nguồn | 3.7–3.15 |
| 67–69 | Sửa ranh giới service, quyền tải tệp và quyền Admin; không dùng “HttpOnly Signed Query Token” | 3.1 và mục 3.6 |

Không giữ các số Recall/Factual Correctness/latency như kết quả thực nghiệm nếu chưa có dữ liệu đo. Không mặc định speaker notes là nguồn được phép; phải đi qua scope/policy. Định lượng chất lượng AI thực hiện theo kế hoạch AI hiện hành.

## Render và kiểm tra

Tooling chỉ phục vụ tài liệu, không thêm dependency production. Cần Node, Chrome và một thư mục dependency **bên ngoài repository** chứa `@plantuml/core@1.2026.8` và `puppeteer-core@24.16.0`.

```powershell
node docs/diagrams/render-plantuml.mjs "<dependency-prefix>"
node docs/diagrams/render-plantuml.mjs "<dependency-prefix>" chuong-3/sequence-10-personal-rag
node docs/diagrams/generate-xmi.mjs
$env:STUDYFLOW_DIAGRAM_TOOLS = "<dependency-prefix>"
node --test docs/diagrams/tests/sequence-contract.test.mjs docs/diagrams/tests/svg-png.test.mjs
node docs/diagrams/validate-diagrams.mjs
```

Renderer đọc nguồn PlantUML local và chỉ ghi PNG cùng tên, không gửi tài liệu tới máy chủ PlantUML. Công cụ XMI đọc đúng bảy nguồn PUML được cho phép và ghi bản trao đổi vào `visual-paradigm/`. Công cụ kiểm tra yêu cầu mỗi PNG có đúng một nguồn PUML cùng tên, đủ bảy file XMI và không cho phép SVG/MMD/PDF xuất hiện trong thư mục sơ đồ.

PNG được raster trực tiếp từ SVG trong bộ nhớ bằng canvas CPU, giữ tỷ lệ 2x và font/bố cục nguồn. Cách này tránh lỗi screenshot SVG dài bị trắng hoặc lặp phần đầu ở phía dưới. Test ảnh cao 22.000 px kiểm tra màu đánh dấu khác nhau ở đầu, giữa và cuối; test browser chỉ chạy khi đã đặt `STUDYFLOW_DIAGRAM_TOOLS` tới thư mục dependency bên ngoài repository. Không ghi SVG trung gian vào bộ sơ đồ.

Khi chỉ sửa Sequence, dùng `node docs/diagrams/generate-xmi.mjs --sequence-only` rồi render riêng ba nguồn `sequence-10-personal-rag`, `sequence-11-slide-tutor`, `sequence-12-quiz`. Nếu thay phương thức/constructor, phải tạo lại cả Class XMI và PNG bằng lệnh đầy đủ. Kiểm tra phát hiện lời gọi thiếu return, trả nhầm bên, bên gọi tiếp tục khi bên nhận chưa trả, nhánh chưa kết thúc và activation lệch. Đồng thời chặn nghiệp vụ đặt trong Entity, kiểm tra constructor/DAO đóng gói đúng lớp, dependency, số bước báo cáo và loại thông điệp trong XMI. Các file XMI mẫu sếp tự export được giữ nguyên, không tính vào bảy bản xuất chuẩn. Việc kiểm tra cấu trúc XMI không thay thế nghiệm thu trực tiếp bằng phiên bản Visual Paradigm đang dùng.

Chỉ duy trì ảnh PNG toàn bộ cho mỗi sequence; các ảnh nửa đã được bỏ theo yêu cầu. Render không dùng `--split` để không tạo lại ảnh nửa. Nguồn PUML và PNG toàn bộ giữ chữ **26**, biểu tượng đầu cột **1,8 lần**, mũi tên đậm và lề sát nội dung.

Các lời gọi truyền biến đối tượng (`request`, `requestBody`, `internalRequest`, `questionBody`, `pageQuestion.question`, `askArgs`...), không truyền tên kiểu như `QuizRequest` hoặc `PageQuestion`. Phản hồi ghi biến và kiểu (`response: AnswerResponse`, `draft: QuizDraft`, `evidence: EvidenceSet`) hoặc `void`. Khi chuyển tiếp cùng một đối tượng qua các DAO, tên kết quả có thể giữ nguyên; không đặt một tên hàm mới cho mũi tên trả về. Validator chặn đối số là tên lớp và phản hồi chỉ ghi tên kiểu.

Ba sequence dùng `ExecutionPolicy: provider-only`: mỗi lời gọi đến ModelProvider có nhãn `methodName(args)` cạnh activation, nằm sau lúc nhận lời gọi và trước phản hồi. Đây là chú thích thực thi cùng phương thức đã khai báo trong Class, được tính thành bước riêng sau lời gọi và trước phản hồi; không tạo phương thức mới hoặc lời gọi đệ quy. Các lời gọi View/DAO và tự gọi constructor Entity giữ nguyên. Nhãn được xuất thành ghi chú hiển thị trong PNG và XMI; validator yêu cầu đủ 8/4/3 nhãn tương ứng Personal RAG/Tutor/Quiz.

Theo cách đếm bước hiện tại, mỗi lần ModelProvider thực thi hàm có số riêng trên nhãn activation: Personal RAG **110 bước** (102 thông điệp + 8 bước thực thi), Slide Tutor **99 bước** (95 + 4), Quiz **54 bước** (51 + 3). Số trên mũi tên, nhãn thực thi, XMI và báo cáo được đồng bộ; các thông điệp nghiệp vụ gốc không bị thêm hoặc đổi thứ tự.

Bản Quiz theo hình tham chiếu cập nhật có 54 bước. Bốn hàm nội bộ saveQuiz/saveSource/saveQuestion/saveQuestionSource dùng trả về ngầm khi activation lồng kết thúc, nên không lặp thêm một thông điệp tự trả về sau phản hồi Entity. Chỉ bốn hàm này của QuizLifecycleDAO được áp dụng InternalReturnPolicy implicit-storage; các lời gọi còn lại vẫn phải trả đúng bên gọi. Diễn giải báo cáo dùng câu văn tự nhiên, không chèn comment kỹ thuật vào từng bước. Phần diễn giải các bước Sequence trong báo cáo chỉ ghi tên hàm với dấu ngoặc rỗng, chẳng hạn `generate()`, để ngắn gọn; tham số đầy đủ vẫn giữ trong biểu đồ. Kiểm tra tự động đối chiếu số bước, tên hàm và kiểu kết quả trực tiếp trong câu văn, bỏ qua danh sách tham số của nhãn biểu đồ khi so với báo cáo.
