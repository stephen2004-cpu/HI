# Đồng bộ Life Map theo tài khoản

Life Map đồng bộ các tab, nút, ghi chú, đường nối, vị trí, kích thước và ảnh qua dữ liệu tài khoản Supabase hiện có. Mở Life Map trong cùng tài khoản trên thiết bị khác để xem bản đã đồng bộ. Mỗi trình duyệt giữ tab đang mở và lịch sử hoàn tác của các chỉnh sửa mới trên thiết bị đó. Chế độ khách lưu ở trình duyệt.

Ảnh nhỏ dùng bản gốc phù hợp. Ảnh lớn dùng bản xem đã nén để đồng bộ. Bản gốc đã đính kèm còn trong trình duyệt nguồn. Dữ liệu đồng bộ Life Map có ngân sách khoảng 1,3 MB mỗi tài khoản để nằm trong dung lượng bộ nhớ dùng chung của Workspace. Khi vượt giới hạn, app báo lỗi trước khi ghi thay đổi làm vượt giới hạn. Nội dung đã lưu được giữ. Các thay đổi đồng thời dùng cách xử lý xung đột Workspace hiện có.

## Chuyển bản đồ từ một địa chỉ Preview cũ

1. Mở đúng đường dẫn Preview cũ trong hồ sơ Chrome từng dùng. Đăng nhập cùng tài khoản và mở Life Map. Kiểm tra bạn thấy tab cần lấy.
2. Nếu thanh tab có **Xuất bản đồ**, bấm nút đó. Với bản cũ hơn, mở **Chrome DevTools → Sources → Snippets**, tạo snippet và dán nội dung [tệp xuất Life Map](life-map-export-legacy.js) rồi bấm **Run** trong Snippets. Đoạn mã chỉ đọc kho Life Map trên trang đang mở và tải tệp JSON về máy.
3. Mở Preview mới, đăng nhập rồi vào **Life Map → Nhập bản đồ** ở hàng tab dưới cùng. Chọn tệp JSON. Bản đồ trùng ID có thay đổi được nhập thành tab riêng với hậu tố **(bản nhập)**.
4. Chờ thanh tài khoản báo **Đã đồng bộ**, sau đó mở cùng tài khoản trên thiết bị thứ hai.

Nếu mở bản mới tại đúng địa chỉ đã chứa dữ liệu tài khoản cũ, app tự đưa các bản đồ trên thiết bị vào luồng đồng bộ lần đầu. Khi đã có bản đồ trùng ID trên tài khoản, bản cục bộ được giữ thành một tab riêng. Các địa chỉ Preview khác giữ kho dữ liệu gốc riêng.
