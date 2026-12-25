import os
import subprocess
import sys
import threading
import time
import tkinter as tk
import urllib.request
import webbrowser
from pathlib import Path

if getattr(sys, "frozen", False):
    BASE_DIR = Path(sys.executable).resolve().parent
else:
    BASE_DIR = Path(__file__).resolve().parent

BACKEND_DIR = BASE_DIR / "backend"
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"
APP_URL = "http://127.0.0.1:8000"


def is_server_ready(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=1) as resp:
            return resp.status < 500
    except Exception:
        return False


def kill_process_tree(proc: subprocess.Popen | None):
    if proc and proc.poll() is None:
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )


class MinilishLauncher:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.root.title("minilish Launcher")
        self.root.geometry("350x185")
        self.root.resizable(False, False)
        self.root.configure(bg="#f8fafc")

        self.server_proc: subprocess.Popen | None = None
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
            text="● Đang khởi động server nội bộ...",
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
        threading.Thread(target=self.start_server, daemon=True).start()

    def start_server(self):
        if not BACKEND_DIR.exists() or not FRONTEND_DIST.exists():
            self.root.after(0, self.show_error)
            return

        self.server_proc = subprocess.Popen(
            ["uv", "run", "uvicorn", "app.main:app", "--port", "8000"],
            cwd=str(BACKEND_DIR),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )

        for _ in range(40):
            if is_server_ready(f"{APP_URL}/docs"):
                self.root.after(0, self.on_ready)
                break
            time.sleep(0.3)

    def on_ready(self):
        self.status_label.config(
            text="● Server sẵn sàng tại http://127.0.0.1:8000", fg="#059669"
        )
        self.open_btn.config(state="normal")
        if not self.browser_opened:
            self.browser_opened = True
            webbrowser.open(APP_URL)

    def show_error(self):
        self.status_label.config(
            text="✖ Thiếu backend/ hoặc chưa chạy npm run build", fg="#dc2626"
        )

    def on_close(self):
        kill_process_tree(self.server_proc)
        self.root.destroy()
        os._exit(0)


if __name__ == "__main__":
    app_root = tk.Tk()
    MinilishLauncher(app_root)
    app_root.mainloop()