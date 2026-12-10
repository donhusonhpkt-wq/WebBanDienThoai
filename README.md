# PhoneHub 5.0 Premium — Bản chốt giao diện

## Chạy trên VS Code
1. Cài Node.js 22.13 trở lên (khuyến nghị Node 22 LTS hoặc mới hơn có node:sqlite).
2. Giải nén ZIP, mở thư mục `phonehub_5` chứa `package.json` bằng VS Code.
3. Terminal: `npm start` (không cần npm install).
4. Mở http://localhost:3000 trong trình duyệt.
5. `npm test` chạy ba kịch bản kiểm thử tích hợp API trên DB tạm, không ảnh hưởng DB đang dùng.

## Tài khoản demo
| Vai trò | Email | Mật khẩu |
|---|---|---|
| Khách hàng | demo@phonehub.vn | Demo@12345 |
| Admin | admin@phonehub.vn | Admin@12345 |
| Kho | warehouse@phonehub.vn | Warehouse@12345 |

Voucher PHONE5 (5%, đơn từ 5 triệu); WELCOME3 (3%, từ 2 triệu); VIP8 (8%, từ 20 triệu); FLASH3 (3%, từ 5 triệu, có hạn theo chiến dịch). Không cộng dồn.

## Dữ liệu khởi tạo
30 điện thoại thuộc 6 thương hiệu, 90 biến thể, 48 đơn hàng mẫu, 9 khách hàng, 4 nhà cung cấp, 12 phiếu nhập, 36 IMEI giả lập, 4 voucher, 3 banner, đánh giá gắn với đơn hoàn thành, sổ địa chỉ, hồ sơ hỗ trợ, vận đơn, thu đổi, lịch sử đơn và tồn kho. Tất cả là dữ liệu giả lập; thông số/giá không được xác minh là giá hay thông số mới nhất. Phiên bản Photo dùng nguồn ảnh tham chiếu và không dùng SVG điện thoại để thay ảnh còn thiếu; xem trạng thái ảnh bên dưới. Không dùng thông tin demo cho hoạt động thương mại.

Mỗi lần mở lại DB giữ dữ liệu. Dữ liệu lưu ở `data/phonehub.db` (và file WAL/SHM khi đang chạy). Muốn khôi phục dữ liệu mẫu ban đầu: tắt server, sao lưu thư mục data, sau đó xóa DB và các file WAL/SHM liên quan nếu có, rồi khởi động lại. Nên chạy phiên bản này trong thư mục mới, không chép DB cũ vào nếu chưa sao lưu và kiểm tra tương thích. Biến môi trường `PH_DEMO=0` tắt bộ dữ liệu mở rộng, vẫn có danh mục cơ sở và tài khoản demo.

## Chức năng
- Cửa hàng: giao diện responsive, banner, Flash Sale đếm ngược và kiểm tra hạn voucher phía server, thương hiệu, tìm kiếm gợi ý, bộ lọc, phân trang, so sánh, yêu thích, vừa xem, chi tiết máy, biến thể, đánh giá sau mua, trả góp tham khảo.
- Khách hàng: đăng nhập/đăng ký, hồ sơ, đổi mật khẩu, khôi phục mã demo qua terminal, sổ địa chỉ, giỏ hàng, voucher, đặt hàng COD, chuyển khoản mô phỏng, hủy đơn, lịch sử, theo dõi vận đơn, in phiếu, hỗ trợ, bảo hành/đổi trả, thu cũ.
- Quản trị: sản phẩm, biến thể, tồn kho, giá vốn, đơn hàng, khách hàng, voucher, nhà cung cấp, phiếu nhập, IMEI, hỗ trợ, bảo hành, vận chuyển, thu đổi, banner, phân quyền kho, nhật ký, thống kê doanh thu, lãi gộp ước tính, biểu đồ, xuất CSV đơn hàng.

