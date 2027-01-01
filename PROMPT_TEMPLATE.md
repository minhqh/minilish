# Hướng dẫn tạo & nạp đề hàng loạt cho minilish (Thuần Text)

Tài liệu này chứa **Master Prompt** chuẩn schema để tự sinh đề mới (hoặc bóc tách đề từ file PDF/ảnh chụp ETS) và nạp hàng loạt vào cơ sở dữ liệu `minilish.db` qua `seed_prompts.py`.

Áp dụng cho 6 dạng đề thuần text:

- **Writing:** Q6–7 (`emails`), Q8 (`essays`)
- **Speaking:** Q1–2 (`s_read_aloud`), Q5–7 (`s_respond_questions`), Q8–10 (`s_respond_info`), Q11 (`s_opinion`)

---

## Quy trình 3 bước

1. Copy **Master Prompt** bên dưới, chỉnh lại mục **Cấu hình yêu cầu** (tiền tố tên đề, chủ đề, số lượng từng phần) rồi gửi cho Gemini / AI.
2. Lưu JSON trả về thành file (ví dụ: `pack_02.json`) cùng thư mục với `seed_prompts.py`.
3. Mở `minilish-standalone.exe` (chờ báo `● Sẵn sàng tại http://127.0.0.1:8000`), sau đó chạy lệnh:

```bash
python seed_prompts.py pack_02.json
```

> Script tự động bỏ qua các đề bị trùng `title`, nên bạn có thể chạy lại nhiều lần mà không lo nhân đôi dữ liệu. F5 lại trình duyệt sau khi chạy xong để thấy đề mới.

---

## Master Prompt (Copy & sửa phần Cấu hình)

```text
Bạn là chuyên gia biên soạn đề thi TOEIC Writing & Speaking chuẩn ETS.
Hãy sinh bộ đề thuần text theo ĐÚNG cấu trúc JSON quy định bên dưới.

=== 1. CẤU HÌNH YÊU CẦU (CHỈ SỬA PHẦN NÀY) ===
- Tiền tố tên đề (tránh trùng lặp trong DB): Pack 02
- Chủ đề trọng tâm (ghi "Ngẫu nhiên chuẩn công sở/đời sống" nếu không giới hạn): Ngẫu nhiên chuẩn công sở/đời sống
- Ghi chú độ khó / bẫy đề: Chuẩn ETS; với Q8-10 hãy cài ít nhất 1 chi tiết bẫy (hủy lịch, đổi giờ, hoặc yêu cầu đăng ký trước)

- Số lượng đề cần sinh (điền 0 cho phần không cần):
  * Writing Q6-7 (emails): 0
  * Writing Q8 (essays): 0
  * Speaking Q1-2 (s_read_aloud): 0
  * Speaking Q5-7 (s_respond_questions): 0
  * Speaking Q8-10 (s_respond_info): 0
  * Speaking Q11 (s_opinion): 0

=== 2. QUY TẮC BẮT BUỘC ===
1. Chỉ trả về DUY NHẤT một JSON object hợp lệ (không thêm lời giải thích ngoài JSON).
2. Luôn giữ đủ 3 key gốc: "emails", "essays", "speaking". Phần nào số lượng = 0 thì để mảng rỗng [].
3. Mọi "title" phải bắt đầu bằng [Tiền tố tên đề] + số thứ tự + mã câu (VD: "Pack 02 - Q6 Hotel Booking") và không được trùng nhau.
4. Dùng "\n" cho ký tự xuống dòng bên trong chuỗi JSON, tuyệt đối không để lỗi escape dấu ngoặc kép.
5. Quy chuẩn thời gian Speaking:
   - s_read_aloud: prep_seconds = 45, speak_seconds = 45 (đoạn văn 70–95 từ, tự nhiên như thông báo/quảng cáo/hướng dẫn).
   - s_respond_questions: prep_seconds = 3; Q5 và Q6 đặt speak_seconds = 15, Q7 đặt speak_seconds = 30. Nếu sinh từ 3 câu trở lên, gom theo từng bộ 3 câu (Q5, Q6, Q7) dùng chung 1 "scenario".
   - s_respond_info: prep_seconds = 45; Q8 và Q9 đặt speak_seconds = 15, Q10 đặt speak_seconds = 30. Nếu sinh từ 3 câu trở lên, gom theo từng bộ 3 câu (Q8, Q9, Q10) dùng chung 1 bảng "info_text".
   - s_opinion: prep_seconds = 45, speak_seconds = 60.

=== 3. SCHEMA JSON CHUẨN ===
{
  "emails": [
    {
      "title": "Pack 02 - Q6 ...",
      "sender": "name@company.com",
      "subject": "...",
      "email_body": "Dear ...,\n\n...\n\nBest regards,\n...",
      "directions": [
        "Yêu cầu 1 (VD: Ask TWO questions about...)",
        "Yêu cầu 2 (VD: Make ONE request...)"
      ]
    }
  ],
  "essays": [
    {
      "title": "Pack 02 - Q8 ...",
      "category": "Work & Career | Education | Technology | Business & Society | Lifestyle",
      "topic_prompt": "..."
    }
  ],
  "speaking": [
    {
      "part": "s_read_aloud",
      "title": "Pack 02 - Q1 ...",
      "content": {
        "text": "...",
        "prep_seconds": 45,
        "speak_seconds": 45
      }
    },
    {
      "part": "s_respond_questions",
      "title": "Pack 02 - Set 1 Q5 ...",
      "content": {
        "scenario": "...",
        "question": "...",
        "prep_seconds": 3,
        "speak_seconds": 15
      }
    },
    {
      "part": "s_respond_info",
      "title": "Pack 02 - Info 1 Q8 ...",
      "content": {
        "info_text": "TIÊU ĐỀ BẢNG\nNgày/Địa điểm...\n09:00 AM - ...",
        "question": "...",
        "prep_seconds": 45,
        "speak_seconds": 15
      }
    },
    {
      "part": "s_opinion",
      "title": "Pack 02 - Q11 ...",
      "content": {
        "topic_prompt": "...",
        "prep_seconds": 45,
        "speak_seconds": 60
      }
    }
  ]
}
```

---

## Mẹo dùng nhanh

- **Bóc đề từ file PDF / ảnh chụp ETS:** Đính kèm file PDF hoặc ảnh trang đề cùng với Master Prompt ở trên, đổi câu mở đầu thành *"Hãy trích xuất các đề từ tài liệu đính kèm theo đúng cấu trúc JSON bên dưới"*.
- **Cày chuyên sâu 1 kỹ năng:** Đặt số lượng các phần khác về `0`, chỉ điền số câu cho phần muốn tập trung (VD: `emails: 5`, `s_respond_info: 6`) và đổi `Tiền tố tên đề` theo chủ đề (VD: `Drill_Email_01`) để dễ phân biệt trong danh sách.
