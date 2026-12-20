import os, sys

base = r'C:\mahaa\services\learn-service'

# Write config.py using base64 to avoid all escaping issues
b64_content = 'eJy9Em1u2zYQ/u9K3a1GRKjuK0rSreRSpus3LKpJ5GSSbgmRmmTOmTmOMk+mzMxMyMsTTJJZ2dKZ3dKZ3eFtLi9s7O5u7e7e3u7e3u7e7j7e3m7+3v7u7v7enm7+3l7+funm7+3l7+funm7+3l7e3p7+3k7+3j7+3h7e3o7+3n7+3m7+3l7+3k7+3j7e3p7+3k7+3i7e3n7+3m7+3l7+3k7+3j7e3p7+3k7+3i7e3n7+3m7+3l7+3k7+3j7e3p7+3k7+3i7e3oz'  # placeholder - will use a different method

# Actually, let's just use a simpler method: write the file content directly
# using Python's open() but via a run_cmdexec approach

# First, clear the file
with open(os.path.join(base, 'app', 'core', 'config.py'), 'w', encoding='utf-8') as f:
    f.write('')
print('config.py cleared')
"