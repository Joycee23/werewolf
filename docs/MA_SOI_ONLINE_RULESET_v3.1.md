# MA SÓI ONLINE --- RULESET v3.1

## Bản tổng hợp quy định đề xuất

**Trạng thái:** Bản đề xuất hoàn chỉnh để thống nhất luật và triển khai
game online\
**Cơ sở:** Role Specification v3.0 --- Role/Rule Source of Truth\
**Nguyên tắc:** Giữ nguyên kỹ năng và điều kiện thắng đã có trong v3.0;
các nội dung chưa được định nghĩa được bổ sung thành quy định đề xuất
trong tài liệu này.

> **Lưu ý:** Những quy định bổ sung trong v3.1 là phương án đề xuất để
> hoàn thiện sản phẩm, không phải nội dung đã được xác nhận trong luật
> gốc v3.0. Chủ dự án cần phê duyệt trước khi xem đây là luật chính
> thức.

------------------------------------------------------------------------

# 1. Nguyên tắc thiết kế

1.  Giữ nguyên kỹ năng, phe và điều kiện thắng được định nghĩa trong
    Role Specification v3.0.
2.  Không tự suy diễn luật còn thiếu từ những phiên bản Ma Sói khác.
3.  Mọi hành động, hiệu ứng chết và chuyển phe phải được xử lý qua các
    hệ thống quản lý tập trung.
4.  Chỉ kiểm tra chiến thắng tại các checkpoint toàn cục, sau khi hoàn
    tất chuỗi hiệu ứng liên quan.
5.  Người chơi và Bot chỉ được truy cập thông tin mà vai trò của họ được
    phép biết.
6.  Những luật có thể thay đổi giữa các phòng nên được đưa thành cấu
    hình trước trận.

# 2. Thảo luận và chuyển sang bỏ phiếu

## 2.1. Chuyển tự động

-   Người chơi còn sống có nút **SẴN SÀNG**.
-   Khi hơn 50% người chơi còn sống bấm Sẵn sàng, hệ thống tự động
    chuyển sang bỏ phiếu.
-   Người chết, người bị loại và người đã rời trận không được tính vào
    mẫu số.
-   Khi đã bấm Sẵn sàng, người chơi không thể hủy trạng thái trong lượt
    đó.

## 2.2. Chủ phòng chuyển thủ công

-   Chủ phòng có quyền nhấn **BẮT ĐẦU BỎ PHIẾU** mà không cần đợi đủ
    người sẵn sàng.
-   Hành động chuyển phase thủ công được ghi vào lịch sử phòng.

## 2.3. Timeout mặc định

  Phase         Thời gian mặc định
  ----------- --------------------
  Thảo luận               120 giây
  Bỏ phiếu                 45 giây

-   Hết thời gian thảo luận: tự động chuyển sang bỏ phiếu.
-   Hết thời gian bỏ phiếu: áp dụng quy tắc timeout tại mục 10.
-   Chủ phòng có thể điều chỉnh thời gian trước khi bắt đầu trận.

# 3. Hành động ban đêm

## 3.1. Phân loại hành động

  -----------------------------------------------------------------------
  Nhóm                    Vai trò                 Quy định đề xuất
  ----------------------- ----------------------- -----------------------
  Hành động của bầy       Ma Sói và các Sói tham  Bầy phải đưa ra một mục
                          gia bầy                 tiêu chính

  Hành động tùy chọn      Tiên Tri, Bảo Vệ, Phù   Có thể bỏ qua
                          Thủy                    

  Hành động tùy chọn      Sói Pháp Sư, Ma Cà      Có thể bỏ qua
                          Rồng, Giáo Chủ          

  Hành động đêm đầu       Nhân Bản, Thần Tình     Có thể bỏ qua nếu cấu
                          Yêu, Sinh Đôi           hình phòng cho phép

  Hành động theo điều     Thợ Săn, Tough Guy      Chỉ kích hoạt khi đủ
  kiện                                            điều kiện
  -----------------------------------------------------------------------

Các hành động không bắt buộc phải có lựa chọn **BỎ QUA** hoặc **KHÔNG SỬ
DỤNG**.

## 3.2. Quy tắc chọn mục tiêu của bầy Sói

