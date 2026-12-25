# minilish — English Writing (Questions 1–5) Practice Studio

Ứng dụng luyện thi **English Writing Part 1 (Questions 1–5: Write a sentence based on a picture)** chạy hoàn toàn nội bộ (local-first), tích hợp chấm điểm tự động bằng **Gemini Multimodal API**.

## Tính năng chính

- **Tạo đề hàng loạt (Batch Upload & Clipboard Paste):** Chọn nhiều ảnh cùng lúc hoặc dán trực tiếp ảnh chụp màn hình bằng `Ctrl + V`. Tự động nhận diện từ khóa nếu đặt tên file theo dạng `keyword1_keyword2.jpg`.
- **Hai chế độ luyện tập:**
  - **Luyện từng câu (Drill Mode):** Bốc ngẫu nhiên 1 câu, hỗ trợ đếm ngược 90 giây/câu, tự động lưu nháp vào `localStorage` và theo dõi lịch sử sửa bài.
  - **Thi thử 5 câu (Exam Mode):** Mô phỏng áp lực phòng thi thật với bộ 5 câu ngẫu nhiên trong **8 phút**, cho phép chuyển qua lại để rà soát trước khi nộp chấm một thể.
- **Chấm điểm chuẩn rubric TOEIC (thang 0–3):** Đánh giá chi tiết ngữ pháp, từ loại của 2 từ khóa bắt buộc, độ khớp nội dung ảnh và gợi ý 2–3 câu mẫu đạt điểm tối đa.
- **Kiến trúc gọn nhẹ 1 server:** FastAPI phục vụ trực tiếp bản build của React (`frontend/dist`), dữ liệu lưu cục bộ bằng SQLite và `localStorage`. Đi kèm **Windows Desktop Launcher (`launcher.pyw`)** để bật/tắt nhanh không cần mở terminal.

## Công nghệ sử dụng

- **Backend:** Python, FastAPI, SQLAlchemy, SQLite, Google GenAI SDK (`gemini-3.5-flash-lite`)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS
- **Tooling & Launcher:** `uv`, `tkinter`, PyInstaller

## Cài đặt & Chạy ứng dụng

### 1. Khởi tạo Backend

```bash
cd backend
uv sync
```

Tạo file `backend/.env`:

```env
DATABASE_URL=sqlite:///./minilish.db
UPLOAD_DIR=uploads
```

### 2. Build Frontend

```bash
cd frontend
npm install
npm run build
```

### 3. Khởi chạy

- **Cách 1 (Chạy qua terminal):**

  ```bash
  cd backend
  uv run uvicorn app.main:app --port 8000
  ```

  Sau đó truy cập `http://127.0.0.1:8000`.
- **Cách 2 (Windows Launcher):** Double-click file `launcher.pyw` (hoặc đóng gói thành `.exe`):

  ```bash
  uvx pyinstaller --onefile --noconsole --name minilish launcher.pyw
  ```

### 4. Cấu hình API Key

Mở giao diện web, nhập **Gemini API Key** của bạn vào thanh điều hướng phía trên (key được lưu trực tiếp trong `localStorage` của trình duyệt).
