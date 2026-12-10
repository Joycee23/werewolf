# Ma Sói Online

Ma Sói Online là trò chơi suy luận theo phe dành cho một nhóm bạn. Một người tạo phòng và chia sẻ mã phòng gồm sáu ký tự. Mọi người có thể chơi cùng nhau từ ứng dụng Windows, macOS hoặc trình duyệt trên điện thoại. Chủ phòng có thể thêm máy để chơi thử hoặc đủ số ghế. Mỗi trận có từ 4 đến 30 người chơi, tính cả máy.

## Chạy trên máy của Jerry

Cài Node.js 22 (từ 22.12 trở lên), mở Terminal trong thư mục dự án rồi chạy:

```sh
npm install
npm run dev
```

Mở `http://localhost:5173`, nhập tên, rồi chọn **Tạo phòng** hoặc nhập mã và chọn **Vào phòng**. Máy chủ chạy ở cổng `8787` và lưu phòng vào `.data/masoi.db`. Chạy `npm run typecheck` và `npm test` để kiểm tra mã và luật chơi.

## Đưa máy chủ lên Render

1. Đăng nhập Render và kết nối tài khoản GitHub có quyền truy cập kho mã chứa `render.yaml`.
2. Trong bảng điều khiển Render, chọn **New → Blueprint**, chọn kho mã và nhánh chứa cấu hình rồi chọn **Deploy Blueprint**.
3. Đợi dịch vụ `ma-soi` triển khai xong. Render cài các gói bằng Node.js 22, biên dịch ứng dụng web và khởi động máy chủ trên cổng do Render cấp. Máy chủ phục vụ cả trang web lẫn kết nối chơi qua WebSocket.
4. Sao chép địa chỉ HTTPS của dịch vụ, ví dụ `https://ma-soi-xxxx.onrender.com`. Mở địa chỉ đó với đường dẫn `/health` để kiểm tra máy chủ, sau đó mở trang chính và tạo một phòng thử.
5. Chia sẻ địa chỉ HTTPS và mã phòng với bạn bè. Nếu dịch vụ miễn phí đang ngủ, lần mở đầu tiên có thể mất khoảng một phút.

Gói **Free** không có đĩa lưu trữ lâu dài. Phòng và trận đang chơi sẽ mất khi dịch vụ ngủ hoặc khởi động lại. Để giữ dữ liệu SQLite, nâng cấp dịch vụ lên gói trả phí có hỗ trợ đĩa và gắn đĩa tại `/var/data`, đúng với biến `DATA_DIR` trong Blueprint.

## Tạo và tải bộ cài

1. Trong kho mã trên GitHub, vào **Settings → Secrets and variables → Actions → Variables**. Tạo biến kho mã `MASOI_SERVER_URL` với địa chỉ HTTPS của dịch vụ Render. Đây là địa chỉ mặc định của ứng dụng. Nếu để trống, ứng dụng mặc định dùng `http://localhost:8787`. Người chơi có thể sửa **Địa chỉ máy chủ** trên màn hình đầu.
2. Để tạo bộ cài thử, vào **Actions → Build installers → Run workflow**, chọn nhánh và chạy. Khi cả hai bản dựng hoàn tất, mở lượt chạy và tải **MaSoi-macOS** hoặc **MaSoi-Windows** trong phần **Artifacts**, rồi giải nén tệp tải về.
3. Để phát hành cho bạn bè, đặt thẻ bắt đầu bằng `v`, ví dụ `v0.1.0`, lên bản mã muốn phát hành và đưa thẻ lên GitHub. Workflow đính kèm tệp `.dmg` và `.exe` vào mục **Releases** của kho mã khi cả hai bản dựng thành công. Bạn bè cần quyền truy cập kho mã nếu kho ở chế độ riêng tư.

Jerry cũng có thể tạo bộ cài trực tiếp trên hệ điều hành tương ứng bằng `npm run dist:mac -w @masoi/desktop` hoặc `npm run dist:win -w @masoi/desktop`. Đặt `MASOI_SERVER_URL` trong môi trường trước khi chạy để dùng địa chỉ Render. Tệp bộ cài nằm trong `packages/desktop/release`.

## Cài ứng dụng hoặc chơi trên điện thoại

- **Windows** — Mở tệp `.exe` đã tải. Nếu SmartScreen hiện cảnh báo, chọn **More info > Run anyway** để chạy bộ cài.
- **macOS** — Mở tệp `.dmg` và kéo **Ma Sói** vào **Applications**. Với ứng dụng chưa ký, nhấp chuột phải vào **Ma Sói** rồi chọn **Open**. Nếu macOS vẫn chặn lần mở đầu tiên, vào **System Settings → Privacy & Security → Open Anyway** sau khi đã thử mở ứng dụng, rồi xác nhận.
- **Điện thoại** — Mở địa chỉ HTTPS của Render trong Safari hoặc Chrome. Nhập tên, nhập mã phòng và chọn **Vào phòng**. Khi vào trận, thao tác hiện tại nằm ngay dưới tên giai đoạn. Dùng lại trình duyệt đã vào phòng để kết nối lại vào đúng ghế.