-   Sói phải thống nhất một mục tiêu chính.
-   Nếu hết giờ mà chưa thống nhất, hệ thống chọn mục tiêu có nhiều
    phiếu nhất.
-   Nếu hòa phiếu, không có mục tiêu nào được chọn và đêm đó Sói không
    cắn.
-   Không được chọn người đã chết hoặc thành viên cùng phe Sói làm mục
    tiêu cắn thông thường.
-   Cơ chế hy sinh Sói Con được xử lý riêng tại mục 7.

## 3.3. Noise Task

-   Mỗi người chơi còn sống nhận chính xác một Noise Task mỗi đêm theo
    Role Specification v3.0.
-   Noise Task là yêu cầu riêng của người chơi, không đồng nghĩa với
    hành động kỹ năng.
-   Người có nhiều hành động vẫn chỉ nhận một Noise Task.
-   Khi sao chép hoặc chuyển vai, không tạo thêm Noise Task.

# 4. Điều kiện chiến thắng và parity của Sói

## 4.1. Phe Sói

Sói thắng khi số Sói còn sống bằng hoặc lớn hơn số người còn sống thuộc
phe đối đầu được tính vào điều kiện parity.

**Đề xuất không tính vào parity của Sói:**

-   Ma Cà Rồng.
-   Chán Đời.
-   Giáo Chủ.
-   Những người đã chuyển sang phe Sói.
-   Thành viên của đội Lovers đặc biệt.

**Đề xuất tính vào parity của Sói:**

-   Dân Làng.
-   Tiên Tri.
-   Phù Thủy.
-   Thợ Săn.
-   Bảo Vệ.
-   Các vai khác vẫn thuộc phe Dân.

Ví dụ:

  Thành phần còn sống     Số lượng
  --------------------- ----------
  Sói                            2
  Người phe Dân                  2
  Ma Cà Rồng                     1
  Chán Đời                       1

Sói đã đạt parity với phe đối đầu theo cách tính đề xuất. VictoryManager
vẫn phải kiểm tra các điều kiện chiến thắng độc quyền hoặc tương thích
khác tại cùng checkpoint.

## 4.2. Điều kiện thắng của các phe

  Phe/vai           Điều kiện thắng
  ----------------- --------------------------------------------
  Phe Dân           Tất cả Sói bị loại
  Phe Sói           Đạt parity với phe đối đầu
  Ma Cà Rồng        Loại bỏ toàn bộ phe Sói và phe Dân
  Giáo Chủ          Tất cả người còn sống thuộc Cult
  Chán Đời          Bị xử tử bằng bỏ phiếu ban ngày
  Lovers khác phe   Hai Lovers là hai người cuối cùng còn sống
  Bán Sói           Theo phe hiện tại
  Nhân Bản          Theo vai/phe đã sao chép
  Say Rượu          Theo vai hiệu lực được server chọn

Lưu ý: Thành viên Cult không tự động trở thành phe Cult và không tự động
chia sẻ chiến thắng của Giáo Chủ.

# 5. Phù Thủy

## 5.1. Số lần sử dụng

  Bình         Số lần sử dụng
  ---------- ----------------
  Bình cứu         1 lần/trận
  Bình độc         1 lần/trận

## 5.2. Quyền sử dụng đề xuất

  Khả năng                    Quy định
  --------------------------- -----------------
  Tự cứu                      Được phép
  Cứu người khác              Được phép
  Độc bản thân                Không được phép
  Độc người khác              Được phép
  Dùng cả hai bình cùng đêm   Được phép
  Không sử dụng bình          Được phép
  Dùng lại bình đã hết        Không được phép

## 5.3. Giới hạn

1.  Mỗi bình chỉ sử dụng một lần trong toàn bộ trận đấu.
2.  Bình cứu chỉ hủy cái chết do Sói tấn công đủ điều kiện.
3.  Không thể hồi sinh người đã chết hoàn toàn.
4.  Bình độc chỉ được chọn mục tiêu còn sống và chưa được xác nhận chết.
5.  Không thể chọn cùng một người làm mục tiêu cứu và độc trong cùng
    đêm.
6.  Bình chỉ bị đánh dấu đã sử dụng khi hành động được xác nhận hợp lệ.

## 5.4. Tương tác với Bảo Vệ

