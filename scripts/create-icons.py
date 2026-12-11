"""Regenerate the committed installation icons from icon.svg (requires PyQt5)."""
from pathlib import Path

from PyQt5.QtCore import Qt
from PyQt5.QtGui import QColor, QImage, QPainter
from PyQt5.QtSvg import QSvgRenderer

root = Path(__file__).resolve().parent.parent
renderer = QSvgRenderer(str(root / "icon.svg"))
if not renderer.isValid():
    raise ValueError("Invalid icon.svg")

for filename, size in [("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)]:
    image = QImage(size * 3, size * 3, QImage.Format_ARGB32_Premultiplied)
    # iOS applies its own corner mask to an opaque tile.
    image.fill(QColor("#173E38") if filename == "apple-touch-icon.png" else Qt.transparent)
    painter = QPainter(image)
    renderer.render(painter)
    painter.end()
    raster = image.scaled(size, size, Qt.KeepAspectRatio, Qt.SmoothTransformation)
    if not raster.save(str(root / filename)):
        raise OSError(f"Could not write {filename}")
