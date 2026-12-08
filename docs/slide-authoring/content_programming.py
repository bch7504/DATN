"""Tin học cơ sở 2 summaries based on the six supplied C-language chapters; samples are inert teaching text."""
from slide_model import Deck, Slide, slide as S, text as T, math as M, table as TB, code as C

DECKS: list[Deck]=[]

def add(number: int,title: str,lessons: list[Slide]) -> None:
    """Args: source chapter and reviewed lessons. Output: None; appends a chapter deck with explicit provenance."""
    chapter=f'Chương {number}. {title}'
    cover=S(title,T('Ngôn ngữ C theo tài liệu Tin học cơ sở 2'),T('Khái niệm, mẫu lệnh và bài tập ngắn'),cover=True)
    for item in [cover,*lessons]:
        item.section=chapter;item.source=f'Nguồn: bài giảng Tin học cơ sở 2 được cung cấp, Chương {number}'
    DECKS.append(Deck('Tin học cơ sở 2',chapter,f'Slide {number:02} - {title}.pdf',[cover,*lessons]))

add(1,'Ngôn ngữ lập trình và thuật toán',[
 S('Từ bài toán tới chương trình',T('Xác định dữ liệu vào, kết quả ra và cách xử lý trước khi viết mã. Thuật toán mô tả các bước giải, còn chương trình thể hiện thuật toán bằng một ngôn ngữ lập trình.'),
   TB([['Giai đoạn','Câu hỏi cần trả lời'],['Phân tích','Dữ liệu nào đã biết, cần tìm kết quả nào?'],['Thuật toán','Các bước có rõ ràng và kết thúc không?'],['Lập trình','Cần kiểu dữ liệu và cấu trúc lệnh nào?'],['Kiểm tra','Kết quả có đúng với các ca thử đã chọn?']]),),
 S('Ví dụ thuật toán tính tổng',T('Dữ liệu vào là số nguyên n không âm. Kết quả ra là tổng các số từ 1 tới n. Khởi tạo tổng bằng 0 và cộng lần lượt từng số.'),
   M('Kết quả toán học để đối chiếu',r'S=1+2+\cdots+n=\frac{n(n+1)}2'),
   T('Với n = 0, tổng bằng 0. Với n = 5, tổng bằng 15. Khi lập trình số nguyên cần xét giới hạn của kiểu dữ liệu.')),
 S('Khung chương trình C',C(r'''#include <stdio.h>

int main(void) {
    printf("Hello, PTIT!\n");
    return 0;
}'''),T('Thư viện khai báo hàm vào ra. Hàm main là điểm bắt đầu của chương trình trong môi trường thực thi có hệ điều hành.')),
])
add(2,'Kiến thức cơ sở của C',[
 S('Biến và kiểu dữ liệu',TB([['Kiểu','Mục đích thường dùng'],['char','Ký tự hoặc số nguyên nhỏ'],['int','Số nguyên'],['float','Số thực độ chính xác đơn'],['double','Số thực độ chính xác cao hơn float']]),
   T('Kích thước và miền giá trị cụ thể phụ thuộc cách cài đặt. Dùng sizeof và các giới hạn của hệ thống khi cần xác định.')),
 S('Phép toán và phép gán',C(r'''int a = 7, b = 2;
int q = a / b;       /* q = 3 */
int r = a % b;       /* r = 1 */
double x = (double)a / b; /* x = 3.5 */'''),
   T('Phân biệt phép gán = với phép so sánh ==. Việc chuyển kiểu trước phép chia giúp giữ phần thập phân.')),
 S('Nhập và xuất dữ liệu',C(r'''int n;
if (scanf("%d", &n) == 1) {
    printf("n = %d\n", n);
} else {
    fprintf(stderr, "Du lieu khong hop le\n");
}'''),T('Kiểm tra số giá trị scanf đọc thành công. Toán tử & lấy địa chỉ biến để hàm ghi kết quả.')),
 S('Bài tập: nhiệt độ trung bình',T('Nhập hai nhiệt độ thực, tính trung bình và in kết quả với hai chữ số sau dấu phẩy.'),
   C(r'''double a, b;
if (scanf("%lf%lf", &a, &b) == 2) {
    printf("%.2f\n", (a + b) / 2.0);
}'''),T('Trong scanf, %lf đọc một double. Trong printf, %f in giá trị double.')),
])
add(3,'Cấu trúc lệnh điều khiển',[
 S('Rẽ nhánh với if và else',T('Chương trình chọn nhánh thực hiện dựa trên giá trị điều kiện. Biểu thức bằng 0 được xem là sai, khác 0 được xem là đúng.'),
   C(r'''if (score >= 5.0) {
    printf("Dat\n");
} else {
    printf("Chua dat\n");
}''')),
 S('Lựa chọn nhiều nhánh với switch',C(r'''switch (choice) {
    case 1: printf("Them\n"); break;
    case 2: printf("Xoa\n"); break;
    default: printf("Khong hop le\n");
}'''),T('Nếu không có break, luồng có thể đi tiếp vào các nhánh sau. Dùng default để xử lý những giá trị chưa được liệt kê.')),
 S('Vòng lặp for, while và do while',TB([['Cấu trúc','Thời điểm kiểm tra'],['for','Kiểm tra trước thân lặp, có phần khởi tạo và cập nhật'],['while','Kiểm tra trước mỗi lần thực hiện thân'],['do while','Kiểm tra sau thân, nên thực hiện ít nhất một lần']]),
   C(r'''int sum = 0;
for (int i = 1; i <= 5; ++i) {
    sum += i;
}''')),
 S('Kết thúc và bỏ qua một lượt lặp',T('break kết thúc vòng lặp gần nhất. continue bỏ phần còn lại của lượt hiện tại và chuyển tới bước điều khiển tiếp theo.'),
   T('Với while, cần bảo đảm biến điều khiển vẫn được cập nhật khi dùng continue. Nếu không, vòng lặp có thể không kết thúc.'),
   T('Bài tập: tính tổng các số chẵn từ 1 tới n và kiểm tra với n = 0, 1, 6.')),
])
add(4,'Hàm và phạm vi của biến',[
 S('Khai báo và định nghĩa hàm',C(r'''int max_int(int a, int b);

int max_int(int a, int b) {
    return a > b ? a : b;
}'''),T('Khai báo cho biết kiểu trả về và các tham số. Định nghĩa cung cấp thân xử lý. Lời gọi phải phù hợp với kiểu tham số.')),
 S('Truyền giá trị và dùng con trỏ',T('C truyền đối số theo giá trị. Muốn hàm thay đổi một biến của nơi gọi, có thể truyền giá trị địa chỉ và truy cập qua con trỏ.'),
   C(r'''void swap(int *a, int *b) {
    int tmp = *a;
    *a = *b;
    *b = tmp;
}
/* Goi: swap(&x, &y); */''')),
 S('Phạm vi và thời gian tồn tại',TB([['Loại biến','Điểm cần nhớ'],['Địa phương','Chỉ dùng trong khối khai báo và các khối con phù hợp'],['Toàn cục','Có phạm vi ở mức tệp theo quy tắc khai báo'],['Địa phương static','Giữ giá trị giữa những lần gọi hàm']]),
   T('Phạm vi truy cập và thời gian tồn tại là hai thuộc tính khác nhau của một đối tượng trong chương trình.')),
 S('Hàm đệ quy',T('Một lời gọi đệ quy phải tiến dần tới trường hợp dừng. Kiểm tra giới hạn của kiểu số và số mức gọi.'),
   C(r'''unsigned long long fact(unsigned n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);
}'''),T('Mẫu này minh họa giai thừa với n nhỏ. Khi dùng thực tế, cần giới hạn n để tránh tràn số.')),
])
add(5,'Mảng, xâu và con trỏ',[
 S('Mảng một chiều',T('Các phần tử cùng kiểu nằm liên tiếp trong bộ nhớ. Mảng n phần tử có chỉ số hợp lệ từ 0 tới n − 1.'),
   C(r'''int a[5] = {3, 1, 4, 1, 5};
int sum = 0;
for (int i = 0; i < 5; ++i) {
    sum += a[i];
}'''),T('Khi truyền mảng vào hàm, thường truyền thêm số phần tử cần xử lý.')),
 S('Con trỏ và địa chỉ',C(r'''int value = 10;
int *p = &value;
*p = 20;
/* value bay gio bang 20 */'''),T('Con trỏ lưu một giá trị địa chỉ. Chỉ giải tham chiếu khi địa chỉ trỏ tới một đối tượng hợp lệ còn tồn tại.')),
 S('Xâu ký tự trong C',T('Xâu theo quy ước của thư viện C kết thúc bằng ký tự null. Bộ đệm cần đủ chỗ cho các ký tự và dấu kết thúc.'),
   C(r'''char name[32];
if (fgets(name, sizeof name, stdin) != NULL) {
    printf("%s", name);
}'''),T('fgets giới hạn số ký tự đọc và có thể giữ lại dấu xuống dòng trong bộ đệm.')),
 S('Cấp phát và thu hồi bộ nhớ',C(r'''int *a = malloc(n * sizeof *a);
if (a == NULL) {
    /* Xu ly cap phat that bai */
} else {
    /* Su dung cac phan tu a[0] den a[n-1] */
    free(a);
    a = NULL;
}'''),T('Cần khai báo stdlib.h. Trước phép nhân kích thước, kiểm tra n hợp lệ và tránh tràn kích thước.')),
])
add(6,'Dữ liệu kiểu tệp',[
 S('Mở và đóng tệp',T('Dùng FILE từ stdio.h để làm việc với luồng tệp. Kiểm tra kết quả mở trước mọi thao tác đọc hoặc ghi.'),
   C(r'''FILE *f = fopen("data.txt", "r");
if (f == NULL) {
    perror("fopen");
    return 1;
}
/* Doc du lieu tu f */
fclose(f);''')),
 S('Các chế độ mở thường dùng',TB([['Chế độ','Ý nghĩa'],['r','Đọc tệp đã tồn tại'],['w','Ghi, tạo mới hoặc xóa nội dung tệp cũ'],['a','Ghi nối tiếp vào cuối tệp'],['rb, wb','Đọc hoặc ghi theo chế độ nhị phân']]),
   T('Chọn chế độ w phải có chủ đích vì có thể làm mất dữ liệu cũ ngay khi mở thành công.')),
 S('Đọc từng dòng',C(r'''char line[256];
while (fgets(line, sizeof line, f) != NULL) {
    printf("%s", line);
}
if (ferror(f)) {
    perror("read");
}'''),T('Điều kiện lặp dựa trên kết quả đọc. Không dùng feof làm điều kiện duy nhất trước lần đọc kế tiếp.')),
 S('Đọc ghi nhị phân',T('fread và fwrite làm việc với các khối dữ liệu. Kết quả cho biết số phần tử đã đọc hoặc ghi thành công.'),
   C(r'''size_t written = fwrite(a, sizeof *a, n, f);
if (written != n) {
    /* Xu ly loi ghi */
}'''),T('Ghi trực tiếp biểu diễn bộ nhớ có thể phụ thuộc kiểu dữ liệu, cách căn chỉnh và kiến trúc máy. Định dạng trao đổi cần được thiết kế rõ.')),
])
