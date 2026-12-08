"""Reviewed overview lessons for the authorized Giải tích 2 and Xác suất thống kê textbooks.
Every chapter is represented. These are teaching summaries; original full textbooks are retained.
"""
from slide_model import Deck, Slide, slide as S, text as T, math as M, table as TB

DECKS: list[Deck] = []

def add(subject: str, number: int, title: str, lessons: list[Slide]) -> None:
    """Args: course, chapter and sourced lessons. Output: None; appends one locally authored chapter deck."""
    chapter=f'Chương {number}. {title}'
    cover=S(title,T('Kiến thức cốt lõi và công thức của chương'),T('Ví dụ minh họa và các điều kiện áp dụng'),cover=True)
    for item in [cover,*lessons]:
        item.section=chapter;item.source=f'Nguồn: giáo trình {subject} được cung cấp, Chương {number}'
    DECKS.append(Deck(subject,chapter,f'Slide {number:02} - {title}.pdf',[cover,*lessons]))

add('Giải tích 2',1,'Vi phân trong hình học',[
 S('Tiếp tuyến của đường cong phẳng',T('Với đường cong khả vi tham số hóa theo t, vectơ đạo hàm cho phương tiếp tuyến tại điểm đang xét. Cần kiểm tra vectơ này khác 0.'),
   M('Vectơ tiếp tuyến',r'\mathbf r(t)=(x(t),y(t)),\qquad\mathbf{r}^{\prime}(t)=(x^{\prime}(t),y^{\prime}(t))'),
   M('Phương trình tiếp tuyến tại t₀',r'(x,y)=\mathbf r(t_0)+\lambda\mathbf{r}^{\prime}(t_0)')),
 S('Độ cong của đường cong phẳng',T('Với đồ thị y = y(x) khả vi hai lần:'),
   M('Độ cong và bán kính cong',r'\kappa=\frac{|y^{\prime\prime}|}{(1+(y^{\prime})^2)^{3/2}},\qquad R=\frac1\kappa', 'Bán kính cong dùng tại điểm có độ cong khác 0'),
   M('Ví dụ y = x² tại x = 0',r'\kappa(0)=2,\qquad R(0)=\frac12')),
 S('Tiếp tuyến và độ cong trong không gian',T('Trong không gian, tính đạo hàm của vectơ vị trí trước khi lập tiếp tuyến. Tích có hướng của hai đạo hàm cho phép tính độ cong.'),
   M('Công thức độ cong',r'\kappa=\frac{\|\mathbf{r}^{\prime}\times\mathbf{r}^{\prime\prime}\|}{\|\mathbf{r}^{\prime}\|^3}', 'Giả thiết đường cong chính quy và đủ trơn')),
 S('Mặt phẳng tiếp xúc',T('Với mặt mức F(x, y, z) = 0, gradient khác 0 tại điểm xét là một vectơ pháp tuyến của mặt phẳng tiếp xúc.'),
   M('Mặt phẳng tại M₀',r'F_x(M_0)(x-x_0)+F_y(M_0)(y-y_0)+F_z(M_0)(z-z_0)=0'),
   T('Khi làm bài: kiểm tra điểm thuộc mặt, tính các đạo hàm riêng rồi thay tọa độ điểm vào các hệ số.')),
])
add('Giải tích 2',2,'Tích phân bội',[
 S('Tích phân kép trên miền phẳng',T('Miền đơn theo y: g₁(x) ≤ y ≤ g₂(x), với a ≤ x ≤ b.'),
   M('Miền a ≤ x ≤ b',r'\iint_D f(x,y)\,dx\,dy=\int_a^b\left[\int_{g_1(x)}^{g_2(x)}f(x,y)\,dy\right]dx'),
   M('Ví dụ trên hình vuông đơn vị',r'\int_0^1\int_0^1(x+y)\,dy\,dx=1')),
 S('Đổi biến và tọa độ cực',T('Đổi biến gồm cả biến đổi hàm, miền và phần tử diện tích. Hệ số Jacobian phải lấy giá trị tuyệt đối.'),
   M('Quy tắc đổi biến',r'dx\,dy=\left|\frac{\partial(x,y)}{\partial(u,v)}\right|du\,dv'),
   M('Tọa độ cực',r'x=r\cos\theta,\quad y=r\sin\theta,\quad dx\,dy=r\,dr\,d\theta', 'Dùng r ≥ 0 và chọn khoảng góc phủ đúng miền')),
 S('Tích phân bội ba',T('Chọn hệ tọa độ theo hình dạng miền không gian. Tọa độ trụ phù hợp với đối xứng quanh một trục.'),
   M('Thể tích và khối lượng',r'V=\iiint_\Omega1\,dV,\qquad m=\iiint_\Omega\rho(x,y,z)\,dV'),
   M('Phần tử thể tích trong tọa độ trụ',r'dV=r\,dr\,d\theta\,dz')),
 S('Ứng dụng: diện tích và thể tích',T('Diện tích là tích phân của 1 trên miền phẳng. Thể tích dưới mặt z = f(x, y) dùng tích phân kép khi f không âm.'),
   M('Hai công thức cơ bản',r'S=\iint_D1\,dx\,dy,\qquad V=\iint_D f(x,y)\,dx\,dy'),
   M('Diện tích hình tròn bán kính R',r'S=\int_0^{2\pi}\int_0^R r\,dr\,d\theta=\pi R^2')),
])
add('Giải tích 2',3,'Tích phân phụ thuộc tham số',[
 S('Tham số trong tích phân',T('Trong tích phân theo x, tham số t được giữ cố định. Muốn đổi thứ tự giới hạn, đạo hàm và tích phân cần kiểm tra các điều kiện của định lý.'),
   M('Hàm được xác định bởi tích phân',r'I(t)=\int_a^b f(x,t)\,dx'),
   T('Với miền tích phân hữu hạn cố định, các giả thiết liên tục của f và đạo hàm riêng theo t là một bộ điều kiện thường dùng.')),
 S('Đạo hàm dưới dấu tích phân',M('Cận cố định',r'I^{\prime}(t)=\int_a^b\frac{\partial f}{\partial t}(x,t)\,dx', 'Giả sử f và đạo hàm riêng theo t liên tục trên miền xét'),
   M('Cận phụ thuộc tham số',r'\begin{aligned}I^{\prime}(t)={}&f(b(t),t)b^{\prime}(t)-f(a(t),t)a^{\prime}(t)\\&+\int_{a(t)}^{b(t)}\frac{\partial f}{\partial t}(x,t)\,dx\end{aligned}', 'Hai hàm cận khả vi; f và đạo hàm theo t thỏa giả thiết liên tục')),
 S('Tích phân suy rộng có tham số',T('Khi cận là vô hạn hoặc hàm có điểm kỳ dị, cần xét hội tụ trước. Việc mỗi tích phân hội tụ riêng lẻ chưa đủ để tự động đổi đạo hàm với tích phân.'),
   M('Dạng cận vô hạn',r'I(t)=\int_a^{\infty}f(x,t)\,dx'),
   T('Đối chiếu điều kiện hội tụ đều trong giáo trình. Nêu rõ khoảng tham số mà kết luận còn đúng.')),
 S('Hàm Gamma và Beta',M('Hàm Gamma',r'\Gamma(p)=\int_0^{\infty}x^{p-1}e^{-x}\,dx,\qquad p>0'),
   M('Hàm Beta',r'B(p,q)=\int_0^1x^{p-1}(1-x)^{q-1}\,dx=\frac{\Gamma(p)\Gamma(q)}{\Gamma(p+q)}', 'Điều kiện p > 0 và q > 0'),
   T('Đặc biệt, Gamma(n + 1) = n! với n là số nguyên không âm.')),
])
add('Giải tích 2',4,'Tích phân đường',[
 S('Tích phân đường loại I',T('Loại I lấy tích phân theo độ dài cung và không đổi khi đảo hướng đi. Tham số hóa đường cong trước khi thay vào công thức.'),
   M('Công thức tham số',r'\int_C f\,ds=\int_a^b f(\mathbf r(t))\|\mathbf{r}^{\prime}(t)\|\,dt')),
 S('Tích phân đường loại II',T('Loại II dùng thành phần của vectơ dịch chuyển và đổi dấu khi đảo hướng đường cong. Công của lực là một ứng dụng điển hình.'),
   M('Công thức tham số trong mặt phẳng',r'\int_C P\,dx+Q\,dy=\int_a^b\left[P(x,y)x^{\prime}(t)+Q(x,y)y^{\prime}(t)\right]dt'),
   T('Trong vế phải, x và y đều được thay bằng x(t), y(t).')),
 S('Công thức Green',T('Cho đường kín đơn hướng dương bao miền D. Nếu P, Q có đạo hàm riêng liên tục trên miền thích hợp, có thể đổi tích phân đường thành tích phân kép.'),
   M('Liên hệ đường và miền',r'\oint_{\partial D}P\,dx+Q\,dy=\iint_D\left(\frac{\partial Q}{\partial x}-\frac{\partial P}{\partial y}\right)dx\,dy'),
   T('Hướng dương nghĩa là đi dọc biên sao cho miền D nằm bên trái.')),
 S('Tích phân không phụ thuộc đường đi',T('Nếu tồn tại hàm thế U sao cho vi phân toàn phần dU = P dx + Q dy, tích phân chỉ phụ thuộc hai điểm đầu và cuối.'),
   M('Công thức qua hàm thế',r'\int_A^B P\,dx+Q\,dy=U(B)-U(A)'),
   T('Trên miền đơn liên và với P, Q đủ trơn, điều kiện Qx = Py bảo đảm tính chất này.')),
])
add('Giải tích 2',5,'Tích phân mặt',[
 S('Tích phân mặt loại I',T('Với mặt z = z(x, y) đủ trơn, chuyển phần tử diện tích mặt về miền chiếu D trên mặt phẳng tọa độ.'),
   M('Phần tử diện tích',r'dS=\sqrt{1+z_x^2+z_y^2}\,dx\,dy'),
   M('Tích phân loại I',r'\iint_S f\,dS=\iint_D f(x,y,z(x,y))\sqrt{1+z_x^2+z_y^2}\,dx\,dy')),
 S('Thông lượng qua mặt định hướng',T('Chọn hướng pháp tuyến trước khi tính thông lượng. Đảo hướng mặt sẽ đổi dấu kết quả.'),
   M('Thông lượng trường vectơ',r'\Phi=\iint_S\mathbf F\cdot\mathbf n\,dS'),
   M('Mặt z = z(x, y), hướng lên',r'\mathbf n\,dS=(-z_x,-z_y,1)\,dx\,dy')),
 S('Công thức Ostrogradsky',T('Với mặt kín S là biên của khối Ω và pháp tuyến hướng ra ngoài, thông lượng bằng tích phân của divergence trên thể tích.'),
   M('Định lý phân kỳ',r'\oiint_{\partial\Omega}\mathbf F\cdot\mathbf n\,dS=\iiint_\Omega\operatorname{div}\mathbf F\,dV'),
   T('Cần kiểm tra độ trơn của trường và điều kiện của miền trước khi áp dụng.')),
 S('Công thức Stokes',T('Chiều đi trên đường biên phải tương thích với hướng pháp tuyến theo quy tắc bàn tay phải.'),
   M('Liên hệ hoàn lưu và vectơ xoáy',r'\oint_{\partial S}\mathbf F\cdot d\mathbf r=\iint_S(\operatorname{rot}\mathbf F)\cdot\mathbf n\,dS'),
   T('Có thể chọn một mặt thuận tiện khác có cùng đường biên nếu vẫn thỏa các giả thiết.')),
])
add('Giải tích 2',6,'Lý thuyết trường',[
 S('Gradient và đạo hàm theo hướng',T('Gradient chỉ hướng tăng nhanh nhất của trường vô hướng. Vectơ chỉ hướng phải được chuẩn hóa về độ dài 1.'),
   M('Gradient',r'\nabla u=(u_x,u_y,u_z)'),M('Đạo hàm theo hướng đơn vị e',r'D_{\mathbf e}u=\nabla u\cdot\mathbf e,\qquad\|\mathbf e\|=1')),
 S('Divergence của trường vectơ',T('Divergence là một trường vô hướng. Nó liên hệ mật độ nguồn với thông lượng qua biên của một thể tích nhỏ.'),
   M('Với F = (P, Q, R)',r'\operatorname{div}\mathbf F=P_x+Q_y+R_z'),
   M('Ví dụ F = (x, y, z)',r'\operatorname{div}\mathbf F=1+1+1=3')),
 S('Vectơ xoáy',T('Rot hay curl của trường vectơ là một trường vectơ. Thứ tự các đạo hàm và dấu trừ cần được giữ đúng.'),
   M('Công thức thành phần',r'\operatorname{rot}\mathbf F=(R_y-Q_z,\ P_z-R_x,\ Q_x-P_y)')),
 S('Trường thế',T('Trường thế có thể viết thành gradient của một hàm vô hướng. Tích phân đường khi đó phụ thuộc giá trị hàm thế tại hai đầu.'),
   M('Trường và hàm thế',r'\mathbf F=\nabla U,\qquad\int_A^B\mathbf F\cdot d\mathbf r=U(B)-U(A)'),
   T('Điều kiện rot F = 0 cần đi cùng giả thiết phù hợp về miền, chẳng hạn miền đơn liên, để suy ra trường thế.')),
])