-   `WEREWOLF_ONLY`: Bảo Vệ không chặn bình độc.
-   `ALL_ROLES`: Bình độc bị chặn nếu hiệu ứng được đánh dấu là có thể
    bảo vệ.

# 6. Thứ tự ghế và Sói Trùm

## 6.1. Thứ tự ghế

-   Mặc định ghế được xếp theo thứ tự tham gia phòng.
-   Chủ phòng được kéo thả để thay đổi vị trí trước trận.
-   Khi trận đấu bắt đầu, thứ tự ghế bị khóa.
-   Người chơi chết vẫn giữ nguyên ghế.
-   Người chơi rời trận để lại ghế trống; không tự động xáo trộn ghế còn
    lại.

## 6.2. Kỹ năng Sói Trùm

-   Sói Trùm có một mục tiêu chính do bầy Sói chọn.
-   Khi Sói Trùm còn sống, bầy Sói có thêm một mục tiêu phụ ngồi cạnh
    mục tiêu chính.
-   Sói Trùm được chọn hướng trái hoặc phải.
-   Người cạnh bên phải là người sống ngay cạnh theo thứ tự ghế.
-   Không bỏ qua ghế chết để nhảy sang người tiếp theo.
-   Nếu người cạnh bên đã chết, hướng đó không có mục tiêu phụ hợp lệ.
-   Nếu cả hai bên đều hợp lệ, Sói Trùm chọn một bên.
-   Khi Sói Trùm chết, hiệu ứng mục tiêu phụ dừng từ lượt tấn công thích
    hợp tiếp theo.

## 6.3. Tương tác Thợ Săn -- Ma Cà Rồng

-   Khi Thợ Săn chết và có Ma Cà Rồng trong trận, Ma Cà Rồng ngồi gần
    Thợ Săn nhất cũng chết.
-   Khoảng cách được tính theo vòng tròn ghế.
-   Nếu nhiều Ma Cà Rồng cách đều, ưu tiên ghế theo chiều kim đồng hồ.
-   Cái chết bổ sung phải đi qua Death Queue.

# 7. Sói Con

Hỗ trợ hai chế độ; mặc định sử dụng chế độ kích hoạt vào đêm tiếp theo.

## 7.1. Chế độ A --- Kích hoạt đêm tiếp theo

-   Khi Sói Con chết, hệ thống ghi nhận hiệu ứng `wolf_cub_dead = true`.
-   Đêm tiếp theo, bầy Sói được tấn công thêm hai mục tiêu ngoài mục
    tiêu chính.
-   Mỗi mục tiêu bổ sung phải hợp lệ.
-   Các tương tác bảo vệ, chuyển phe và hiệu ứng chết vẫn được áp dụng.

## 7.2. Chế độ B --- Hy sinh Sói Con

-   Bầy Sói có thể chủ động hy sinh Sói Con.
-   Khi Sói Con chết do quyết định hy sinh của bầy, hai mục tiêu bổ sung
    được kích hoạt ngay trong đêm đó.
-   Bầy Sói vẫn có mục tiêu cắn thông thường.
-   Cơ chế này phải được quản lý bằng trạng thái kỹ năng riêng, không
    được tự động phát sinh từ logic chết thông thường.

## 7.3. Cấu hình

Chủ phòng chọn chế độ trước trận:

-   `NEXT_NIGHT`: kích hoạt đêm tiếp theo.
-   `SAME_NIGHT_SACRIFICE`: cho phép hy sinh và kích hoạt ngay trong
    đêm.

# 8. Xử lý nhiều điều kiện chiến thắng

## 8.1. Nguyên tắc

-   Tất cả hiệu ứng chết được đưa vào Death Queue.
-   Death trigger có thể tạo thêm sự kiện chết.
-   Phải xử lý hết chuỗi sự kiện trước khi kiểm tra chiến thắng.
-   Không chạy Victory Check bên trong một chuỗi hiệu ứng chết.
-   VictoryManager chỉ kiểm tra tại các checkpoint toàn cục.

