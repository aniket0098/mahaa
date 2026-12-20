import webbrowser
import subprocess
import time

# Open the Expo web server URL in default browser
webbrowser.open('http://localhost:19006')

# Wait a moment for the browser to open
time.sleep(2)

# Try to also open with Brave if available
try:
    subprocess.Popen(['C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe', 'http://localhost:19006'])
except:
    pass

# Keep the script running
while True:
    time.sleep(60)