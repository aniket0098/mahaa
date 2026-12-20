import urllib.request

try:
    r = urllib.request.urlopen('http://localhost:8081/api/v1/health')
    print(f"health: {r.status} {r.read().decode()}")
except Exception as e:
    print(f"health error: {e}")

try:
    r = urllib.request.urlopen('http://localhost:8081/api/v1/ready')
    print(f"ready: {r.status} {r.read().decode()}")
except Exception as e:
    print(f"ready error: {e}")