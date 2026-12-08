"""Chapter teaching summaries from the authorized Vật lí thí nghiệm 1 theory PDFs, with explicit units/conventions."""
from slide_model import Deck, Slide, slide as S, text as T, math as M, table as TB

DECKS: list[Deck]=[]

def add(number: int,title: str,lessons: list[Slide]) -> None:
    """Args: source chapter number/title and reviewed lessons. Output: None; appends a local PDF deck specification."""
    chapter=f'Chương {number}. {title}'
    cover=S(title,T('Cơ sở lý thuyết theo tài liệu môn học'),T('Đại lượng, đơn vị và điều kiện áp dụng công thức'),cover=True)
    for item in [cover,*lessons]:
        item.section=chapter;item.source=f'Nguồn: giáo trình Vật lí được cung cấp, Chương {number}'
    DECKS.append(Deck('Vật lí thí nghiệm 1',chapter,f'Slide {number:02} - {title}.pdf',[cover,*lessons]))

add(1,'Động lực học chất điểm',[
 S('Vị trí, vận tốc và gia tốc',T('Chọn hệ quy chiếu và mốc thời gian trước khi mô tả chuyển động. Vận tốc và gia tốc là các đại lượng vectơ.'),
   M('Đạo hàm theo thời gian',r'\mathbf v=\frac{d\mathbf r}{dt},\qquad\mathbf a=\frac{d\mathbf v}{dt}'),
   T('Đơn vị SI: vị trí m, vận tốc m/s, gia tốc m/s².')),
 S('Định luật II Newton',T('Trong hệ quy chiếu quán tính và với khối lượng không đổi, gia tốc cùng hướng với hợp lực tác dụng lên vật.'),
   M('Phương trình động lực học',r'\sum\mathbf F=m\mathbf a'),
   M('Ví dụ minh họa',r'm=2\ \mathrm{kg},\quad F=6\ \mathrm N\quad\Longrightarrow\quad a=3\ \mathrm{m/s^2}', 'Ví dụ lực tổng hợp nằm trên một phương và có độ lớn không đổi')),
 S('Chuyển động tròn',T('Gia tốc tiếp tuyến làm đổi độ lớn vận tốc. Gia tốc pháp tuyến làm đổi hướng vận tốc và hướng về tâm cong.'),
   M('Hai thành phần gia tốc',r'a_t=\frac{dv}{dt},\qquad a_n=\frac{v^2}{R}'),
   T('Chuyển động tròn đều có gia tốc tiếp tuyến bằng 0 nhưng gia tốc pháp tuyến vẫn khác 0.')),
])
add(2,'Hệ chất điểm và vật rắn',[
 S('Khối tâm và động lượng',T('Vị trí khối tâm là trung bình có trọng số theo khối lượng. Nội lực không làm thay đổi tổng động lượng của hệ cô lập.'),
   M('Khối tâm',r'\mathbf r_G=\frac{\sum_i m_i\mathbf r_i}{\sum_i m_i}'),
   M('Phương trình động lượng',r'\mathbf P=\sum_i m_i\mathbf v_i,\qquad\frac{d\mathbf P}{dt}=\sum\mathbf F_{\mathrm{ngoài}}')),
 S('Chuyển động quay quanh trục cố định',T('Mômen quán tính phụ thuộc khối lượng và phân bố khối lượng đối với trục quay. Mômen lực và gia tốc góc có dấu theo chiều dương đã chọn.'),
   M('Mômen quán tính và phương trình quay',r'I=\sum_i m_i r_i^2,\qquad\sum M=I\alpha'),
   M('Động năng quay',r'W_{\mathrm{đ,quay}}=\frac12I\omega^2')),
])
add(3,'Năng lượng',[
 S('Công và công suất',T('Công phụ thuộc thành phần lực theo hướng dịch chuyển. Công suất đặc trưng cho tốc độ thực hiện công.'),
   M('Công của lực',r'A=\int\mathbf F\cdot d\mathbf r'),
   M('Công suất tức thời',r'\mathcal P=\frac{dA}{dt}=\mathbf F\cdot\mathbf v')),
 S('Động năng và cơ năng',M('Định lý động năng',r'W_{\mathrm đ}=\frac12mv^2,\qquad\Delta W_{\mathrm đ}=A_{\mathrm{hợp\ lực}}'),
   M('Cơ năng',r'W=W_{\mathrm đ}+W_{\mathrm t}'),
   T('Khi chỉ có lực thế thực hiện công, cơ năng được bảo toàn. Có lực ma sát thì cần đưa công của lực này vào phương trình năng lượng.')),
])
add(4,'Trường hấp dẫn',[
 S('Lực hấp dẫn và cường độ trường',T('Định luật hấp dẫn dưới đây áp dụng trực tiếp cho hai chất điểm. Với vật có kích thước, cần xét phân bố khối lượng hoặc tính đối xứng.'),
   M('Độ lớn lực hút',r'F=G\frac{m_1m_2}{r^2}'),
   M('Trường của khối lượng điểm M',r'g=G\frac M{r^2}', 'Vectơ trường hướng về khối lượng gây trường')),
 S('Thế năng hấp dẫn',T('Chọn mốc thế năng ở vô cực khi viết công thức cho tương tác giữa các khối lượng điểm.'),
   M('Thế năng và thế hấp dẫn',r'W_{\mathrm t}=-\frac{GMm}{r},\qquad\varphi=-\frac{GM}{r}'),
   T('Gần mặt đất và trong khoảng độ cao nhỏ, độ biến thiên thế năng thường được xấp xỉ bằng mgΔh.')),
])
add(5,'Nguyên lý I nhiệt động học',[
 S('Trạng thái khí lý tưởng',T('Áp suất, thể tích, nhiệt độ và lượng khí liên hệ qua phương trình trạng thái. Nhiệt độ trong công thức phải dùng kelvin.'),
   M('Phương trình trạng thái',r'pV=nRT'),
   T('Đơn vị SI: p tính bằng Pa, V bằng m³, n bằng mol và T bằng K.')),
 S('Nguyên lý I và quy ước dấu',T('Trong slide này, Q dương khi hệ nhận nhiệt. A dương khi ngoại lực thực hiện công lên hệ.'),
   M('Biến thiên nội năng',r'\Delta U=Q+A'),
   M('Công khí thực hiện lên ngoài',r'A_{\mathrm{khí}}=\int_{V_1}^{V_2}p\,dV,\qquad A=-A_{\mathrm{khí}}', 'Công thức công dùng cho quá trình chuẩn tĩnh tương ứng')),
 S('Hai quá trình đặc biệt',TB([['Quá trình','Đại lượng giữ cố định','Hệ quả'],['Đẳng tích','Thể tích V','Công biến đổi thể tích bằng 0'],['Đẳng nhiệt khí lý tưởng','Nhiệt độ T','Nội năng không đổi']]),
   M('Ví dụ hệ nhận nhiệt và nhận công',r'Q=100\ \mathrm J,\quad A=40\ \mathrm J\quad\Longrightarrow\quad\Delta U=140\ \mathrm J')),
])
add(6,'Nguyên lý II nhiệt động học',[
 S('Hiệu suất động cơ nhiệt',T('Một chu trình động cơ nhận nhiệt từ nguồn nóng, sinh công ra ngoài và truyền phần nhiệt còn lại cho nguồn lạnh.'),
   M('Hiệu suất',r'\eta=\frac{A_{\mathrm{ra}}}{Q_{\mathrm{nóng}}}=1-\frac{Q_{\mathrm{lạnh}}}{Q_{\mathrm{nóng}}}', 'Hai nhiệt lượng trong tỷ số được lấy theo độ lớn')),
 S('Hiệu suất Carnot',T('Động cơ thuận nghịch Carnot có hiệu suất lớn nhất giữa hai nguồn nhiệt xác định.'),
   M('Giới hạn Carnot giữa hai nguồn nhiệt',r'\eta_C=1-\frac{T_{\mathrm{lạnh}}}{T_{\mathrm{nóng}}}', 'Nhiệt độ tuyệt đối tính bằng K; nguồn nóng có nhiệt độ cao hơn nguồn lạnh')),
 S('Entropy và chiều của quá trình',T('Tính biến thiên entropy qua một đường thuận nghịch nối cùng hai trạng thái.'),
   M('Biến thiên entropy',r'\Delta S=\int_{\mathrm{thuận\ nghịch}}\frac{\delta Q}{T}'),
   T('Đối với hệ cô lập, entropy không giảm. Kết luận này xác định chiều có thể xảy ra của quá trình.')),
])
add(7,'Trường tĩnh điện',[
 S('Lực Coulomb',T('Trong chân không, lực giữa hai điện tích điểm phụ thuộc tích điện tích và bình phương khoảng cách. Hướng lực phụ thuộc dấu của các điện tích.'),
   M('Độ lớn lực Coulomb',r'F=\frac1{4\pi\varepsilon_0}\frac{|q_1q_2|}{r^2}')),
 S('Điện trường',T('Điện trường mô tả tác dụng lực điện trên một đơn vị điện tích thử. Đơn vị SI là N/C hoặc V/m.'),
   M('Điện trường',r'\mathbf E=\frac{\mathbf F}{q_0}', 'Dùng điện tích thử dương trong định nghĩa hướng')),
 S('Điện thế và định lý Gauss',M('Điện thế của điện tích điểm trong chân không',r'V=\frac1{4\pi\varepsilon_0}\frac q r', 'Mốc điện thế đặt ở vô cực'),
   M('Thông lượng qua mặt kín',r'\oiint_S\mathbf E\cdot d\mathbf S=\frac{Q_{\mathrm{trong}}}{\varepsilon_0}'),
   T('Dùng tính đối xứng để chọn mặt Gauss có thể tính được tích phân.')),
])
add(8,'Vật dẫn và tụ điện',[
 S('Cân bằng tĩnh điện của vật dẫn',T('Trong phần vật dẫn ở cân bằng tĩnh điện, điện trường bằng 0. Toàn bộ vật dẫn là một vật đẳng thế.'),
   T('Điện tích dư nằm trên bề mặt vật dẫn. Điện trường ngay ngoài bề mặt có phương vuông góc với mặt dẫn trong trạng thái cân bằng.'),
   M('Trong vật dẫn',r'\mathbf E=0,\qquad V=\mathrm{hằng\ số}')),
 S('Điện dung và năng lượng tụ điện',M('Định nghĩa điện dung',r'C=\frac QU'),
   M('Năng lượng điện trường trong tụ',r'W=\frac12CU^2=\frac{Q^2}{2C}=\frac12QU'),
   T('Điện dung có đơn vị farad. U là hiệu điện thế giữa hai bản, Q là độ lớn điện tích trên một bản.')),
])
add(9,'Điện môi',[
 S('Phân cực điện môi',T('Điện môi bị phân cực trong điện trường ngoài. Các điện tích liên kết ảnh hưởng tới điện trường bên trong vật liệu.'),
   M('Môi trường tuyến tính, đẳng hướng',r'\mathbf D=\varepsilon_0\mathbf E+\mathbf P=\varepsilon_0\varepsilon_r\mathbf E'),
   T('Quan hệ tỷ lệ trên cần giả thiết vật liệu thích hợp và không áp dụng như một quy luật chung cho mọi môi trường.')),
 S('Tụ phẳng có điện môi',T('Với điện môi đồng nhất lấp đầy khoảng giữa hai bản, bỏ qua hiệu ứng mép khi dùng công thức tụ phẳng.'),
   M('Điện dung',r'C=\frac{\varepsilon_0\varepsilon_r S}{d}'),
   M('Mật độ năng lượng điện trường',r'w=\frac12\mathbf E\cdot\mathbf D=\frac12\varepsilon_0\varepsilon_r E^2')),
])
add(10,'Từ trường của dòng điện',[
 S('Lực từ',T('Lực từ lên điện tích chuyển động vuông góc với cả vận tốc và cảm ứng từ. Hạt đứng yên không chịu phần lực từ này.'),
   M('Lực Lorentz do từ trường',r'\mathbf F=q\,\mathbf v\times\mathbf B'),
   M('Lực lên phần tử dòng điện',r'd\mathbf F=I\,d\mathbf l\times\mathbf B')),
 S('Từ trường của dây dẫn thẳng dài',T('Với dây thẳng dài lý tưởng mang dòng điện không đổi trong chân không, đường sức là các đường tròn đồng tâm quanh dây.'),
   M('Độ lớn cảm ứng từ',r'B=\frac{\mu_0 I}{2\pi r}'),
   T('Xác định chiều theo quy tắc nắm tay phải. Khoảng cách r đo từ điểm xét tới trục dây.')),
])
add(11,'Cảm ứng điện từ',[
 S('Định luật Faraday và Lenz',T('Từ thông biến thiên qua mạch kín tạo suất điện động cảm ứng. Dấu trừ thể hiện chiều chống lại sự biến thiên từ thông gây ra nó.'),
   M('Suất điện động cảm ứng',r'\mathcal E=-\frac{d\Phi_B}{dt}'),
   M('Cuộn N vòng cùng từ thông mỗi vòng',r'\mathcal E=-N\frac{d\Phi_B}{dt}')),
 S('Tự cảm và năng lượng từ trường',M('Tự cảm với L không đổi',r'\mathcal E_L=-L\frac{dI}{dt}'),
   M('Năng lượng tích trong cuộn cảm',r'W=\frac12LI^2'),
   T('Đơn vị của hệ số tự cảm là henry. Công thức năng lượng này dùng cho cuộn cảm tuyến tính với hệ số L không đổi.')),
])
add(12,'Vật liệu từ',[
 S('Nghịch từ, thuận từ và sắt từ',TB([['Loại','Đặc điểm định tính'],['Nghịch từ','Từ hóa yếu, ngược trường ngoài'],['Thuận từ','Từ hóa yếu, cùng trường ngoài'],['Sắt từ','Từ hóa mạnh, có miền từ và hiện tượng trễ']]),
   T('Đặc trưng vật liệu phụ thuộc nhiệt độ, độ lớn trường và lịch sử từ hóa.')),
 S('Độ từ hóa và cường độ từ trường',M('Quan hệ tổng quát',r'\mathbf B=\mu_0(\mathbf H+\mathbf M)'),
   M('Môi trường tuyến tính, đẳng hướng',r'\mathbf M=\chi_m\mathbf H,\qquad\mathbf B=\mu_0\mu_r\mathbf H'),
   T('Với sắt từ có trễ, không mặc định độ từ thẩm là một hằng số trong mọi trạng thái.')),
])
add(13,'Trường điện từ',[
 S('Điện trường và từ trường biến thiên',T('Hai phương trình dưới đây viết cho dạng tích phân trong chân không, liên hệ trường biến thiên với hoàn lưu quanh đường kín.'),
   M('Faraday',r'\oint_C\mathbf E\cdot d\mathbf l=-\frac{d\Phi_B}{dt}'),
   M('Ampère–Maxwell',r'\oint_C\mathbf B\cdot d\mathbf l=\mu_0 I+\mu_0\varepsilon_0\frac{d\Phi_E}{dt}')),
 S('Sóng điện từ trong chân không',T('Sóng điện từ phẳng lan truyền trong chân không có điện trường, từ trường và hướng truyền vuông góc với nhau.'),
   M('Tốc độ truyền và bước sóng',r'c=\frac1{\sqrt{\mu_0\varepsilon_0}}\approx3\cdot10^8\ \mathrm{m/s},\qquad c=\lambda f'),
   M('Liên hệ biên độ của sóng phẳng',r'E_0=cB_0')),
])
