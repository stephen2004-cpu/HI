# Flashcard và lịch ôn

Mỗi lần đánh giá chạy thuật toán SuperMemo SM‑2. Tham khảo [mô tả SM‑2](https://www.supermemo.com/en/archives1990-2015/english/ol/sm2).

- Chưa nhớ, Khó, Nhớ, Rất nhớ được quy thành điểm 1, 3, 4, 5 tương ứng.
- Hệ số dễ ban đầu là 2,5. Sau mỗi lần chấm, hệ số mới là `EF + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)`, tối thiểu 1,3.
- Với điểm dưới 3, chuỗi thành công về 0 và thẻ đến hạn sau 1 ngày. Hai lần thành công đầu cách lần lượt 1 và 6 ngày. Từ lần thứ ba, khoảng trước nhân hệ số dễ trước khi chấm rồi làm tròn lên.
- Ngày đến hạn là ngày theo lịch địa phương, lưu dạng YYYY-MM-DD. Thẻ mới và thẻ có ngày đến hạn bằng hoặc trước ngày hiện tại được đưa vào hàng ôn. Mỗi thẻ được chấm một lần trong mỗi lượt.

Deck, thẻ, lịch và lịch sử nằm trong `planner.preferences.flashcards` thuộc tài liệu Workspace hiện có. Tài khoản dùng đồng bộ và xử lý xung đột của Workspace. Ảnh được thu nhỏ trước khi lưu và có ngân sách 650.000 ký tự dữ liệu để hạn chế ảnh hưởng dung lượng lưu trữ chung. Life Map lưu liên kết Deck trên cùng trình duyệt như các nút Life Map khác.
