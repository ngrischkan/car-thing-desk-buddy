#!/bin/bash
# Rebuilds the screen from the base bundle the readable race-track source and your choices in custom.json.
# Run from anywhere:  bash screen-src/build.sh
set -euo pipefail
cd "$(dirname "$0")"
python3 race-track/patch.py base/index-bl4.js base/index-bl4.css ../screen/assets/index-rt1.js ../screen/assets/index-rt1.css
python3 customize.py custom.json ../screen/assets/index-rt1.js
echo "Rebuilt screen/assets/index-rt1.js and index-rt1.css"
