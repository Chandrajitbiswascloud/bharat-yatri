import sys
from pathlib import Path

# Add project root and fastapi directory to path
root_dir = Path(__file__).parent.parent
sys.path.append(str(root_dir / "bharat_yatri_fastapi"))

from main import app