## Kịch bản bảo vệ
1. Khách đăng nhập, xem sản phẩm, chọn màu/dung lượng, thêm giỏ, áp mã FLASH3 hoặc PHONE5, chọn địa chỉ, đặt COD.
2. Admin xác nhận đơn, nhập vận đơn, chuyển đang giao và hoàn thành; khách xem lại, đánh giá hoặc gửi yêu cầu bảo hành.
3. Admin xem dashboard, bộ lọc thời gian trong phân tích, cập nhật chương trình ưu đãi.
4. Nhân viên kho tạo phiếu nhập, thử IMEI giả lập 15 số chưa trùng (ví dụ 123456789012345), kiểm tra tồn kho; thử nhập trùng phải bị từ chối.
5. Khách gửi yêu cầu thu đổi, admin báo giá, kiểm tra nhật ký. Thử quên mật khẩu bằng mã tại Terminal (không gửi email thật).

## Kiến trúc
`server.js`: HTTP/REST API, SQLite, phiên đăng nhập và nghiệp vụ cốt lõi. `advanced.js`: nghiệp vụ mở rộng, `demo-data.js`: dữ liệu mẫu, `public/`: frontend HTML/CSS/JS. `test*.js`: kiểm thử. Không cần framework bên ngoài.

## Giới hạn
Đây là bản học tập chạy cục bộ, không phải sản phẩm thương mại đã kiểm định. Không có ảnh chính hãng ngoại tuyến do chưa có tài sản ảnh được cấp phép; Admin có thể nhập URL HTTPS ảnh hợp pháp. Flash Sale giới hạn mã FLASH3 (không tự sửa giá niêm yết của các sản phẩm). Thanh toán online, trả góp, định giá thu đổi, email và vận chuyển ở chế độ mô phỏng/nhập thủ công. IMEI chỉ theo dõi hàng nhập có khai báo, không phải toàn bộ tồn kho. Doanh thu theo thời điểm tạo đơn hoàn thành; lợi nhuận gộp dựa trên giá vốn mẫu/bình quân, không phải lợi nhuận ròng. Dữ liệu giả lập, tài khoản mẫu và mã khôi phục terminal chỉ dùng local; cần tích hợp dịch vụ, HTTPS, bảo mật, rà soát nghiệp vụ và kiểm thử tải trước khi triển khai công khai. Không cam kết không có lỗi ngoài phạm vi đã kiểm thử.

## Phiên bản 5.0 — giao diện cao cấp
- Hệ màu navy, xanh dương, xanh mint, trắng; đồng bộ cửa hàng và quản trị.
- Tối ưu thứ tự Flash Sale, menu hiện hành, trạng thái yêu thích/so sánh, nhãn biểu mẫu và focus bàn phím.
- Phóng to ảnh sản phẩm bằng dialog, đóng bằng Esc; tìm kiếm đóng gợi ý khi bấm bên ngoài.
- Màn hình tải dữ liệu, nút thử lại khi kết nối ban đầu thất bại, hỗ trợ reduced motion.
- Giữ nguyên API, dữ liệu mẫu và nghiệp vụ 4.0. Các bản cũ dùng ảnh SVG minh họa; bản Photo hiện không dùng SVG thay ảnh điện thoại thiếu. Thanh toán, vận chuyển và email vẫn demo.

## Bản chốt UI/UX
- Header và Footer không còn nhãn dự án học tập; vẫn thông báo giao dịch mô phỏng tại thanh toán.
- Banner đổi tông màu theo sản phẩm, chi tiết có thông số nổi bật, giá/phiên bản, nút mua sớm, giới thiệu và phóng to ảnh.
- Dashboard có trục doanh thu (triệu đồng), bộ lọc 7/14/30 ngày; responsive đã kiểm tra ở 390px và 1440px.
- `IMAGE_SOURCES.json`: danh sách 30 nguồn tham chiếu (xem bản Photo bên dưới). Không cam kết URL bên thứ ba còn hoạt động hoặc có quyền tái sử dụng.
- Kiểm thử: `npm test` 3 bộ; kiểm tra UI Chromium qua cầu nối HTTP/API trên DB tạm, không gọi Internet. Ảnh giao diện chụp với ảnh vector dự phòng; chưa xác nhận tải ảnh thật. Số liệu Dashboard gồm một đơn tạo trong quá trình kiểm tra, dữ liệu khởi tạo vẫn 48 đơn.

