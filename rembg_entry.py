"""
EditAccel — Standalone rembg CLI entry point.
Used by PyInstaller to create a self-contained background removal binary.
Usage: rembg-cli <input_path> <output_path>
"""
import sys
from pathlib import Path
from rembg import remove

if len(sys.argv) != 3:
    print("Usage: rembg-cli <input_image> <output_image>", file=sys.stderr)
    sys.exit(1)

inp = Path(sys.argv[1]).read_bytes()
out = remove(inp)
Path(sys.argv[2]).write_bytes(out)