## 8.2. Thứ tự ưu tiên đề xuất khi nhiều điều kiện cùng đạt

    Ưu tiên Điều kiện                         Kết quả
  --------- --------------------------------- --------------------------
          1 Chán Đời bị xử tử bằng bỏ phiếu   Chán Đời thắng độc quyền
          2 Lovers là hai người cuối cùng     Lovers thắng
          3 Ma Cà Rồng đạt điều kiện          Ma Cà Rồng thắng
          4 Giáo Chủ đạt điều kiện            Giáo Chủ thắng
          5 Sói đạt parity                    Sói thắng
          6 Tất cả Sói chết                   Phe Dân thắng

Đây là thứ tự ưu tiên đề xuất, không có nghĩa điều kiện chưa đạt được sẽ
được ưu tiên hơn điều kiện đã đạt.

## 8.3. Quy tắc hòa

-   Nhiều điều kiện không độc quyền cùng đạt: cho phép nhiều bên đồng
    thắng nếu điều kiện tương thích.
-   Chán Đời đạt chiến thắng độc quyền: Chán Đời thắng, các phe khác
    thua.
-   Không có điều kiện nào đạt: trận đấu tiếp tục.

# 9. Hoàng Tử trong lượt xử tử nhiều người

Đề xuất áp dụng cơ chế miễn tử cho toàn bộ lượt xử tử.

Nếu Hoàng Tử được chọn xử tử:

1.  Hoàng Tử sống sót.
2.  Công khai vai trò nếu cấu hình cho phép.
3.  Toàn bộ quá trình xử tử dừng ngay.
4.  Những người còn lại trong danh sách không bị xử tử trong lượt đó.
5.  Ngày kết thúc.
6.  Hệ thống kiểm tra điều kiện chiến thắng.

Không tạo DeathEvent cho Hoàng Tử.

# 10. Nhân Bản

## 10.1. Nguyên tắc nhận vai

Nhân Bản nhận vai mới khi mục tiêu được DeathManager xác nhận đã chết.
Thời điểm thông báo và khả năng hành động phụ thuộc vào thời điểm cái
chết xảy ra và thứ tự hành động còn lại.

## 10.2. Bảng thời điểm đề xuất

  Nguyên nhân mục tiêu chết   Thời điểm nhận thông tin
  --------------------------- ------------------------------------
  Sói cắn ban đêm             Ngay trong đêm
  Phù Thủy đầu độc ban đêm    Ngay trong đêm
  Ma Cà Rồng giết ban đêm     Ngay trong đêm
  Thợ Săn bắn ban đêm         Sau khi hiệu ứng bắn được xác nhận
  Thợ Săn bắn ban ngày        Đêm tiếp theo
  Bị treo cổ ban ngày         Đêm tiếp theo

## 10.3. Quyền hành động

-   Nếu mục tiêu chết ban đêm, Nhân Bản có thể hành động ngay trong đêm
    nếu hành động tương ứng chưa qua thời điểm xử lý và các dependency
    cho phép.
-   Nếu mục tiêu chết ban ngày, Nhân Bản nhận thông tin và bắt đầu sử
    dụng vai mới từ đêm tiếp theo.
-   Không tạo Noise Task thứ hai.
-   Không sửa bản ghi vai gốc; dùng các trường riêng như `base_role`,
    `effective_role`, `effective_faction`.

# 11. Say Rượu

## 11.1. Cơ chế đề xuất

Say Rượu không biết thân phận thực sự của mình. Người chơi chỉ nhìn thấy
vai hiệu lực do server chọn.

## 11.2. Quy trình phân vai

1.  Server xác định người chơi có vai gốc Say Rượu.
2.  Server lấy danh sách `Drunk Role Pool` do chủ phòng cấu hình.
3.  Server chọn ngẫu nhiên chính xác một vai.
4.  Vai được chọn trở thành vai hiệu lực.
5.  Người chơi chỉ nhìn thấy vai hiệu lực, không nhìn thấy danh tính Say
    Rượu ban đầu.

## 11.3. Quy định

-   Không thay đổi vai giữa trận.
-   Không bốc lại khi người chơi không thích vai.
-   Vai hiệu lực quyết định kỹ năng, phe và điều kiện thắng.
-   Nếu vai hiệu lực là Ma Sói, người chơi tham gia phe Sói và nhận
    thông tin đồng đội theo cấu hình Sói.
-   Nếu vai hiệu lực là vai đặc biệt, người chơi thực hiện đúng kỹ năng
    của vai đó.
