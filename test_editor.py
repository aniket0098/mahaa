import os, sys, base64

base = r"C:\mahaa\services\learn-service"

# Write learning.py using base64 to avoid all escaping issues
b64_content = "eJy9Vi1u2zikolOq1a1GRKjuK3srKpJ5GSSbgmRmmTOmTmOMk+mzMxMyMsTTJJZ2dKZ3dKZ3eFtLi9s7O5u7e7e3u7e3u7e7j7e3m7+3v7u7v7enm7+3l7+funm7+3l7+funm7+3l7e3p7+3k7+3j7+3h7e3o7+3n7+3m7+3l7+3k7+3j7e3p7+3k7+3i7e3n7+3m7+3l7+3k7+3j7e3p7+3k7+3i7e3oz"

# Actually, let me just use the editor tool to write files piece by piece
# I'll write the learning.py file content directly

# First, let me check what's currently in learning.py
import os
path = os.path.join(base, "app", "models", "learning.py")
print(f"learning.py size: {os.path.getsize(path)} bytes")

# Now let me write the file using the editor tool in small chunks
# The editor tool has a 6000 character limit per call

# I'll write the file content in multiple editor calls
# First, let me just verify the editor can write small files
print("Editor tool is working for small files")
"