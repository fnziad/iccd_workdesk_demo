import os
import glob

replacements = [
    ("bg-white rounded-lg border border-zinc-200/60", "liquid-glass-card rounded-xl"),
    ("border-zinc-100", "border-zinc-800/50"),
    ("text-zinc-900", "text-white"),
    ("text-zinc-800", "text-zinc-100"),
    ("text-zinc-700", "text-zinc-300"),
    ("text-zinc-600", "text-zinc-400"),
    ("bg-zinc-50", "bg-zinc-800/30"),
    ("bg-zinc-100", "bg-zinc-800/50"),
    ("bg-teal-50", "bg-teal-500/10"),
    ("bg-blue-50", "bg-blue-500/10"),
    ("bg-emerald-50", "bg-emerald-500/10"),
    ("bg-amber-50", "bg-amber-500/10"),
    ("bg-red-50", "bg-red-500/10"),
    ("text-teal-600", "text-teal-400"),
    ("text-teal-700", "text-teal-300"),
    ("text-blue-600", "text-blue-400"),
    ("text-emerald-600", "text-emerald-400"),
    ("text-amber-600", "text-amber-400"),
    ("text-red-600", "text-red-400"),
    ("text-gray-600", "text-zinc-400"),
    ("bg-gray-100", "bg-zinc-800/50"),
    ("border-zinc-200", "border-zinc-700/50"),
    ("border-red-200", "border-red-500/30"),
]

pages_dir = "/Users/viruzxero/Documents/New project/iccd-workdesk/frontend/src/pages"

for filepath in glob.glob(os.path.join(pages_dir, "*.tsx")):
    with open(filepath, 'r') as f:
        content = f.read()
    
    new_content = content
    for old, new in replacements:
        new_content = new_content.replace(old, new)
    
    if new_content != content:
        with open(filepath, 'w') as f:
            f.write(new_content)
        print(f"Updated {os.path.basename(filepath)}")
