import webbrowser
import urllib.request
import json
import subprocess
import sys

# Check if backend is running
try:
    with urllib.request.urlopen('http://127.0.0.1:8001/api/v1/health', timeout=5) as response:
        data = json.loads(response.read().decode())
        print(f"Backend is running: {data.get('status')}")
except Exception as e:
    print(f"Backend is not running: {e}")
    sys.exit(1)

# Open the browser
print("Opening browser...")
success = webbrowser.open('http://localhost:19006')
print(f"Browser opened: {success}")

# Try to open with Brave
try:
    subprocess.Popen([r'C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe', 'http://localhost:19006'])
    print("Also tried to open with Brave")
except Exception as e:
    print(f"Could not open Brave: {e}")

# Keep script running so the browser stays open
print("Script running... keeping browser open.")
import time
time.sleep(60)