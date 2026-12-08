"""Teaching summaries of all 13 supplied political-economy chapters; no claim to update current laws or policy."""
from slide_model import Deck, Slide, slide as S, text as T, math as M, table as TB

DECKS: list[Deck]=[]

def add(number: int,title: str,lessons: list[Slide]) -> None:
    """Args: source chapter and summarized lessons. Output: None; appends a local deck with chapter provenance."""
    chapter=f'Chương {number}. {title}'
    cover=S(title,T('Nội dung lý luận theo giáo trình được cung cấp'),T('Khái niệm, quan hệ và câu hỏi thảo luận'),cover=True)
    for item in [cover,*lessons]:
        item.section=chapter;item.source=f'Nguồn: giáo trình Kinh tế chính trị Mác - Lênin được cung cấp, Chương {number}'
    DECKS.append(Deck('Kinh tế chính trị Mác-LêNin',chapter,f'Slide {number:02} - {title}.pdf',[cover,*lessons]))

add(1,'Đối tượng và phương pháp nghiên cứu',[
 S('Đối tượng của kinh tế chính trị',T('Kinh tế chính trị nghiên cứu các quan hệ sản xuất và trao đổi trong mối liên hệ với lực lượng sản xuất và kiến trúc thượng tầng tương ứng.'),
   T('Khi phân tích một hiện tượng, cần xác định các chủ thể, quan hệ lợi ích và điều kiện lịch sử cụ thể.'),
   T('Câu hỏi thảo luận: cùng một sự thay đổi công nghệ có thể tác động khác nhau tới những nhóm lao động nào?')),
 S('Phương pháp trừu tượng hóa khoa học',T('Từ hiện tượng phong phú, tạm gạt bỏ những yếu tố ngẫu nhiên để làm rõ quan hệ bản chất và quy luật vận động.'),
   T('Kết hợp phân tích với tổng hợp, logic với lịch sử. Trở lại thực tiễn để kiểm tra và giải thích kết luận.'),
   T('Không đồng nhất mọi hiện tượng bề ngoài với bản chất của quan hệ kinh tế.')),
 S('Các chức năng của môn học',TB([['Chức năng','Ý nghĩa'],['Nhận thức','Làm rõ các quan hệ và quy luật kinh tế'],['Thực tiễn','Cung cấp cơ sở lý luận cho hoạt động kinh tế'],['Phương pháp luận','Định hướng cách nghiên cứu các vấn đề kinh tế'],['Tư tưởng','Làm rõ quan điểm và lợi ích gắn với quan hệ kinh tế']]),
   T('Vận dụng lý luận cần gắn với bối cảnh cụ thể của vấn đề đang nghiên cứu.')),
])
add(2,'Tái sản xuất và tăng trưởng kinh tế',[
 S('Tái sản xuất xã hội',T('Sản xuất được lặp lại và tiếp tục đổi mới tạo thành tái sản xuất. Tái sản xuất giản đơn giữ quy mô cũ, còn tái sản xuất mở rộng tăng quy mô.'),
   T('Xem xét đồng thời sản phẩm vật chất, sức lao động và các quan hệ kinh tế trong quá trình tái sản xuất.')),
 S('Tăng trưởng và phát triển',T('Tăng trưởng phản ánh sự gia tăng quy mô sản lượng. Phát triển còn bao gồm thay đổi cơ cấu và cải thiện các điều kiện kinh tế, xã hội.'),
   M('Tốc độ tăng của một chỉ tiêu sản lượng',r'g=\frac{Y_t-Y_{t-1}}{Y_{t-1}}\cdot100\%', 'Cần cùng đơn vị đo và cùng cơ sở giá khi so sánh'),
   T('Không suy ra mức sống của mọi nhóm dân cư chỉ từ một tỷ lệ tăng trưởng chung.')),
 S('Các nhân tố và điều kiện phát triển',T('Nguồn lao động, vốn, khoa học công nghệ, tài nguyên và cách tổ chức sử dụng nguồn lực cùng ảnh hưởng tới kết quả sản xuất.'),
   T('Phát triển bền vững đặt quá trình kinh tế trong quan hệ với tiến bộ xã hội và bảo vệ môi trường.'),
   T('Thảo luận: vì sao tăng đầu vào chưa chắc làm năng suất tăng tương ứng?')),
])
add(3,'Hàng hóa và các quy luật kinh tế',[
 S('Hai thuộc tính của hàng hóa',TB([['Thuộc tính','Nội dung'],['Giá trị sử dụng','Công dụng đáp ứng nhu cầu'],['Giá trị','Lao động xã hội của người sản xuất kết tinh trong hàng hóa']]),
   T('Lao động cụ thể tạo ra giá trị sử dụng. Lao động trừu tượng hình thành giá trị của hàng hóa theo cách phân tích của giáo trình.')),
 S('Lượng giá trị hàng hóa',T('Lượng giá trị được xác định bằng thời gian lao động xã hội cần thiết, trong các điều kiện sản xuất và trình độ lao động phổ biến của xã hội.'),
   T('Năng suất tăng làm giảm thời gian lao động cần thiết cho một đơn vị sản phẩm khi các yếu tố khác không đổi.'),
   T('Cần phân biệt năng suất lao động với cường độ lao động.')),
 S('Quy luật giá trị và quan hệ cung cầu',T('Trao đổi hàng hóa dựa trên hao phí lao động xã hội cần thiết. Giá cả chịu ảnh hưởng của giá trị, cung cầu, cạnh tranh và các điều kiện thị trường.'),
   T('Tác động được giáo trình phân tích: điều tiết nguồn lực, kích thích cải tiến kỹ thuật và phân hóa người sản xuất.'),
   T('Thảo luận: vì sao giá một mặt hàng có thể biến động dù kỹ thuật sản xuất chưa thay đổi?')),
])
add(4,'Sản xuất giá trị thặng dư',[
 S('Công thức chung của tư bản',T('Giáo trình phân biệt lưu thông hàng hóa giản đơn với vận động của tiền nhằm thu về một lượng tiền lớn hơn.'),
   M('Hai công thức vận động',r'H-T-H,\qquad T-H-T^{\prime},\qquad T^{\prime}=T+\Delta T'),
   T('Sức lao động trở thành hàng hóa trong những điều kiện lịch sử, xã hội nhất định được phân tích ở chương này.')),
 S('Tư bản bất biến, khả biến và giá trị mới',M('Cấu thành giá trị sản phẩm',r'W=c+v+m'),
   T('c: giá trị tư liệu sản xuất chuyển vào sản phẩm. v: bộ phận tư bản dùng mua sức lao động. m: giá trị thặng dư.'),
   M('Tỷ suất giá trị thặng dư',r'm^{\prime}=\frac mv\cdot100\%', 'Chỉ tiêu phản ánh quan hệ giữa phần thặng dư và bộ phận tư bản khả biến')),
 S('Hai phương pháp sản xuất giá trị thặng dư',TB([['Phương pháp','Cách phân tích trong giáo trình'],['Tuyệt đối','Kéo dài thời gian lao động thặng dư khi thời gian tất yếu không đổi'],['Tương đối','Rút ngắn thời gian lao động tất yếu trong ngày lao động không đổi']]),
   T('Khi so sánh hai phương pháp, nêu rõ đại lượng được giữ cố định và điều kiện thay đổi năng suất.')),
])
add(5,'Vận động của tư bản và tái sản xuất',[
 S('Tuần hoàn của tư bản',T('Tư bản công nghiệp vận động qua mua, sản xuất và bán. Các giai đoạn gắn với các hình thái tiền tệ, sản xuất và hàng hóa.'),
   T('Sự liên tục của quá trình đòi hỏi những bộ phận tư bản ở các giai đoạn phối hợp với nhau.'),
   T('Khi một giai đoạn bị gián đoạn, khả năng thực hiện giá trị và tiếp tục sản xuất cũng bị ảnh hưởng.')),
 S('Chu chuyển tư bản',T('Chu chuyển xem xét sự vận động lặp lại của tư bản về mặt thời gian. Thời gian chu chuyển gồm thời gian sản xuất và lưu thông.'),
   M('Số vòng chu chuyển trong một năm',r'n=\frac Tt', 'T và t phải dùng cùng đơn vị, chẳng hạn đều tính bằng tháng'),
   T('Rút ngắn thời gian một vòng, trong các điều kiện khác không đổi, làm tăng số vòng chu chuyển.')),
 S('Hai khu vực của tái sản xuất xã hội',T('Khu vực I sản xuất tư liệu sản xuất. Khu vực II sản xuất tư liệu tiêu dùng. Cần sự trao đổi phù hợp giữa hai khu vực.'),
   M('Một điều kiện của tái sản xuất giản đơn',r'I(v+m)=IIc'),
   T('Công thức thuộc mô hình giản lược của giáo trình với các giả thiết đi kèm, không phải đồng nhất thức cho mọi nền kinh tế thực tế.')),
])
add(6,'Lợi nhuận và các hình thái thu nhập',[
 S('Chi phí sản xuất và lợi nhuận',M('Quan hệ các đại lượng',r'W=c+v+m,\qquad k=c+v,\qquad W=k+p'),
   T('Trong phân tích của giáo trình, lợi nhuận là hình thức biểu hiện của giá trị thặng dư. Cần phân biệt chi phí tư bản ứng trước với toàn bộ hao phí lao động xã hội.')),
 S('Tỷ suất lợi nhuận và giá cả sản xuất',M('Tỷ suất lợi nhuận',r'p^{\prime}=\frac p{c+v}\cdot100\%'),
   M('Giá cả sản xuất',r'G_{\mathrm{sản\ xuất}}=k+\overline p'),
   T('Lợi nhuận bình quân gắn với cạnh tranh và sự dịch chuyển tư bản giữa các ngành trong mô hình lý luận.')),
 S('Các hình thức phân chia giá trị thặng dư',TB([['Hình thức','Quan hệ được phân tích'],['Lợi nhuận thương nghiệp','Hoạt động của tư bản trong lưu thông'],['Lợi tức','Quan hệ giữa người cho vay và người sử dụng tư bản'],['Địa tô','Quan hệ kinh tế gắn với quyền sở hữu và sử dụng đất']]),
   T('Phân tích từng hình thức cần xác định nguồn gốc, chủ thể và điều kiện phân chia.')),
])
add(7,'Độc quyền và độc quyền nhà nước',[
 S('Tập trung sản xuất và độc quyền',T('Theo cách trình bày của giáo trình, cạnh tranh thúc đẩy tích tụ và tập trung, tạo điều kiện hình thành các tổ chức độc quyền.'),
   T('Sự xuất hiện độc quyền làm thay đổi hình thức cạnh tranh. Cạnh tranh vẫn tồn tại giữa các chủ thể và trong những phạm vi mới.')),
 S('Các đặc điểm kinh tế được giáo trình phân tích',T('Tập trung sản xuất và tổ chức độc quyền. Tư bản tài chính và đầu sỏ tài chính. Xuất khẩu tư bản.'),
   T('Sự phân chia thị trường và phạm vi ảnh hưởng kinh tế giữa các tổ chức, quốc gia trong bối cảnh lịch sử của lý luận.'),
   T('Cần đặt các đặc điểm trong điều kiện lịch sử cụ thể khi vận dụng phân tích.')),
 S('Quan hệ giữa độc quyền và nhà nước',T('Chương này xem xét sự kết hợp giữa sức mạnh của các tổ chức độc quyền và vai trò kinh tế của nhà nước.'),
   T('Các nội dung phân tích gồm sở hữu, điều tiết, chính sách kinh tế và quan hệ lợi ích giữa các nhóm chủ thể.'),
   T('Thảo luận: cùng một biện pháp điều tiết có thể tác động khác nhau tới doanh nghiệp lớn và doanh nghiệp nhỏ như thế nào?')),
])
add(8,'Thời kỳ quá độ và cơ cấu kinh tế',[
 S('Khái niệm thời kỳ quá độ',T('Giáo trình trình bày thời kỳ quá độ như một quá trình biến đổi các mặt kinh tế và xã hội, với sự cùng tồn tại của nhiều yếu tố và quan hệ.'),
   T('Khi nghiên cứu, cần phân biệt mục tiêu, điều kiện xuất phát và hình thức tổ chức cụ thể.')),
 S('Tính đa dạng của cơ cấu kinh tế',T('Nhiều hình thức sở hữu và tổ chức sản xuất cùng tồn tại trong quá trình phát triển. Các chủ thể vừa hợp tác vừa cạnh tranh.'),
   T('Cách phân loại các thành phần trong tài liệu phải được đọc trong bối cảnh và thời điểm biên soạn giáo trình.')),
 S('Phát triển lực lượng sản xuất',T('Phát triển cơ sở vật chất, trình độ công nghệ và năng lực người lao động là các nội dung có quan hệ với việc hoàn thiện quan hệ sản xuất.'),
   T('Thảo luận: vì sao cần xem xét đồng thời hiệu quả kinh tế và lợi ích xã hội khi lựa chọn một hình thức tổ chức sản xuất?')),
])
add(9,'Công nghiệp hóa và hiện đại hóa',[
 S('Nội dung của công nghiệp hóa',T('Chuyển đổi căn bản hoạt động sản xuất và quản lý từ dựa chủ yếu vào lao động thủ công sang sử dụng công nghệ, phương tiện và phương pháp tiên tiến.'),
   T('Quá trình này gắn với thay đổi cơ cấu kinh tế, nâng năng suất lao động và phát triển năng lực sản xuất.')),
 S('Khoa học công nghệ và nhân lực',T('Tiếp nhận công nghệ cần đi cùng khả năng vận hành, cải tiến và tổ chức sản xuất. Đào tạo nhân lực là điều kiện để công nghệ phát huy hiệu quả.'),
   T('Cần kết nối đầu tư thiết bị với kỹ năng lao động, nghiên cứu và quản lý chất lượng.')),
 S('Nguồn lực và lựa chọn phát triển',T('Giáo trình đặt các vấn đề về vốn, nguồn nhân lực, tài nguyên, khoa học công nghệ và quan hệ kinh tế đối ngoại.'),
   T('Thảo luận: một địa phương nên cân nhắc những điều kiện gì trước khi lựa chọn ngành công nghiệp ưu tiên?'),
   T('Phân tích lợi ích dài hạn cùng các tác động tới lao động và môi trường.')),
])
add(10,'Kinh tế nông thôn',[
 S('Vai trò của kinh tế nông thôn',T('Kinh tế nông thôn gắn với sản xuất nông nghiệp và nhiều hoạt động công nghiệp, dịch vụ. Sự phát triển ảnh hưởng tới việc làm và đời sống dân cư.'),
   T('Nông nghiệp có quan hệ với an ninh lương thực, nguồn nguyên liệu và thị trường cho các ngành khác.')),
 S('Chuyển dịch cơ cấu kinh tế nông thôn',T('Chuyển dịch cơ cấu không chỉ là thay đổi tỷ trọng các ngành. Còn cần cải thiện tổ chức sản xuất, hạ tầng, năng suất và liên kết thị trường.'),
   T('Khuyến khích các hình thức hợp tác cần gắn với lợi ích và điều kiện của người sản xuất.')),
 S('Liên kết sản xuất với thị trường',T('Sản xuất, chế biến, bảo quản và tiêu thụ cần phối hợp để giảm tổn thất và tăng giá trị sản phẩm.'),
   T('Thảo luận: vì sao mở rộng diện tích trồng trọt chưa đủ để bảo đảm thu nhập người sản xuất tăng bền vững?')),
])
add(11,'Kinh tế thị trường định hướng XHCN',[
 S('Cơ chế thị trường',T('Giá cả, cung cầu và cạnh tranh truyền thông tin và tác động tới quyết định sản xuất, trao đổi, phân bổ nguồn lực.'),
   T('Thị trường tạo động lực nhưng cũng có các giới hạn cần phân tích, như ngoại ứng, thông tin không đầy đủ và phân hóa lợi ích.')),
 S('Vai trò kinh tế của nhà nước',T('Trong khung lý luận của giáo trình, nhà nước xây dựng thể chế, bảo đảm các điều kiện phát triển và thực hiện điều tiết kinh tế, xã hội.'),
   T('Cần xem xét mối quan hệ giữa vai trò thị trường, hiệu lực quản lý và mục tiêu phát triển.')),
 S('Mục tiêu kinh tế và xã hội',T('Giáo trình gắn phát triển sản xuất với tiến bộ, công bằng xã hội và nâng cao đời sống nhân dân.'),
   T('Thảo luận: đánh giá một chính sách kinh tế nên sử dụng những chỉ tiêu nào ngoài mức tăng sản lượng?'),
   T('Đánh giá tác động cần xét đến các nhóm lợi ích, nguồn lực và mục tiêu xã hội cụ thể.')),
])
add(12,'Lợi ích kinh tế và phân phối',[
 S('Quan hệ lợi ích kinh tế',T('Lợi ích kinh tế gắn với điều kiện thực hiện nhu cầu của các chủ thể. Lợi ích cá nhân, tập thể và xã hội có quan hệ với nhau.'),
   T('Việc giải quyết quan hệ lợi ích ảnh hưởng tới động lực lao động, hợp tác và phát triển sản xuất.')),
 S('Các hình thức phân phối',T('Giáo trình phân tích phân phối theo lao động và các hình thức phân phối khác gắn với nguồn lực đóng góp, sở hữu và tổ chức hoạt động kinh tế.'),
   T('Phân phối còn thực hiện thông qua các cơ chế xã hội và phúc lợi nhằm đáp ứng những nhu cầu chung.')),
 S('Phân phối và động lực phát triển',T('Phân tích phân phối cần xem cả hiệu quả, động lực và công bằng, thay vì chỉ nhìn vào một mức thu nhập bình quân.'),
   T('Thảo luận: vì sao hai nhóm có cùng mức thu nhập hiện tại vẫn có thể khác nhau về cơ hội phát triển?')),
])
add(13,'Kinh tế đối ngoại',[
 S('Tính tất yếu của quan hệ kinh tế đối ngoại',T('Phân công lao động và sự phát triển của lực lượng sản xuất tạo ra nhu cầu trao đổi, hợp tác giữa các nền kinh tế.'),
   T('Mở rộng quan hệ đối ngoại cho phép khai thác nguồn lực, thị trường và kinh nghiệm từ bên ngoài.')),
 S('Những hình thức hợp tác được giáo trình đề cập',TB([['Hình thức','Nội dung khái quát'],['Ngoại thương','Trao đổi hàng hóa và dịch vụ'],['Đầu tư quốc tế','Dịch chuyển và sử dụng nguồn vốn'],['Hợp tác khoa học công nghệ','Trao đổi tri thức, kỹ thuật và công nghệ'],['Các dịch vụ đối ngoại','Hoạt động phục vụ giao lưu kinh tế quốc tế']]),
   T('Mỗi hình thức có điều kiện, lợi ích và rủi ro khác nhau.')),
 S('Kết hợp nội lực và nguồn lực bên ngoài',T('Năng lực trong nước ảnh hưởng tới khả năng tiếp nhận và sử dụng hiệu quả các nguồn lực bên ngoài.'),
   T('Thảo luận: làm thế nào để một quan hệ hợp tác tạo giá trị lâu dài cho cả năng lực sản xuất và người lao động trong nước?')),
])
