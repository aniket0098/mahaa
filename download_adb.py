import urllib.request
import zipfile
import os

url = "https://dl.google.com/android/repository/platform-tools_r30.0.4-windows.zip"
output = "C:\\mahaa\\platform-tools.zip"

print("Downloading platform tools...")
urllib.request.urlretrieve(url, output)

print("Extracting...")
with zipfile.ZipFile(output, 'r') as zip_ref:
    zip_ref.extractall("C:\\mahaa")

os.remove(output)
print("Platform tools installed successfully!")