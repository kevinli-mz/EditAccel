#!/bin/bash
# ============================================
# EditAccel — macOS Installer
# Double-click this file in Finder to install.
# ============================================

set -e

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
EXT_SOURCE="$SCRIPT_DIR/com.benzi.editaccel"
EXT_DEST="$HOME/Library/Application Support/Adobe/CEP/extensions/com.benzi.editaccel"

echo ""
echo "============================================"
echo "  EditAccel Installer"
echo "============================================"
echo ""

# Step 1: Verify source exists
if [ ! -d "$EXT_SOURCE" ]; then
    echo -e "${RED}Error: com.benzi.editaccel folder not found next to this installer.${NC}"
    echo "Make sure install-mac.command is in the same folder as com.benzi.editaccel/"
    echo ""
    read -p "Press Enter to exit..."
    exit 1
fi

# Step 2: Enable unsigned CEP extensions
echo -e "${YELLOW}[1/4]${NC} Enabling CEP debug mode..."
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
echo -e "  ${GREEN}Done${NC}"

# Step 3: Create target directory
echo -e "${YELLOW}[2/4]${NC} Creating extensions directory..."
mkdir -p "$HOME/Library/Application Support/Adobe/CEP/extensions"
echo -e "  ${GREEN}Done${NC}"

# Step 4: Copy extension
echo -e "${YELLOW}[3/4]${NC} Installing EditAccel..."
if [ -d "$EXT_DEST" ]; then
    rm -rf "$EXT_DEST"
fi
cp -R "$EXT_SOURCE" "$EXT_DEST"
echo -e "  ${GREEN}Done${NC}"

# Step 5: Make bundled binaries executable
echo -e "${YELLOW}[4/4]${NC} Setting up bundled tools..."
if [ -f "$EXT_DEST/bin/yt-dlp" ]; then
    chmod +x "$EXT_DEST/bin/yt-dlp"
    echo -e "  yt-dlp: ${GREEN}Ready${NC}"
fi
if [ -f "$EXT_DEST/bin/rembg-cli" ]; then
    chmod +x "$EXT_DEST/bin/rembg-cli"
    echo -e "  rembg-cli: ${GREEN}Ready${NC}"
fi

echo ""
echo "============================================"
echo -e "  ${GREEN}Installation complete!${NC}"
echo "============================================"
echo ""
echo "Next steps:"
echo "  1. Quit and reopen Adobe Premiere Pro"
echo "  2. Go to Window > Extensions > EditAccel"
echo "  3. Follow the setup wizard on first launch"
echo ""
read -p "Press Enter to close this window..."