add('Xác suất thống kê',1,'Các khái niệm xác suất',[
 S('Phép thử và biến cố',T('Không gian mẫu Ω chứa các kết quả có thể của phép thử. Biến cố là một tập con của Ω. Biến cố đối gồm các kết quả không thuộc biến cố đang xét.'),
   M('Tính chất cơ bản',r'0\leq P(A)\leq1,\qquad P(\Omega)=1,\qquad P(\overline A)=1-P(A)')),
 S('Cộng xác suất và xác suất có điều kiện',M('Công thức cộng',r'P(A\cup B)=P(A)+P(B)-P(A\cap B)'),
   M('Xác suất có điều kiện',r'P(A\mid B)=\frac{P(A\cap B)}{P(B)},\qquad P(B)>0'),
   T('Hai biến cố độc lập thỏa P(A ∩ B) = P(A)P(B). Độc lập và xung khắc là hai khái niệm khác nhau.')),
 S('Xác suất toàn phần và Bayes',T('Giả sử các biến cố A1 đến An tạo thành một hệ đầy đủ. Khi quan sát B, Bayes cập nhật xác suất của từng nguyên nhân Ai.'),
   M('Xác suất toàn phần',r'P(B)=\sum_{i=1}^nP(A_i)P(B\mid A_i)'),
   M('Công thức Bayes',r'P(A_k\mid B)=\frac{P(A_k)P(B\mid A_k)}{\sum_{i=1}^nP(A_i)P(B\mid A_i)}', 'Mẫu số là P(B) và phải khác 0')),
 S('Dãy phép thử Bernoulli',T('Các phép thử độc lập, mỗi phép thử có xác suất thành công p không đổi. Đếm số thành công k trong n phép thử.'),
   M('Xác suất có đúng k thành công',r'P(X=k)=\binom nkp^k(1-p)^{n-k},\qquad k=0,1,\ldots,n'),
   M('Ví dụ minh họa',r'n=3,\ p=\tfrac12\quad\Longrightarrow\quad P(X=2)=\frac38')),
])
add('Xác suất thống kê',2,'Biến ngẫu nhiên',[
 S('Hàm phân phối tích lũy',T('Hàm phân phối cho xác suất biến ngẫu nhiên nhận giá trị không lớn hơn x. Hàm không giảm và liên tục bên phải.'),
   M('Định nghĩa',r'F_X(x)=P(X\leq x)'),
   M('Xác suất trên một khoảng',r'P(a<X\leq b)=F_X(b)-F_X(a)')),
 S('Phân bố rời rạc và liên tục',M('Rời rạc',r'p_k=P(X=x_k),\quad p_k\geq0,\quad\sum_kp_k=1'),
   M('Liên tục có mật độ f',r'P(a<X<b)=\int_a^b f(x)\,dx,\qquad\int_{-\infty}^{\infty}f(x)\,dx=1'),
   T('Với biến có mật độ liên tục, xác suất tại riêng một điểm bằng 0.')),
 S('Kỳ vọng và phương sai',M('Kỳ vọng',r'E[X]=\sum_kx_kp_k\quad\text{hoặc}\quad E[X]=\int_{-\infty}^{\infty}x f(x)\,dx'),
   M('Phương sai',r'\operatorname{Var}(X)=E[(X-E[X])^2]=E[X^2]-(E[X])^2'),
   T('Kỳ vọng và phương sai chỉ dùng khi các tổng hoặc tích phân tương ứng tồn tại.')),
 S('Một số phân bố thường gặp',TB([['Phân bố','Tham số','Kỳ vọng','Phương sai'],['Nhị thức','n, p','np','np(1 − p)'],['Poisson','λ > 0','λ','λ'],['Chuẩn','μ, σ²','μ','σ²']]),
   M('Chuẩn hóa biến chuẩn',r'X\sim N(\mu,\sigma^2)\quad\Longrightarrow\quad Z=\frac{X-\mu}{\sigma}\sim N(0,1)')),
])
add('Xác suất thống kê',3,'Vectơ ngẫu nhiên',[
 S('Phân bố đồng thời và phân bố biên',T('Phân bố đồng thời mô tả hai biến cùng lúc. Từ phân bố đồng thời, lấy tổng hoặc tích phân theo biến còn lại để được phân bố biên.'),
   M('Trường hợp rời rạc',r'p_{ij}=P(X=x_i,Y=y_j),\qquad p_X(x_i)=\sum_jp_{ij}'),
   M('Trường hợp có mật độ',r'f_X(x)=\int_{-\infty}^{\infty}f_{X,Y}(x,y)\,dy')),
 S('Độc lập và phân bố có điều kiện',M('Điều kiện độc lập với mật độ',r'f_{X,Y}(x,y)=f_X(x)f_Y(y)'),
   M('Mật độ có điều kiện',r'f_{X\mid Y}(x\mid y)=\frac{f_{X,Y}(x,y)}{f_Y(y)},\qquad f_Y(y)>0'),
   T('Khi độc lập, thông tin về Y không làm thay đổi phân bố của X.')),
 S('Hiệp phương sai và tương quan',M('Hiệp phương sai',r'\operatorname{Cov}(X,Y)=E[XY]-E[X]E[Y]'),
   M('Hệ số tương quan',r'\rho_{XY}=\frac{\operatorname{Cov}(X,Y)}{\sigma_X\sigma_Y},\qquad -1\leq\rho_{XY}\leq1', 'Giả sử hai phương sai hữu hạn và khác 0'),
   T('Độc lập kéo theo hiệp phương sai bằng 0 khi các đại lượng tồn tại. Chiều ngược lại nhìn chung không đúng.')),
 S('Phương sai của tổng',M('Công thức tổng quát',r'\operatorname{Var}(X+Y)=\operatorname{Var}(X)+\operatorname{Var}(Y)+2\operatorname{Cov}(X,Y)'),
   M('Khi độc lập',r'\operatorname{Var}(X+Y)=\operatorname{Var}(X)+\operatorname{Var}(Y)'),
   T('Luôn kiểm tra giả thiết độc lập trước khi bỏ số hạng hiệp phương sai.')),
])
add('Xác suất thống kê',4,'Luật số lớn và giới hạn',[
 S('Bất đẳng thức Chebyshev',T('Bất đẳng thức cho một cận trên của xác suất sai lệch quanh kỳ vọng. Cần phương sai hữu hạn.'),
   M('Cận xác suất',r'P(|X-\mu|\geq\varepsilon)\leq\frac{\sigma^2}{\varepsilon^2},\qquad\varepsilon>0')),
 S('Luật số lớn',T('Với các biến độc lập cùng phân bố và có kỳ vọng hữu hạn, trung bình mẫu hội tụ về kỳ vọng theo các điều kiện của luật số lớn.'),
   M('Trung bình mẫu',r'\overline X_n=\frac1n\sum_{i=1}^nX_i,\qquad\overline X_n\xrightarrow{P}\mu'),
   T('Kết luận nói về hành vi khi cỡ mẫu tăng, không bảo đảm mọi mẫu hữu hạn đều trùng với kỳ vọng.')),
 S('Định lý giới hạn trung tâm',T('Với các biến độc lập cùng phân bố có kỳ vọng μ và phương sai hữu hạn, dương σ², tổng chuẩn hóa tiến gần phân bố chuẩn.'),
   M('Dạng chuẩn hóa',r'\frac{\sqrt n(\overline X_n-\mu)}{\sigma}\xrightarrow{d}N(0,1)'),
   T('Độ chính xác ở cỡ mẫu hữu hạn còn phụ thuộc hình dạng phân bố gốc.')),
 S('Xấp xỉ nhị thức bằng phân bố chuẩn',T('Khi np và n(1 − p) đủ lớn, có thể xấp xỉ biến nhị thức bằng biến chuẩn với cùng kỳ vọng và phương sai.'),
   M('Xấp xỉ và hiệu chỉnh liên tục',r'X\sim\operatorname{Bin}(n,p),\qquad P(X\leq k)\approx\Phi\!\left(\frac{k+0.5-np}{\sqrt{np(1-p)}}\right)'),
   T('Nêu điều kiện áp dụng và dùng hiệu chỉnh 0,5 khi chuyển từ rời rạc sang liên tục.')),
])
add('Xác suất thống kê',5,'Thống kê toán học',[
 S('Trung bình và phương sai mẫu',T('Từ mẫu quan sát, tính các thống kê để mô tả và ước lượng tham số của tổng thể.'),
   M('Các thống kê cơ bản',r'\overline X=\frac1n\sum_{i=1}^nX_i,\qquad S^2=\frac1{n-1}\sum_{i=1}^n(X_i-\overline X)^2'),
   T('Mẫu số n − 1 cho ước lượng phương sai không chệch dưới giả thiết lấy mẫu độc lập cùng phân bố.')),
 S('Khoảng tin cậy khi biết phương sai',T('Với mẫu từ phân bố chuẩn và độ lệch chuẩn tổng thể σ đã biết, dùng mốc của chuẩn tắc để ước lượng trung bình.'),
   M('Mức tin cậy 1 − α',r'\overline X\pm z_{1-\alpha/2}\frac{\sigma}{\sqrt n}'),
   T('Khoảng tin cậy phản ánh cơ chế lặp lấy mẫu. Sau khi quan sát, khoảng thu được có hai đầu xác định.')),
 S('Khoảng tin cậy khi chưa biết phương sai',T('Nếu tổng thể chuẩn và σ chưa biết, thay bằng độ lệch chuẩn mẫu và dùng phân bố Student với n − 1 bậc tự do.'),
   M('Khoảng cho trung bình',r'\overline X\pm t_{1-\alpha/2,n-1}\frac S{\sqrt n}')),
 S('Kiểm định giả thuyết',T('Phát biểu H0 và H1, chọn mức ý nghĩa α, tính thống kê kiểm định rồi đối chiếu vùng bác bỏ hoặc p-value.'),
   M('Kiểm định trung bình, σ đã biết',r'Z=\frac{\overline X-\mu_0}{\sigma/\sqrt n}'),
   T('Bác bỏ H0 khi p-value ≤ α theo quy tắc đã chọn. Không bác bỏ H0 không đồng nghĩa với chứng minh H0 đúng.')),
])
add('Xác suất thống kê',6,'Chuỗi Markov',[
 S('Trạng thái và ma trận chuyển',T('Tính Markov: khi đã biết trạng thái hiện tại, phân bố của bước kế tiếp không cần thêm lịch sử trước đó.'),
   M('Xác suất chuyển một bước',r'p_{ij}=P(X_{n+1}=j\mid X_n=i),\qquad\sum_jp_{ij}=1'),
   T('Trong mô hình thuần nhất theo thời gian, ma trận chuyển không thay đổi theo chỉ số n.')),
 S('Phân bố sau nhiều bước',M('Ma trận chuyển n bước',r'P^{(n)}=P^n'),
   M('Vectơ phân bố hàng',r'\boldsymbol\pi^{(n)}=\boldsymbol\pi^{(0)}P^n'),
   T('Kiểm tra hướng hàng/cột trong quy ước dùng ma trận để tránh nhân sai thứ tự.')),
 S('Phân bố dừng',T('Phân bố dừng không đổi sau một bước chuyển. Sự tồn tại và duy nhất cần kiểm tra theo cấu trúc chuỗi.'),
   M('Hệ phương trình',r'\boldsymbol\pi P=\boldsymbol\pi,\qquad\sum_i\pi_i=1,\qquad\pi_i\geq0'),
   M('Ví dụ minh họa',r'P=\begin{pmatrix}0.8&0.2\\0.3&0.7\end{pmatrix},\qquad\boldsymbol\pi=(0.6,0.4)')),
 S('Trạng thái hấp thụ và giới hạn',T('Trạng thái i hấp thụ khi pii = 1. Một khi vào trạng thái đó, chuỗi không rời đi ở bước kế tiếp.'),
   T('Đối với chuỗi hữu hạn bất khả quy và không có chu kỳ, phân bố n bước hội tụ về phân bố dừng duy nhất.'),
   T('Khi giải bài, phân loại trạng thái trước khi suy luận phân bố dài hạn.')),
])
