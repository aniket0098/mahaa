import urllib.request
import json

url = 'http://127.0.0.1:8001/api/v1/health'
with urllib.request.urlopen(url) as response:
    data = json.loads(response.read().decode())
    print(f"Status: {response.status}")
    print(f"Body: {json.dumps(data, indent=2)}")