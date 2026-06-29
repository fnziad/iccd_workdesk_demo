import os
import glob
import re

replacements = [
    # Backgrounds
    (r'\bbg-white\b(?! dark:)', 'bg-white dark:bg-slate-900'),
    (r'\bbg-slate-50\b(?! dark:)', 'bg-slate-50 dark:bg-slate-950'),
    (r'\bbg-slate-100\b(?! dark:)', 'bg-slate-100 dark:bg-slate-800'),
    
    # Borders
    (r'\bborder-slate-200\b(?! dark:)', 'border-slate-200 dark:border-slate-800'),
    (r'\bborder-slate-300\b(?! dark:)', 'border-slate-300 dark:border-slate-700'),
    
    # Text
    (r'\btext-slate-900\b(?! dark:)', 'text-slate-900 dark:text-slate-100'),
    (r'\btext-slate-700\b(?! dark:)', 'text-slate-700 dark:text-slate-300'),
    (r'\btext-slate-600\b(?! dark:)', 'text-slate-600 dark:text-slate-400'),
    (r'\btext-slate-500\b(?! dark:)', 'text-slate-500 dark:text-slate-500'),
    
    # Hover
    (r'\bhover:bg-slate-50\b(?! dark:)', 'hover:bg-slate-50 dark:hover:bg-slate-800'),
    (r'\bhover:bg-slate-100\b(?! dark:)', 'hover:bg-slate-100 dark:hover:bg-slate-800'),
]

pages_dir = "/Users/viruzxero/Documents/New project/iccd-workdesk/frontend/src/pages"

for filepath in glob.glob(os.path.join(pages_dir, "*.tsx")):
    with open(filepath, 'r') as f:
        content = f.read()
    
    new_content = content
    for pattern, replacement in replacements:
        new_content = re.sub(pattern, replacement, new_content)
    
    if new_content != content:
        with open(filepath, 'w') as f:
            f.write(new_content)
        print(f"Updated {os.path.basename(filepath)}")
