import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE_URL = "http://127.0.0.1:8000"


def get_json(path: str) -> list[dict]:
    with urllib.request.urlopen(f"{BASE_URL}{path}", timeout=5) as resp:
        return json.loads(resp.read().decode("utf-8"))


def post_json(path: str, payload: dict) -> dict:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


def post_form(path: str, fields: dict[str, str]) -> dict:
    data = urllib.parse.urlencode(fields).encode("utf-8")
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_existing_titles() -> dict[str, set[str]]:
    existing: dict[str, set[str]] = {}
    for part in ("w_email", "w_essay"):
        items = get_json(f"/api/writing/items?part={part}")
        existing[part] = {i["title"].strip().lower() for i in items}
    for part in ("s_read_aloud", "s_respond_questions", "s_respond_info", "s_opinion"):
        items = get_json(f"/api/speaking/items?part={part}")
        existing[part] = {i["title"].strip().lower() for i in items}
    return existing


def main():
    if len(sys.argv) < 2:
        print("Cách dùng: python seed_prompts.py <file_du_lieu.json>")
        sys.exit(1)

    seed_path = Path(sys.argv[1])
    if not seed_path.is_file():
        print(f"Không tìm thấy file: {seed_path}")
        sys.exit(1)

    try:
        existing = fetch_existing_titles()
    except Exception as exc:
        print(f"Không kết nối được {BASE_URL}. Hãy mở minilish-standalone.exe trước!\nChi tiết: {exc}")
        sys.exit(1)

    data = json.loads(seed_path.read_text(encoding="utf-8"))
    added, skipped, failed = 0, 0, 0

    # 1. Writing Q6-7 (Email)
    for item in data.get("emails", []):
        key = item["title"].strip().lower()
        if key in existing["w_email"]:
            skipped += 1
            continue
        try:
            post_json("/api/writing/email", item)
            existing["w_email"].add(key)
            added += 1
            print(f"[+ Email] {item['title']}")
        except urllib.error.HTTPError as e:
            failed += 1
            print(f"[! Lỗi Email] {item['title']}: {e.read().decode('utf-8', 'ignore')}")

    # 2. Writing Q8 (Essay)
    for item in data.get("essays", []):
        key = item["title"].strip().lower()
        if key in existing["w_essay"]:
            skipped += 1
            continue
        try:
            post_json("/api/writing/essay", item)
            existing["w_essay"].add(key)
            added += 1
            print(f"[+ Essay] {item['title']}")
        except urllib.error.HTTPError as e:
            failed += 1
            print(f"[! Lỗi Essay] {item['title']}: {e.read().decode('utf-8', 'ignore')}")

    # 3. Speaking (Pure Text: Q1-2, Q5-7, Q8-10 text, Q11)
    for item in data.get("speaking", []):
        part = item["part"]
        key = item["title"].strip().lower()
        if part not in existing:
            failed += 1
            print(f"[! Bỏ qua] Part không hợp lệ: {part}")
            continue
        if key in existing[part]:
            skipped += 1
            continue
        try:
            post_form(
                "/api/speaking/items",
                {
                    "part": part,
                    "title": item["title"],
                    "content_json": json.dumps(item["content"], ensure_ascii=False),
                },
            )
            existing[part].add(key)
            added += 1
            print(f"[+ {part}] {item['title']}")
        except urllib.error.HTTPError as e:
            failed += 1
            print(f"[! Lỗi {part}] {item['title']}: {e.read().decode('utf-8', 'ignore')}")

    print(f"\nHoàn tất: Đã thêm {added} đề | Bỏ qua (trùng) {skipped} | Lỗi {failed}")


if __name__ == "__main__":
    main()