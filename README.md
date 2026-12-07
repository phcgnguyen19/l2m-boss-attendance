# L2M Boss Attendance — Chấm Công Boss Lineage2M (v2.6.0)

Công cụ tự động hóa chấm công Boss Lineage2M (~120 boss/ngày) ghi thẳng vào **Google Sheets** của Clan — chạy thuần trên trình duyệt (Web App / PWA / Chrome Side Panel), **không bao giờ đụng vào game client hay bộ nhớ game**.

---

## Tính năng nổi bật

- **1. Tạo dãy boss hàng loạt (`1. Tạo dãy`):** Dán/chọn 20+ ảnh *Lịch sử hạ Boss*, tự chia lô 4 ảnh & ghép đúng thứ tự thời gian, tự nhận **icon tím Boss Xâm Lược** (thêm `XL` + tô nền cam nhạt `#fce5cd`), tự gắn `x2`/`x4` khung giờ đêm và tự bỏ qua cột đã tồn tại trên Sheet.
- **Quét vật phẩm rơi thuần Canvas (0% AI đoán mò):** So khớp điểm ảnh trực tiếp với 7 món cố định (`Hồn đỏ`, `Hồn tím`, `Mảnh CT Huyền Thoại`, `Mực Tinh Thể Mana`, `CT Sử Thi`, `Mực Đỏ`, `Mực Tím`) + đo màu nền phát sáng Đỏ/Tím → loại sạch đồ rác (`CT Hiếm`, `Đá Thanh Tẩy`, phụ kiện lục…).
- **2. Chấm công siêu tốc (`2. Chấm`):** Dán ảnh *Người tham gia* (`Ctrl+V`, hỗ trợ dán nối tiếp trang 1, 2, 3), đối soát trực tiếp **`AI đọc X dòng = Khớp Y + Chưa khớp Z`**, **từ điển tự học tên khó vĩnh viễn**, hỗ trợ **Malruk `>500k`**, **điểm riêng Top 5** (64 boss gồm cả Veora & 7 boss TOI), bấm **`Ctrl+↵`** ghi điểm & tự nhảy sang cột kế tiếp.
- **3. Tiến độ & Tổng kết cuối ngày (`Tiến độ`):** Theo dõi % hoàn thành, nút **`🧮 Tổng kết ngày`** tự tạo cột **`TỔNG ĐIỂM`** (công thức `=SUM` toàn bảng cho Mem thường, `=SUM` riêng cột Top 5 cho Top 5, dòng 3 dạng `123(13)`).
- **4. Tùy chỉnh hoàn toàn cho từng Clan (`Cài đặt`):** Chỉnh khung giờ đêm, điểm đồ rơi, điểm 64 boss, màu/in đậm chữ, đánh dấu Boss Top 5 (chữ `top` / viền đỏ / tô nền), Xuất/Nhập JSON chia sẻ nhanh.

---

## 3 cách sử dụng (tất cả đều miễn phí 100%)

### Cách 1: Dùng thẳng Web App / Cài thành Desktop App (PWA) — *Không cần cài Extension!*
1. Mở đường link **GitHub Pages** của dự án: https://phcgnguyen19.github.io/l2m-boss-attendance/
2. Có thể dùng ngay trên trình duyệt, hoặc bấm biểu tượng **Cài đặt ứng dụng (Install App)** ở góc phải thanh địa chỉ Chrome/Edge để tạo icon ngoài Desktop Windows (mở như phần mềm riêng, 0% cảnh báo virus).
3. Luôn tự động cập nhật bản mới nhất khi có bản phát hành trên GitHub.

### Cách 2: Cài **Launcher vỏ mỏng** (mở dính liền bên phải Google Sheets — cài 1 lần duy nhất!)
1. Tải `l2m-launcher-v1.0.zip` (chỉ **8.5 KB**) và giải nén.
2. Mở `chrome://extensions` → bật **Developer mode** → bấm **Load unpacked** → chọn thư mục vừa giải nén.
3. Mở Extension → dán link GitHub Pages của bạn **1 lần duy nhất** → từ đó về sau thanh bên Side Panel tự cập nhật mỗi khi GitHub có bản mới, không bao giờ phải tải lại `.zip`.

### Cách 3: Cài bản Extension đầy đủ ngoại tuyến (`extension/`)
Tải `l2m-boss-attendance-v2.6.0.zip` → giải nén → `chrome://extensions` → **Load unpacked**.

---

## Thiết lập Google Sheets (chỉ làm 1 lần cho mỗi file Sheet)

1. Mở công cụ → bấm **`📋 Copy mã Code.gs`** (từ màn hình Thiết lập lần đầu hoặc tab **Cài đặt**).
2. Mở Google Sheets chấm công của bạn → **Tiện ích mở rộng (Extensions) → Apps Script** → dán đè code → **Lưu (`Ctrl+S`)**.
3. Chọn hàm **`capQuyen`** → bấm **Chạy (Run)** để cấp quyền (`@OnlyCurrentDoc` — chỉ đọc/ghi đúng file hiện tại).
4. Bấm **Triển khai (Deploy) → Triển khai mới (New deployment)** → chọn **Ứng dụng web (Web app)**:
   - Thực thi dưới dạng: **Tôi (Me)**
   - Quyền truy cập: **Bất kỳ ai (Anyone)** *(có thể đặt thêm `SECRET_TOKEN` ở dòng 11 để khóa mật khẩu)*
5. Copy đường link `https://script.google.com/macros/s/.../exec` + lấy Gemini API Key miễn phí tại `https://aistudio.google.com/apikey` dán vào công cụ là xong!

---

## Cấu trúc thư mục dự án

```text
l2m-boss-attendance/
├── docs/                  # Web App + PWA (bật GitHub Pages trỏ vào thư mục /docs)
├── launcher-extension/    # Extension Launcher vỏ mỏng (cài 1 lần, tự cập nhật từ GitHub Pages)
├── extension/             # Chrome Extension bản đầy đủ (Manifest V3)
├── apps-script/Code.gs    # Backend Google Apps Script (v1.6)
└── sync-web.ps1           # Script đồng bộ extension/ -> docs/ và đóng gói ZIP
```

## Bản quyền
Phát hành theo giấy phép **MIT** — xem [LICENSE](LICENSE).