Trong ứng dụng máy tính, nhập cùng địa chỉ máy chủ với chủ phòng nếu ô **Địa chỉ máy chủ** đang hiển thị địa chỉ khác.

## Trò chuyện bằng mic

Chọn **Bật mic** trên thanh trên cùng và cấp quyền micro khi được hỏi. Trong **Âm thanh**, chọn **Mở mic** hoặc **Nhấn để nói**. Ở chế độ nhấn để nói, giữ phím cách hoặc nút **Giữ để nói**. Bạn cũng có thể chọn từng người để chỉnh âm lượng hoặc tắt tiếng riêng trên máy mình.

Kênh thoại mở ở phòng chờ, ban ngày cho người còn sống và cho cả phòng khi trận kết thúc. Ban đêm, chỉ bầy Sói có kênh riêng trong đúng lượt gọi Sói của chế độ online. Chủ phòng có thể tắt mic cho cả phòng trong phần cài đặt.

Âm thanh đi qua WebRTC. Mỗi người kết nối trực tiếp với từng người khác trong kênh, vì vậy chất lượng có thể giảm khi kênh có hơn 10 người. Trên trình duyệt, dùng địa chỉ HTTPS của máy chủ hoặc `localhost` để cấp quyền mic.

Máy chủ dùng STUN công cộng của Google theo mặc định. Nếu người chơi ở sau tường lửa hoặc NAT hạn chế, thêm TURN vào danh sách ICE. Mở dịch vụ `ma-soi` trên Render, vào **Environment**, thêm biến `ICE_SERVERS` với giá trị là một mảng JSON trên một dòng, rồi lưu để khởi động lại dịch vụ. Ví dụ:

```json
[{"urls":"stun:stun.l.google.com:19302"},{"urls":["turn:turn.example.net:3478","turns:turn.example.net:5349"],"username":"ten-turn","credential":"mat-khau-turn"}]
```

Thay địa chỉ và thông tin đăng nhập bằng cấu hình của dịch vụ TURN. Người trong kênh nhận các thông tin này để thiết lập kết nối, nên dùng thông tin đăng nhập dành riêng cho TURN.

## Tùy chọn của chủ phòng

- **Ghế và bộ vai** — Đổi thứ tự ghế, thêm hoặc bỏ máy Cơ bản, mời người chơi ra khỏi phòng, chọn bộ vai gợi ý theo số người hoặc tự chỉnh từng vai. Tổng số vai phải bằng số ghế và có ít nhất một vai phe Sói.
- **Luật cơ bản** — Chọn V3.1 (mặc định) hoặc V3.0, công khai hoặc giữ kín vai khi chết, cho phép một hoặc nhiều phe thắng, bật trò chuyện và lịch sử cuối trận.
- **Thảo luận và bỏ phiếu** — Chỉnh thời gian và bật nút **Sẵn sàng**. V3.1 có đồng hồ bỏ phiếu và tổ chức bỏ phiếu lại nếu hòa. V3.0 cho chọn từ một đến năm phút hoặc không giới hạn, cách xử lý hòa phiếu và vòng **Phán xét** tùy chọn.
- **Nâng cao** — Chỉnh thời hạn ban đêm ở V3.1, phạm vi của Bảo Vệ, việc Phù Thủy thấy mục tiêu của Sói, cách kích hoạt Sói Con và danh sách vai của Say Rượu.
- **Trong trận** — Mở **Quản lý trận** để xem ai còn chờ thao tác, ai mất kết nối, bắt đầu bỏ phiếu hoặc loại người chơi. Sau trận, chủ phòng có thể chơi lại hoặc về sảnh.

## Tài liệu luật

Luật online V3.1 được ưu tiên. Bộ đặc tả V3.0 và tài liệu các vai bổ sung những phần V3.1 chưa nêu. `docs/DECISIONS.md` ghi lại các quyết định cho những trường hợp luật chưa quy định. [Luật online V3.1](docs/MA_SOI_ONLINE_RULESET_v3.1.md) · [Đặc tả V3.0](docs/MA_SOI_SPECIFICATION_v3.md) · [Các vai V3.0](docs/MA_SOI_ROLES_v3.md) · [Quyết định bổ sung](docs/DECISIONS.md)
