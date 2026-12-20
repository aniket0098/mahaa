content = open('C:\\mahaa\\services\\learn-service\\Dockerfile').read()
# Replace lines 85-86 (the problematic healthcheck)
old = '''HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \\\\
    CMD [\"python\", \"-c\", \"import os, sys, urllib.request; port = os.environ.get('PORT', '8001'); url = f'http://127.0.0.1:{port}/api/v1/health'; sys.exit(0 if urllib.request.urlopen(url, timeout=3).status == 200 else 1)\"] \\\\'''
new = '''HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \\
    CMD ["python", "-c", "import os, sys, urllib.request; port = os.environ.get('PORT', '8001'); url = f'http://127.0.0.1:{port}/api/v1/health'; sys.exit(0 if urllib.request.urlopen(url, timeout=3).status == 200 else 1)"\"'''
content = content.replace(old, new)
open('C:\\mahaa\\services\\learn-service\\Dockerfile', 'w').write(content)
print("Done")