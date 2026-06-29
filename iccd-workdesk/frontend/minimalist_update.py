import os
import glob

replacements = [
    # Containers
    ("liquid-glass-card rounded-xl", "minimal-card"),
    ("liquid-glass-card rounded-2xl", "minimal-card"),
    ("liquid-glass-card", "minimal-card"),
    ("bg-zinc-900/50", "bg-white"),
    ("bg-zinc-800/50", "bg-slate-50"),
    ("bg-zinc-800/30", "bg-white"),
    ("bg-zinc-800", "bg-white"),
    
    # Borders
    ("border-zinc-800/50", "border-slate-200"),
    ("border-zinc-700/50", "border-slate-200"),
    ("border-zinc-700/30", "border-slate-200"),
    ("border-zinc-700", "border-slate-300"),
    
    # Text
    ("text-zinc-100", "text-slate-900"),
    ("text-white", "text-slate-900"),
    ("text-zinc-300", "text-slate-700"),
    ("text-zinc-400", "text-slate-600"),
    ("text-zinc-500", "text-slate-500"),
    ("text-zinc-600", "text-slate-400"),
    
    # Rounded corners
    ("rounded-xl", "rounded-sm"),
    ("rounded-lg", "rounded-sm"),
    ("rounded-full", "rounded-sm"),
    
    # Hover states
    ("hover:bg-zinc-800/50", "hover:bg-slate-50"),
    ("hover:bg-zinc-800/30", "hover:bg-slate-50"),
    
    # Status badges base
    ("border border-red-500/20", "border-red-200"),
    ("border border-blue-500/20", "border-blue-200"),
    ("border border-amber-500/20", "border-amber-200"),
    ("border border-emerald-500/20", "border-emerald-200"),
    ("border border-teal-500/30", "border-teal-200"),
    
    # Specific Buttons / Badges / Accents
    ("bg-teal-500/10", "bg-slate-100"),
    ("bg-blue-500/10", "bg-blue-50"),
    ("bg-emerald-500/10", "bg-emerald-50"),
    ("bg-amber-500/10", "bg-amber-50"),
    ("bg-red-500/10", "bg-red-50"),
    ("text-teal-400", "text-slate-700"),
    ("text-blue-400", "text-blue-700"),
    ("text-emerald-400", "text-emerald-700"),
    ("text-amber-400", "text-amber-700"),
    ("text-red-400", "text-red-700"),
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
