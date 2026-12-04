# L2M Boss Attendance (v2.5.0)

Chrome Extension (Side Panel) hỗ trợ **chấm công hạ Boss Lineage2M trực tiếp vào Google Sheets** — tối ưu tốc độ cho quy trình **100–120+ boss/ngày**, hoàn toàn miễn phí và **không can thiệp vào client game**.

---

## Tính năng nổi bật

- **Giao diện Minimalism+ (Sáng / Tối):** Đổi tức thì giữa **Crisp Light** (hòa làm một khi đặt cạnh Google Sheets) và **Linear Dark** (dịu mắt ca đêm 2h–6h).
- **Tab `1. Tạo dãy` — Dựng hàng loạt cột Boss từ ảnh Lịch sử hạ Boss:**
  - Dán (`Ctrl+V`), kéo thả hoặc chọn 1 lúc 20+ ảnh màn hình Lịch sử Boss trong game.
  - Tự chia lô 4 ảnh/lần, ghép chuỗi chuẩn từ **dưới lên trên** (kể cả khi nhiều boss trùng cùng 1 phút trải qua 2 ảnh liên tiếp).
  - Tự nhận diện **vật phẩm rơi** (`Hồn đỏ`, `Hồn tím`, `Đồ đỏ`, `Đồ tím`, `Mảnh CT / Mực Mana`), tự gắn `x2`/`x4` khung giờ đêm, và tự bỏ qua cột đã tồn tại trên Sheet.
- **Tab `2. Chấm` — Chấm công siêu tốc theo hàng đợi cột có sẵn:**
  - Tự nạp từng cột boss chưa chấm trên Sheet, chỉ cần **`Win + Shift + S` → `Ctrl + V` → `Ctrl + Enter`** là ghi thẳng điểm vào đúng cột đó rồi tự nhảy sang boss kế tiếp.
  - Hỗ trợ dán nhiều ảnh cùng lúc hoặc dán liên tiếp trang 1, trang 2 khi danh sách 15–20 người phải cuộn; tự khớp mờ tên nhân vật kể cả biệt danh trong ngoặc (VD `BeelzeR0TH (CucVanKi)`) và lỗi font `0/O`, `1/l/I`.
  - **Tự động tính đủ các luật điểm:** khung giờ đêm (`x4` boss nhỏ / `x2` boss lớn), chế độ Xâm Lược (`Cơ bản` ↔ `XL Địch`), 5 loại vật phẩm rơi 1-click, luật riêng **Top 5**, và tự đọc bảng sát thương **`MALRUK > 500,000 damage`** để tự bật `500k` (x2 điểm cơ bản).
- **Tab `Tiến độ` — Kiểm tra Đã chấm / Chưa chấm:**
  - Tự quét lại trực tiếp Google Sheets (nhận diện cả các con boss ít người bạn tự gõ tay trực tiếp trên Sheet), lọc nhanh `Chưa` / `Xong` / `Tất cả`, sửa hoặc xóa điểm từng cột.
- **Tùy biến cho mọi Clan & Chia sẻ cấu hình (`JSON`):**
  - Màn hình hướng dẫn thiết lập 3 bước ngay lần đầu mở kèm nút **Copy mã `Code.gs` 1-click** nhúng sẵn.
  - Tự chỉnh khung giờ đêm, điểm 5 loại đồ rơi, tên cột rút gọn (`4F`, `Đầm`, `6A`, `Gương`...), bảng điểm 57 boss, rồi **Xuất / Nhập file JSON** chia sẻ cho các officer khác trong 1 click.

---

## An toàn & Bảo mật

- **Không can thiệp game:** Extension chỉ chạy trên trình duyệt Chrome và đọc ảnh chụp màn hình do bạn tự dán — không đọc bộ nhớ, không hook tiến trình Lineage2M.
- **Không có máy chủ trung gian:** Mọi dữ liệu chỉ đi trực tiếp giữa trình duyệt của bạn với file Google Sheets của chính bạn (và Google Gemini API bằng API Key của chính bạn nếu bật OCR).
- **Không lưu thông tin cá nhân trong mã nguồn:** Web App URL và Gemini API Key được lưu cục bộ trên máy bạn bằng `chrome.storage.local` và tự động bị loại trừ khi xuất file cấu hình JSON.

---

## Hướng dẫn cài đặt (3 phút)

### Bước 1: Tải Extension
- Vào mục **Releases** bên phải repo này → tải file **`l2m-boss-attendance-v2.5.0.zip`** → giải nén vào 1 thư mục cố định trên máy (VD: `D:\L2M-Boss-Attendance`).

### Bước 2: Cài vào Chrome / Edge
1. Mở trình duyệt, truy cập `chrome://extensions` *(hoặc `edge://extensions`)*.
2. Bật công tắc **Chế độ dành cho nhà phát triển (Developer mode)** ở góc trên bên phải.
3. Bấm **Tải tiện ích đã giải nén (Load unpacked)** → chọn thư mục vừa giải nén *(thư mục có chứa file `manifest.json`)*.
4. Ghim biểu tượng **L2** lên thanh công cụ và bấm vào để mở Side Panel.

### Bước 3: Kết nối Google Sheets (theo màn hình 3 bước trong Extension)
1. Bấm nút **Copy mã Code.gs (1 click)** ngay trên màn hình chào mừng của Extension.
2. Mở Google Sheets chấm công của bạn → **Tiện ích mở rộng (Extensions) → Apps Script** → đổi tên dự án (VD: `L2M Boss Attendance`) → dán đè code và bấm **Ctrl + S**.
3. Chọn hàm **`capQuyen`** trên thanh công cụ → bấm **Run** để cấp quyền *(chỉ xin quyền duy nhất file Sheet hiện tại nhờ `@OnlyCurrentDoc`)*.
4. Bấm **Triển khai (Deploy) → Tùy chọn triển khai mới → Ứng dụng web (Web app)** → *Execute as: Me*, *Who has access: Anyone* → copy **Web App URL**.
5. Dán **Web App URL** vào Extension → bấm **Kết nối & Bắt đầu chấm công**.
6. *(Tùy chọn để dùng quét ảnh `Ctrl+V`)*: Lấy **Gemini API Key** miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey) và dán vào mục **Cài đặt**.

---

## Cấu trúc mã nguồn

```text
l2m-boss-attendance/
├── extension/                 # Mã nguồn Chrome Extension (Manifest V3)
│   ├── manifest.json
│   ├── background.js
│   ├── sidepanel.html / .css / .js
│   ├── data/
│   │   ├── bosses.js                 # Danh mục 57 boss mặc định
│   │   ├── drop-reference.png        # Ảnh mẫu đối chiếu 5 loại vật phẩm rơi
│   │   └── apps-script-template.js   # Mã Code.gs nhúng sẵn cho nút Copy 1-click
│   └── utils/
│       ├── scoring.js                # Bộ tính điểm & phân tích dòng Boss drop
│       ├── fuzzy.js                  # Khớp mờ tên nhân vật & biệt danh
│       └── ocr.js                    # Gemini Vision OCR (người chạm, Malruk >500k, lịch sử boss)
├── apps-script/
│   └── Code.gs                # Google Apps Script kết nối Google Sheets
├── LICENSE
└── README.md
```

---

## Giấy phép

Phát hành theo giấy phép [MIT](LICENSE).