-   Không tạo thêm Noise Task.
-   Chủ phòng cấu hình danh sách vai có thể xuất hiện nhưng không được
    xem kết quả riêng của người chơi.

# 12. Bot chơi thử

Bot là tính năng hệ thống, không phải một role.

## 12.1. Hai cấp độ Bot

### Bot cơ bản

-   Bỏ phiếu theo chiến lược đơn giản hoặc ngẫu nhiên có trọng số.
-   Thực hiện kỹ năng ban đêm đúng luật.
-   Tuân thủ giới hạn của vai.
-   Tham gia thảo luận theo kịch bản đơn giản.

### Bot thông minh

-   Phân tích lịch sử bỏ phiếu.
-   Ghi nhớ thông tin công khai.
-   Đưa ra nhận định về người đáng nghi.
-   Có thể tranh luận và phản hồi.
-   Điều chỉnh chiến thuật theo vai đang giữ.

## 12.2. Quyền quản lý

  Nội dung       Quy định
  -------------- ---------------------------
  Thêm Bot       Chỉ chủ phòng
  Xóa Bot        Chủ phòng
  Số lượng       Theo giới hạn phòng
  Bật/tắt        Trước trận
  Phân vai       Server phân ngẫu nhiên
  Bot chết       Không được hành động tiếp
  Bot bỏ phiếu   Theo luật vai
  Bot bị xử tử   Xử lý như người chơi thật

## 12.3. Bảo mật thông tin

Bot không được truy cập toàn bộ dữ liệu trận đấu.

-   Bot Dân không được đọc danh sách Sói.
-   Bot Sói chỉ biết đồng đội theo cấu hình.
-   Bot Tiên Tri chỉ biết kết quả soi của mình.
-   Bot Phù Thủy chỉ biết thông tin nạn nhân nếu cấu hình cho phép.
-   Mọi hành động Bot phải đi qua cùng hệ thống kiểm tra luật như người
    chơi thật.

# 13. Thứ tự xử lý ban đêm

Thứ tự triển khai đề xuất:

    Thứ tự Hành động
  -------- ---------------------------------------------
         1 Thần Tình Yêu, Nhân Bản, Sinh Đôi (đêm đầu)
         2 Bảo Vệ chọn người bảo vệ
         3 Bầy Sói chọn mục tiêu
         4 Sói Pháp Sư soi Tiên Tri
         5 Phù Thủy sử dụng bình
         6 Ma Cà Rồng chọn mục tiêu
         7 Giáo Chủ chiêu mộ
         8 Tiên Tri soi người
         9 Xử lý toàn bộ Death Queue
        10 Kiểm tra điều kiện chiến thắng
        11 Công bố kết quả bình minh

**Lưu ý triển khai:** Đây là thứ tự đề xuất. Các hiệu ứng có quan hệ phụ
thuộc phải được giải quyết theo dependency, không chỉ dựa vào số thứ tự.
Cần kiểm thử riêng các trường hợp Nhân Bản sao chép vai có hành động
trong cùng đêm.

# 14. Quy tắc bảo vệ và chết

-   Bảo Vệ với `WEREWOLF_ONLY` chỉ chặn Sói.
-   Bảo Vệ với `ALL_ROLES` chặn các hiệu ứng giết được đánh dấu có thể
    bảo vệ.
-   Bảo Vệ không chặn bỏ phiếu hoặc Phán xét.
-   Người đã chết không thể tiếp tục sử dụng kỹ năng.
-   Mọi hiệu ứng chết phải đi qua Death Queue.
-   Các hiệu ứng kéo theo cái chết phải được xử lý hết trước khi kiểm
    tra thắng.
-   Không hồi sinh người đã chết hoàn toàn bằng bình cứu.
-   Những hiệu ứng trì hoãn phải được quản lý bằng scheduled effects.

# 15. Quy tắc bỏ phiếu

## 15.1. Phiếu bầu

-   Mỗi người chơi còn sống có một phiếu.
-   Thị Trưởng đã công khai thân phận có hai phiếu.
-   Thằng Ngốc không được bỏ qua.
-   Người chơi khác được phép bỏ phiếu trắng.
-   Người không bỏ phiếu trước timeout được tính là bỏ phiếu trắng.
-   Người đã gửi phiếu không được thay đổi.