## Bản nâng cấp ảnh sản phẩm (Photo Edition)
- `IMAGE_SOURCES.json`: danh sách 30 nguồn ảnh tham khảo theo tên model và màu, gồm URL tệp và trang nguồn. Đây là ảnh từ các trang hãng/nhà bán lẻ, không phải tài sản do PhoneHub sở hữu; kiểm tra quyền sử dụng trước khi phân phối.
- Chạy `npm run images` trên máy có Internet để tải và lưu ảnh được phép sử dụng vào `public/assets/`. Lệnh báo số ảnh thành công và những ảnh không tải được. Có thể chạy lại; `npm run images -- --refresh` tải lại.
- Nếu nguồn chặn tải, lưu ảnh được phép sử dụng đúng mẫu/màu vào `public/assets/<key>.jpg` (hoặc .jpeg/.png/.webp), trong đó `key` nằm trong IMAGE_SOURCES.json, rồi chạy lại `npm run images` để cập nhật bộ nhớ ảnh. Không dùng ảnh khác mẫu. Khi thiếu ảnh, giao diện hiện thông báo "Ảnh đang cập nhật" thay vì hình điện thoại giả.
- Mỗi model hiện có một ảnh tham khảo; chưa đủ ảnh riêng cho mọi màu. Trang chi tiết ghi rõ màu trong ảnh và màu đang chọn nếu khác nhau. Giá, thông số và giao dịch là dữ liệu mẫu. Để thấy tên màu mẫu đã chỉnh, dùng cơ sở dữ liệu mới; không xóa cơ sở dữ liệu đang có đơn hàng thật.
- Môi trường tạo gói không truy cập được CDN bên ngoài, nên chưa có tệp ảnh gốc lưu cục bộ và chưa kiểm tra ảnh tải trực tiếp trong trình duyệt. Các nguồn cần được xác nhận trên máy sử dụng; không được coi là đã hoàn thiện ảnh cho 90 biến thể.

## Photo QA — thư viện ảnh cục bộ theo màu/góc nhìn
- `npm run images` thử tải ảnh, sau đó lập chỉ mục thư viện cục bộ. `npm run images:check` kiểm tra đủ ảnh cho 30 model và trả mã lỗi nếu thiếu. Không xác minh nội dung ảnh bằng máy; cần mở từng ảnh để đối chiếu model/màu.
- Bổ sung ảnh đã được phép dùng vào `public/assets/` theo mẫu `<key>__<mau-khong-dau>__<goc>.jpg` (hoặc png/webp). Ví dụ `iphone-16-pro-max__titan-tu-nhien__main.jpg`, `iphone-16-pro-max__titan-tu-nhien__back.jpg`. Góc hợp lệ: main, front, back, side, detail. Tên key trong IMAGE_SOURCES.json. Với màu mặc định, có thể đặt `<key>.jpg`. Sau khi chép ảnh, chạy `npm run images:local`, rồi tải lại trình duyệt.
- Thư viện ưu tiên ảnh cục bộ khớp màu. Khi có nhiều góc ảnh đúng màu, người dùng chọn góc và phóng to; nếu chỉ có màu tham chiếu khác, thông tin màu được ghi riêng. Không tự tô màu hoặc tạo ảnh giả.
- Đã sửa nguồn Redmi Note 14 Pro+ 5G sang nguồn Xiaomi UK; đổi nguồn iPhone 16 Pro Max sang trang BuyItDirect với ảnh Natural Titanium.
- Kết quả phiên này: 3/3 test API đạt; kiểm tra cú pháp JS đạt. 0/30 model có tệp ảnh cục bộ vì môi trường không phân giải được tên miền CDN. Chromium chặn truy cập máy chủ cục bộ; chưa chụp hoặc xác nhận UI phiên này. Chưa đạt tiêu chí chốt thẩm mỹ.

## Kiểm tra ảnh và chạy trên Windows

