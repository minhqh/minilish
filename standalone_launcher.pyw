import os
import sys
import threading
import time
import tkinter as tk
import urllib.request
import webbrowser
from pathlib import Path

# Đặt thư mục làm việc về đúng nơi chứa file .exe để minilish.db và uploads/ được lưu bền vững
if getattr(sys, "frozen", False):
    EXE_DIR = Path(sys.executable).resolve().parent
else:
    EXE_DIR = Path(__file__).resolve().parent
    sys.path.insert(0, str(EXE_DIR / "backend"))

os.chdir(EXE_DIR)

import uvicorn  # noqa: E402
from app.main import app  # noqa: E402

APP_URL = "http://127.0.0.1:8000"


def is_server_ready(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=1) as resp:
            return resp.status < 500
    except Exception:
        return False


class StandaloneLauncher:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.root.title("minilish · Portable")
        self.root.geometry("350x185")
        self.root.resizable(False, False)
        self.root.configure(bg="#f8fafc")

        self.server: uvicorn.Server | None = None
        self.browser_opened = False

        tk.Label(
            root,
            text="minilish · TOEIC Writing Studio",
            font=("Segoe UI", 12, "bold"),
            bg="#f8fafc",
            fg="#1e293b",
        ).pack(pady=(16, 8))

        self.status_label = tk.Label(
            root,
            text="● Đang khởi tạo ứng dụng...",
            font=("Segoe UI", 9),
            bg="#f8fafc",
            fg="#d97706",
        )
        self.status_label.pack(pady=4)

        btn_frame = tk.Frame(root, bg="#f8fafc")
        btn_frame.pack(pady=(16, 10))

        self.open_btn = tk.Button(
            btn_frame,
            text="Mở ứng dụng",
            command=lambda: webbrowser.open(APP_URL),
            state="disabled",
            font=("Segoe UI", 9, "bold"),
            bg="#4f46e5",
            fg="white",
            activebackground="#4338ca",
            activeforeground="white",
            relief="flat",
            padx=14,
            pady=6,
            cursor="hand2",
        )
        self.open_btn.pack(side="left", padx=6)

        tk.Button(
            btn_frame,
            text="Tắt & Thoát",
            command=self.on_close,
            font=("Segoe UI", 9),
            bg="#e2e8f0",
            fg="#334155",
            activebackground="#cbd5e1",
            relief="flat",
            padx=14,
            pady=6,
            cursor="hand2",
        ).pack(side="left", padx=6)

        self.root.protocol("WM_DELETE_WINDOW", self.on_close)
        threading.Thread(target=self.run_server, daemon=True).start()
        threading.Thread(target=self.wait_for_ready, daemon=True).start()

    def run_server(self):
        # log_config=None bắt buộc phải có để tránh lỗi sys.stderr=None khi build --noconsole
        config = uvicorn.Config(
            app,
            host="127.0.0.1",
            port=8000,
            log_config=None,
        )
        self.server = uvicorn.Server(config)
        self.server.run()

    def wait_for_ready(self):
        for _ in range(40):
            if is_server_ready(f"{APP_URL}/docs"):
                self.root.after(0, self.on_ready)
                break
            time.sleep(0.25)

    def on_ready(self):
        self.status_label.config(
            text="● Sẵn sàng tại http://127.0.0.1:8000", fg="#059669"
        )
        self.open_btn.config(state="normal")
        if not self.browser_opened:
            self.browser_opened = True
            webbrowser.open(APP_URL)

    def on_close(self):
        if self.server:
            self.server.should_exit = True
        self.root.destroy()
        os._exit(0)


if __name__ == "__main__":
    app_root = tk.Tk()
    StandaloneLauncher(app_root)
    app_root.mainloop()