## 15.2. Hòa phiếu

-   Nếu có nhiều người cùng đạt số phiếu cao nhất, tổ chức vòng bỏ phiếu
    lại giữa những người hòa.
-   Nếu vòng cuối vẫn hòa, không ai bị xử tử.
-   Hoàng Tử vẫn áp dụng khả năng miễn tử nếu được chọn xử.

## 15.3. Thằng Ngốc

-   Không được Skip, Abstain hoặc No Kill.
-   Phải chọn một người chơi còn sống hợp lệ.
-   Timeout không tự chuyển thành Skip.
-   Phase không thể hoàn tất khi Thằng Ngốc còn sống mà chưa có phiếu
    hợp lệ, trừ khi chủ phòng loại người chơi đó.

# 16. Rời phòng và mất kết nối

-   Mất kết nối không đồng nghĩa với chết.
-   Cho phép kết nối lại bằng phiên đăng nhập hợp lệ.
-   Người mất kết nối trong đêm không gửi hành động thì áp dụng timeout.
-   Nếu chủ phòng rời phòng, chuyển quyền chủ phòng cho người chơi còn
    sống tiếp theo theo thứ tự ghế.
-   Người chơi cố tình thoát trận không được quay lại với một vai mới.
-   Không công khai vai trò của người rời phòng.
-   Ghế của người rời phòng được giữ nguyên đến hết trận.

# 17. Công khai vai trò khi chết

Chủ phòng cấu hình một trong hai chế độ:

  Chế độ        Quy định
  ------------- ---------------------------------------------
  `REVEAL`      Công khai vai trò khi người chơi chết
  `NO_REVEAL`   Không công khai vai trò khi người chơi chết

-   Cấu hình áp dụng nhất quán trong toàn trận.
-   Các hiệu ứng công khai đặc biệt như Hoàng Tử vẫn tuân thủ luật
    riêng.
-   Thông tin công khai khi kết thúc trận được xử lý riêng với Death
    Reveal trong trận.

# 18. Bảng tổng hợp 15 quy định

  ------------------------------------------------------------------------
                           STT Hạng mục              Quy định mặc định đề
                                                     xuất
  ---------------------------- --------------------- ---------------------
                             1 Chuyển bỏ phiếu       Chủ phòng hoặc đa số
                                                     sẵn sàng

                             2 Hành động ban đêm     Sói phải chọn mục
                                                     tiêu; vai khác được
                                                     bỏ qua

                             3 Sói chiến thắng       Đạt parity với phe
                                                     đối đầu; loại trung
                                                     lập khỏi phép tính

                             4 Phù Thủy              Được tự cứu, dùng cả
                                                     hai bình cùng đêm

                             5 Thứ tự ghế            Chủ phòng sắp xếp,
                                                     khóa khi bắt đầu

                             6 Sói Trùm              Chọn trái/phải của
                                                     mục tiêu chính

                             7 Sói Con               Hai mục tiêu bổ sung
                                                     đêm sau hoặc ngay đêm
                                                     hy sinh

                             8 Nhiều điều kiện thắng Kiểm tra sau khi hoàn
                                                     tất chuỗi sự kiện

                             9 Hoàng Tử              Hủy toàn bộ lượt xử
                                                     tử

                            10 Nhân Bản              Nhận vai sau khi mục
                                                     tiêu chết

                            11 Say Rượu              Không biết thân phận
                                                     Say Rượu, chỉ thấy
                                                     vai hiệu lực

                            12 Bot                   Có Bot cơ bản và Bot
                                                     thông minh

                            13 Timeout               Tự xử lý khi người
                                                     chơi không phản hồi

                            14 Rời phòng             Không tự động chết,
                                                     không công khai vai

                            15 Bỏ phiếu hòa          Bỏ phiếu lại; hòa lần
                                                     cuối thì không xử ai
  ------------------------------------------------------------------------

# 19. Các cấu hình phòng đề xuất