Bản này thêm `CHAY_PHONEHUB.cmd`: nhấp đúp sau khi giải nén và cài Node.js >=22.13. Lệnh tự thử tải ảnh, lập thư viện cục bộ, mở máy chủ, trang kiểm tra ảnh và cửa hàng. Không cần cài npm dependencies. Nếu cổng 3000 đang được dùng, dừng phiên chạy cũ trước.

Trang http://localhost:3000/photo-check.html hiển thị 30 mẫu máy, ảnh cục bộ giải mã được, độ phân giải và trang nguồn. Chỉ đánh dấu đúng model/màu sau khi nhìn đối chiếu. Nếu thiếu ảnh, mở nguồn và lưu tệp ảnh được phép sử dụng vào `public/assets/` theo tên gợi ý; chạy `npm run images:local`, sau đó tải lại trang. Ảnh khác màu/góc dùng quy ước tên trong phần hướng dẫn thư viện. Kiểm tra lại trang chủ, từng banner, chi tiết sản phẩm, giỏ hàng và mobile sau khi ảnh đủ. Không dùng ảnh AI thay ảnh thật.

Trạng thái môi trường kiểm tra: DNS/CDN bị chặn; chưa có ảnh thật lưu cục bộ; Chromium báo ERR_BLOCKED_BY_ADMINISTRATOR khi mở URL thử nghiệm. Ba bộ test API đạt. Chưa xác nhận giao diện sau khi tải đủ ảnh. Không coi bản này là bản chốt thẩm mỹ cho đến khi ảnh được kiểm tra thực tế.

## Bản cập nhật ảnh cục bộ
Sáu ảnh minh họa AI được lưu tại `public/assets/illustrations/`, không được tính là ảnh chính hãng hoặc ảnh đúng model/màu. Ảnh thật lưu cục bộ hoặc do quản trị bổ sung được ưu tiên. 24 mẫu còn lại vẫn dùng nguồn tham chiếu và trạng thái cập nhật ảnh khi không tải được. Chạy `npm run images` riêng để thử tải nguồn ảnh thật; chạy `npm start` để mở web ngay.


## Cập nhật ảnh
30 ảnh minh họa AI lưu cục bộ; không còn model thiếu ảnh minh họa. Cả 30 có nguồn tham chiếu. Chạy `CHAY_PHONEHUB.cmd` để tải ảnh thật và mở trang kiểm tra. Xem `TINH_TRANG_ANH.md`. Không đánh dấu ảnh AI là ảnh chính hãng.


## Cập nhật ảnh cục bộ 30/30
Đủ 30 ảnh minh họa AI cho 30 model, không cần mạng để xem. Ảnh không được xác minh chính xác model/màu; nguồn ảnh thật vẫn được ưu tiên nếu đã tải về.

Bản cuối: CHAY_PHONEHUB.cmd mở web ngay, không chờ tải ảnh. Nếu muốn tải ảnh thật, dùng npm run images riêng.

### Bản chốt ảnh cục bộ
- 30/30 mẫu trong dữ liệu mẫu có ảnh WebP riêng, được phục vụ trực tiếp từ `public/assets/illustrations/`.
- Các ảnh là minh họa AI, chưa xác minh đúng tuyệt đối model và màu. Trang chi tiết có ghi chú và liên kết nguồn đối chiếu. Không mô tả là ảnh hãng.
- Nếu ảnh bổ sung bị lỗi, giao diện thử dùng ảnh minh họa cục bộ trước khi thử nguồn ngoài. Không cần tải ảnh từ Internet để mở danh mục mặc định.
- Chạy `CHAY_PHONEHUB.cmd` hoặc `npm start` (Node.js >=22.13), mở http://localhost:3000.
- Kiểm tra bổ sung: 30/30 tệp tải từ máy chủ HTTP và giải mã được; ba trang danh mục (12+12+6), trang chủ, banner, chi tiết, giỏ hàng, hai bố cục mobile được dựng bằng hàm render hiện có trong Chromium với dữ liệu API; không có ảnh catalog lỗi trong các màn hình này. Đây là kiểm tra dựng giao diện ngoại tuyến, không phải kiểm thử điều hướng trình duyệt trực tiếp.
