# PhoneHub 5.0

PhoneHub dùng giao diện HTML/CSS/JS trong `public/`, API Node.js/Express và PostgreSQL. Danh mục mẫu đầy đủ có 30 điện thoại, 90 biến thể và 30 ảnh WebP minh họa. Dữ liệu đơn hàng, phiên đăng nhập, liên hệ và quản trị được lưu trên PostgreSQL. Giỏ hàng lưu theo trình duyệt như trước và máy chủ kiểm tra lại giá, voucher, tồn kho khi đặt hàng.

## 1. Tạo cơ sở dữ liệu trên Neon

1. Cài **Node.js 24 LTS**. Mở PowerShell tại thư mục chứa `package.json`.

   ```powershell
   Set-Location E:\phonehub_5
   npm.cmd ci
   if (!(Test-Path .env)) { Copy-Item .env.example .env }
   ```

2. Đăng nhập [Neon Console](https://console.neon.tech/) và tạo project. Chọn một vùng phù hợp với nơi chạy hàm Vercel. Trong project, mở **Connect** và chọn branch, database và role vừa tạo. [Tài liệu kết nối Neon](https://neon.com/docs/connect/connect-from-any-app)
3. Bật **Connection pooling**, sao chép URL vào `DATABASE_URL` trong `.env`. Tắt pooling rồi sao chép URL trực tiếp của **cùng branch, database và role** vào `DATABASE_URL_UNPOOLED`. Giữ các tham số TLS trong URL Neon. URL là thông tin bí mật.
4. Đặt `PH_ADMIN_EMAIL` thành địa chỉ email quản trị bạn kiểm soát và `PH_ADMIN_PASSWORD` thành mật khẩu riêng dài 12–128 ký tự. Có thể đặt `PH_DEMO_PASSWORD` cho `demo@phonehub.vn` và `PH_WAREHOUSE_PASSWORD` cho `warehouse@phonehub.vn` nếu cần dùng hai tài khoản mẫu. Để trống để khóa đăng nhập của các tài khoản mẫu đó. Các biến tài khoản chỉ dùng khi thiết lập từ máy tính.

## 2. Đưa dữ liệu lên Neon

Chọn một cách trên cơ sở dữ liệu Neon mới.

- **Nhập dữ liệu SQLite đã sử dụng.** Dừng phiên PhoneHub cũ để dữ liệu trên SQLite không thay đổi trong lúc nhập. Giữ `data/phonehub.db` và các tệp `-wal`/`-shm` đi kèm ở cùng thư mục. Lệnh mở SQLite ở chế độ chỉ đọc, nhập các bảng nghiệp vụ và giữ ID của bản ghi. Nếu dùng bản sao, hãy sao lưu các tệp đi kèm trong lúc ứng dụng cũ đã dừng. Phiên đăng nhập cũ và mã khôi phục cũ hết hiệu lực sau khi chuyển.

  ```powershell
  npm.cmd run db:import-sqlite
  ```

  Có thể chỉ định một tệp khác bằng `npm.cmd run db:import-sqlite -- "E:\duong-dan\phonehub.db"`. Lệnh in số bản ghi nguồn theo bảng. Chạy lại sau khi nhập thành công sẽ giữ nguyên dữ liệu đã nhập. Tài khoản quản trị khai báo trong `.env` nhận mật khẩu mới ngay khi nhập. Mật khẩu demo cũ bị vô hiệu hóa. Tài khoản khách thực đã có tiếp tục dùng mật khẩu hiện tại.

- **Tạo dữ liệu mẫu trên cơ sở dữ liệu mới.** Giữ `PH_DEMO=1` trong `.env` để có đủ 30 sản phẩm, 90 biến thể, 48 đơn mẫu, 36 IMEI mẫu và dữ liệu cho phần quản trị.

  ```powershell
  npm.cmd run db:init
  ```

  `PH_DEMO=0` chỉ tạo danh mục cơ sở 10 sản phẩm và 30 biến thể. Lệnh khởi tạo có thể chạy lại trên cơ sở dữ liệu đã thiết lập.

Các lệnh thiết lập và nhập dùng URL trực tiếp nếu có khai báo. Nếu cơ sở dữ liệu đích đã có dữ liệu từ một lần thiết lập khác, hãy chọn database hoặc branch trống để nhập.

## 3. Chạy thử trước khi triển khai

```powershell
npm.cmd test
npm.cmd start
```

`npm test` chạy với PostgreSQL tạm thời trên máy, dùng tài khoản thử nghiệm và dữ liệu riêng. Mở [cửa hàng cục bộ](http://localhost:3000) hoặc dùng `CHAY_PHONEHUB.cmd` sau khi đã cài thư viện và thiết lập cơ sở dữ liệu.

1. Mở trang chủ, xem ảnh và một trang chi tiết sản phẩm. Thêm sản phẩm vào giỏ, chỉnh số lượng và thử voucher `PHONE5`.
2. Đăng ký khách hàng mới, đăng xuất rồi đăng nhập lại. Đặt một đơn COD và kiểm tra đơn trong tài khoản.
3. Gửi một yêu cầu ở trang **Liên hệ**, lưu mã tra cứu, rồi dùng tài khoản Admin xem và trả lời yêu cầu.
4. Từ Admin, cập nhật trạng thái đơn, kiểm tra tồn kho và xem mục phân tích. Với tài khoản kho, thử lập phiếu nhập và kiểm tra IMEI.

## 4. Cấu hình khôi phục mật khẩu

Để gửi mã qua email, tạo API key có quyền gửi trong Resend, xác minh domain gửi, rồi đặt `RESEND_API_KEY` và `PH_RESET_FROM` (ví dụ `PhoneHub <support@ten-mien-cua-ban.vn>`). Tạo một khóa riêng cho `PH_RESET_SECRET` bằng lệnh dưới đây và lưu kết quả vào biến môi trường. Cần đủ ba biến để bật gửi email. [Tài liệu gửi email Resend](https://resend.com/docs/api-reference/emails/send-email)

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Để trình diễn khôi phục cục bộ, đặt `PH_RESET_LOG=1` trong `.env` và để trống cấu hình Resend. Mã sẽ xuất hiện ở terminal chạy máy chủ. Trên Vercel, trang khôi phục dùng email khi cấu hình đầy đủ. Mã dùng được trong 10 phút.

## 5. Triển khai lên Vercel

Các lệnh CLI sau triển khai trực tiếp từ máy lên Vercel. `vercel.json` chọn Express, còn Vercel phục vụ HTML, CSS và ảnh trong `public/`. [Triển khai Express trên Vercel](https://vercel.com/docs/frameworks/backend/express)

1. Đăng nhập rồi tạo hoặc liên kết project Vercel với thư mục hiện tại. Nếu được hỏi kết nối Git, có thể bỏ qua để triển khai từ thư mục này.

   ```powershell
   npx.cmd vercel@latest login
   npx.cmd vercel@latest link
   ```

2. Trong Vercel Dashboard vào **Project → Settings → Environment Variables**, thêm `DATABASE_URL` bằng URL pooled của Neon. Gán cho **Preview** và **Production** tương ứng. Nếu bạn dùng branch Neon riêng cho Preview, hãy chạy bước 2 với đúng URL của branch đó. `DATABASE_URL_UNPOOLED` và các biến mật khẩu khởi tạo chỉ cần trên máy tính. [Biến môi trường Vercel](https://vercel.com/docs/environment-variables)
3. Nếu dùng khôi phục qua email, thêm ba biến ở bước 4 vào môi trường Vercel tương ứng. Có thể thêm `PH_CONTACT_ADDRESS`, `PH_CONTACT_PHONE`, `PH_CONTACT_EMAIL`, `PH_CONTACT_HOURS`, `PH_CONTACT_MAP` và đặt `PH_CONTACT_VERIFIED=1` sau khi xác minh thông tin cửa hàng.
4. Tạo bản Preview rồi chạy lại các bước kiểm thử thủ công bằng URL preview. Kiểm tra URL trang chủ và `/api/products` trên cùng tên miền.

   ```powershell
   npx.cmd vercel@latest
   ```

5. Triển khai chính thức sau khi kiểm tra.

   ```powershell
   npx.cmd vercel@latest --prod
   ```

Nếu dùng luồng GitHub sau này, hãy push khi bạn đã xác nhận, rồi vào **Add New → Project** trên Vercel để import repository, chọn thư mục gốc của PhoneHub và cấu hình cùng các biến trên.

## 6. Bật tài khoản trải nghiệm trên một bản demo riêng

1. Dùng **cơ sở dữ liệu Neon trống dành riêng cho demo**, trong project riêng hoặc với role SQL dành riêng không có quyền đọc hay ghi các bảng thật. Chọn URL pooled và direct của database demo. Branch tạo từ cơ sở dữ liệu thật có thể chứa bản sao dữ liệu gốc.
2. Trong `.env` của bản demo, đặt `PH_PUBLIC_DEMO=1`, URL pooled trong `PH_DEMO_DATABASE_URL` và URL direct trong `PH_DEMO_DATABASE_URL_UNPOOLED`. Đặt ba mật khẩu khác nhau, dài 12–128 ký tự, trong `PH_PUBLIC_DEMO_CUSTOMER_PASSWORD`, `PH_PUBLIC_DEMO_WAREHOUSE_PASSWORD` và `PH_PUBLIC_DEMO_ADMIN_PASSWORD`. Đây là mật khẩu công khai dành cho bản trải nghiệm và cần khác mật khẩu của các tài khoản thật.
3. Chạy `npm.cmd run db:init-demo`. Lệnh chỉ tạo dữ liệu giả lập trên cơ sở dữ liệu trống hoặc đồng bộ mật khẩu trên cơ sở dữ liệu đã được đánh dấu demo. Các tài khoản riêng có đuôi `@phonehub.demo.test`. Bản demo kiểm tra email, vai trò và mật khẩu với PostgreSQL trước khi hiển thị thẻ đăng nhập.
4. Tạo **project Vercel riêng** cho demo. Thêm `PH_PUBLIC_DEMO=1`, URL pooled `PH_DEMO_DATABASE_URL` và ba biến mật khẩu demo vào môi trường cần triển khai. Các URL direct và biến mật khẩu Admin thật chỉ cần ở nơi thiết lập tương ứng. Giữ `PH_PUBLIC_DEMO=0` hoặc để trống ở project chính.
5. Mở trang đăng nhập của bản demo và thử nút **Sao chép** và **Đăng nhập nhanh** cho cả ba vai trò. Quản trị viên và nhân viên kho trải nghiệm có quyền xem giới hạn. Bản demo chặn thay đổi quyền, ghi dữ liệu quản trị và truy cập hộp thư hỗ trợ/liên hệ của Admin. Admin chỉ được đọc đơn hàng và tài khoản mẫu tạo lúc khởi tạo.

Nếu lưu cấu hình demo trong `.env.demo.local` để giữ riêng với `.env` của trang chính, dùng `node --env-file=.env.demo.local database-setup.js init-demo` để khởi tạo và `node --env-file=.env.demo.local start.js` để chạy bản demo cục bộ.

Để hiển thị ba tài khoản trên website chính, đặt `PH_MAIN_DEMO_ACCOUNTS=1` cùng URL pooled demo và ba biến mật khẩu demo trên project Vercel chính. Giữ `DATABASE_URL` của dữ liệu thật và để `PH_PUBLIC_DEMO=0` hoặc không khai báo. Đăng nhập bằng tài khoản demo sẽ chuyển sang cơ sở dữ liệu demo ngay trên cùng tên miền. Phiên đăng nhập và giỏ hàng được lưu riêng theo môi trường. Đăng xuất để quay lại cửa hàng chính.

## 7. Chatbot Tư vấn AI

Chatbot đọc sản phẩm, giá, tồn kho và ưu đãi từ Neon của phiên hiện tại. Lịch sử được lưu trong trình duyệt, tách giữa bản chính, bản demo và tài khoản. Người dùng có thể xóa lịch sử ngay trong cửa sổ tư vấn.

- Với PostgreSQL đã tồn tại, chạy `npm.cmd run db:migrate-advisor` trước khi triển khai. Lệnh chuẩn bị bảng đếm lượt trên các cơ sở dữ liệu chính và demo đã cấu hình, đồng thời kiểm tra đúng môi trường trước khi cập nhật.
- Để bật AI, thêm `OPENAI_API_KEY` vào biến môi trường server, hoặc Vercel Production. `OPENAI_MODEL` mặc định là `gpt-4.1-mini`. Khi bật AI, backend gửi câu hỏi, tối đa ba câu hỏi gần đây và thông tin sản phẩm công khai tới OpenAI với `store: false`. API key chỉ được dùng ở backend. [OpenAI API Quickstart](https://developers.openai.com/api/docs/quickstart)
- Khi thiếu key, AI tạm lỗi hoặc chạm hạn mức AI, chatbot ghi rõ và tư vấn theo danh mục. Mỗi IP có tối đa 15 lượt trong một khoảng 10 phút; mỗi cơ sở dữ liệu có tối đa 120 lượt gọi AI trong một khoảng một giờ.

## Cấu trúc

- `server.js` cung cấp Express app cho Vercel. `start.js` chạy máy chủ cục bộ.
- `db.js`, `schema.sql` và `database-setup.js` phụ trách kết nối, giao dịch, khởi tạo và nhập dữ liệu.
- `advanced.js` cung cấp các luồng mở rộng. `seed.js` và `demo-data.js` tạo dữ liệu mẫu.
- `public/` chứa giao diện và tài sản hiện có. Xem [tình trạng ảnh](TINH_TRANG_ANH.md) và trang `/photo-check.html`. Dùng `npm run images:local` để lập chỉ mục ảnh đã có hoặc `npm run images` để thử nguồn ảnh tham chiếu.

Chuyển khoản, trả góp, định giá thu đổi và vận chuyển vẫn dùng luồng mô phỏng của PhoneHub. Giá và thông số danh mục là dữ liệu mẫu.
