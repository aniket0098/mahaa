import yaml

with open('render.yaml') as f:
    data = yaml.safe_load(f)

services = data['services']
for i, svc in enumerate(services):
    print(f'=== Service {i}: {svc["name"]} ===')
    ev = svc.get('envVars', [])
    for j, var in enumerate(ev):
        keys = list(var.keys())
        has_value = 'value' in var
        has_sync = 'sync' in var
        print(f'  envVars[{j}]: keys={keys}, has_value={has_value}, has_sync={has_sync}')
        if has_value and has_sync:
            print(f'    *** CONFLICT: both value and sync ***')
            print(f'    value={var.get("value")}, sync={var.get("sync")}')
    print()

# Also print all env vars with their full details
for i, svc in enumerate(services):
    print(f'=== Full envVars for Service {i}: {svc["name"]} ===')
    ev = svc.get('envVars', [])
    for j, var in enumerate(ev):
        print(f'  envVars[{j}]: {var}')
    print()