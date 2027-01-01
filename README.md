# minilish — TOEIC Writing & Speaking Practice Studio

Ứng dụng luyện thi **TOEIC Writing (Q1–8)** và **TOEIC Speaking (Q1–11)** chạy hoàn toàn nội bộ (local-first), tích hợp chấm điểm tự động đa phương thức (văn bản, hình ảnh, âm thanh) bằng **Gemini API**.

## Tính năng chính

### TOEIC Writing (Q1–8)

- **Q1–5 · Write a sentence based on a picture (thang 0–3):**
  - Tạo đề hàng loạt (chọn nhiều ảnh hoặc dán trực tiếp bằng `Ctrl + V`), tự tách 2 từ khóa nếu tên file có dạng `keyword1_keyword2.jpg`.
  - **Drill Mode:** Bốc ngẫu nhiên 1 câu, đếm ngược 90 giây, tự lưu nháp `localStorage`.
  - **Exam Mode:** Thi thử bộ 5 câu ngẫu nhiên trong **8 phút**, rà soát qua lại trước khi nộp chấm toàn bộ.
- **Q6–7 · Respond to a written request — Email (thang 0–4):**
  - Giao diện 2 cột gồm Email gốc + checklist `Directions` để tự đánh dấu từng ý đã trả lời.
  - Bộ đếm **10 phút**, tự động lưu nháp, chấm chi tiết mức độ hoàn thành yêu cầu, ngữ pháp/giọng văn, bố cục và gợi ý email mẫu đạt 4/4.
- **Q8 · Write an opinion essay (thang 0–5):**
  - Bộ đếm **30 phút** kèm bộ đếm từ thời gian thực (mục tiêu ≥ 300 từ), tự động lưu nháp.
  - Chấm chi tiết luận điểm & dẫn chứng, bố cục, ngữ pháp/từ vựng và bài luận mẫu tham khảo.

### TOEIC Speaking (Q1–11)

- Hỗ trợ đầy đủ **5 dạng bài chuẩn ETS**:
  - **Q1–2:** Read a Text Aloud (Prep 45s / Speak 45s, thang 0–3)
  - **Q3–4:** Describe a Picture (Prep 45s / Speak 30s, thang 0–3, hỗ trợ dán ảnh `Ctrl + V`)
  - **Q5–7:** Respond to Questions (Prep 3s / Speak 15–30s, thang 0–3)
  - **Q8–10:** Respond Using Information Provided (Prep 45s / Speak 15–30s, thang 0–3, hỗ trợ bảng text hoặc ảnh)
  - **Q11:** Express an Opinion (Prep 45s / Speak 60s, thang 0–5)
- **Thu âm trực tiếp trên trình duyệt (`MediaRecorder`):** Mô phỏng đếm ngược chuẩn bị → tiếng beep → tự bật ghi âm, cho nghe lại trước khi nộp.
- **Chấm trực tiếp file âm thanh qua Gemini:** Trả về bản **Transcript** thực tế, nhận xét **Phát âm / Trọng âm / Ngữ điệu**, **Ngữ pháp & Từ vựng**, **Nội dung & Độ trôi chảy**, câu trả lời mẫu và lưu lại audio để nghe lại trong lịch sử.

### Kiến trúc gọn nhẹ (Local-first)

- 1 server duy nhất: FastAPI phục vụ trực tiếp bản build React (`frontend/dist`), toàn bộ dữ liệu lưu cục bộ bằng SQLite (`minilish.db`) và thư mục `uploads/`.
- Hỗ trợ đóng gói thành file `.exe` độc lập (`standalone_launcher.pyw`) để mở và tắt nhanh bằng 1 click trên Windows.

## Công nghệ sử dụng

- **Backend:** Python, FastAPI, SQLAlchemy, SQLite, Google GenAI SDK (`gemini-3.5-flash-lite`)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Web `MediaRecorder` API
- **Tooling & Packaging:** `uv`, `tkinter`, PyInstaller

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

- **Cách 2 (Windows Launcher):** Double-click `launcher.pyw`.

- **Cách 3 (Biên dịch file `.exe` độc lập):**
  Đảm bảo đã chạy `npm run build` trong `frontend/`, sau đó đứng tại thư mục `backend/` chạy:

  ```bash
  cd backend
  uv run --with pyinstaller pyinstaller --noconfirm --clean --onefile --noconsole --name minilish-standalone --paths . --add-data "../frontend/dist;frontend/dist" --hidden-import uvicorn.logging --hidden-import uvicorn.loops.auto --hidden-import uvicorn.protocols.http.auto --hidden-import uvicorn.lifespan.on ../standalone_launcher.pyw
  ```

  File thành phẩm nằm tại `backend/dist/minilish-standalone.exe`. Khi chạy, `minilish.db` và thư mục `uploads/` sẽ được đọc/ghi ngay tại thư mục chứa file `.exe`.

### 4. Cấu hình API Key

Mở giao diện web, nhập **Gemini API Key** vào thanh điều hướng phía trên (key được lưu trực tiếp trong `localStorage` của trình duyệt).