Các tùy chọn sau nên được cấu hình trước trận:

  Cấu hình                  Giá trị
  ------------------------- ------------------------------------------
  `discussion_duration`     Mặc định 120 giây
  `voting_duration`         Mặc định 45 giây
  `bodyguard_scope`         `WEREWOLF_ONLY` / `ALL_ROLES`
  `death_reveal`            `REVEAL` / `NO_REVEAL`
  `wolf_cub_mode`           `NEXT_NIGHT` / `SAME_NIGHT_SACRIFICE`
  `drunk_role_pool`         Danh sách vai do chủ phòng chọn
  `bot_enabled`             Bật/tắt
  `bot_difficulty`          `BASIC` / `SMART`
  `seat_order`              Thứ tự ghế đã khóa
  `ready_to_vote_enabled`   Bật/tắt chuyển phase theo đa số sẵn sàng

# 20. Yêu cầu triển khai kỹ thuật

Các nguyên tắc từ Role Specification v3.0 vẫn phải được giữ:

1.  Role-specific effects không bỏ qua DeathManager.
2.  Mọi hành động giết đều đi qua Death Queue.
3.  Death trigger có thể tạo thêm sự kiện chết.
4.  Hiệu ứng trì hoãn dùng scheduled effects.
5.  Chuyển phe phải cập nhật trạng thái hiện tại một cách nguyên tử.
6.  Victory chỉ được kiểm tra tại hai checkpoint toàn cục.
7.  Không kiểm tra Victory ở giữa chuỗi sự kiện chết.
8.  Thông tin công khai được quyết định bởi InformationManager.
9.  `NO_REVEAL` không công khai vai trò trong trận.
10. End-game role reveal tách biệt với Death Reveal.
11. Noise là yêu cầu cấp người chơi mỗi đêm, không phải yêu cầu cấp kỹ
    năng.
12. Người chơi có nhiều hành động vẫn chỉ nhận một Noise Task.
13. Người đã chết không nhận sự kiện trong tương lai.
14. Host Remove không công khai vai trò người bị loại.

## 20.1. Các hệ thống cần có

  Thành phần             Trách nhiệm
  ---------------------- ------------------------------------------------------
  `RoomManager`          Quản lý phòng, chủ phòng, Bot và cấu hình
  `PhaseManager`         Quản lý thảo luận, bỏ phiếu, ban đêm
  `NightActionManager`   Thu nhận và xác thực hành động ban đêm
  `DeathManager`         Xác nhận cái chết và xử lý Death Queue
  `VictoryManager`       Kiểm tra điều kiện thắng tại checkpoint
  `InformationManager`   Kiểm soát thông tin riêng và công khai
  `VoteManager`          Xử lý phiếu, hòa phiếu và kết quả
  `NoiseManager`         Phân phối và kiểm tra Noise Task
  `BotManager`           Điều khiển Bot qua cùng API hành động của người chơi

## 20.2. Điều kiện trước khi đưa role vào production

Một role chỉ được đánh dấu `production=true` khi:

-   Tất cả trường dữ liệu của role đã được định nghĩa.
-   Quy tắc chọn mục tiêu đã rõ.
-   Dependency đã rõ.
-   Tương tác bảo vệ đã rõ.
-   Tương tác khi chết đã rõ.
-   Điều kiện thắng đã rõ.
-   Có kiểm thử tự động cho role.
-   Có kiểm thử tương tác với các role liên quan.

------------------------------------------------------------------------

# 21. Kết luận

Ruleset v3.1 là bản đề xuất hoàn thiện luật chơi online dựa trên Role
Specification v3.0. Mục tiêu là tạo ra một bộ quy tắc nhất quán, dễ cấu
hình, dễ kiểm thử và có thể triển khai thành các module độc lập.

**Các nguyên tắc nên giữ cố định:**

-   Death Queue xử lý toàn bộ chuỗi cái chết.
-   VictoryManager chỉ kiểm tra tại checkpoint toàn cục.
-   InformationManager kiểm soát quyền nhìn thấy thông tin.
-   Noise Task luôn được quản lý ở cấp người chơi.
-   Bot phải tuân thủ cùng luật và quyền thông tin như người chơi thật.

**Các quy tắc nên để chủ phòng cấu hình:** phạm vi bảo vệ của Bảo Vệ,
công khai vai khi chết, biến thể Sói Con, danh sách vai Say Rượu, thời
gian phase và Bot.

**Trước khi phát hành chính thức:** cần phê duyệt các quy định bổ sung
trong tài liệu này và viết automated tests cho từng tương tác quan
trọng.
