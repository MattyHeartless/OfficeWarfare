"""Renders de revision del OW-M4 (define OUT antes de ejecutar)."""
import math

import bpy

SRC = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art/scripts/")
code = open(SRC + "render_views.py").read()
for a, b in (
        ("S, OX, OY = 0.0986e-3, 950.0, 700.0",
         "S, OX, OY = 0.426e-3, 720.0, 770.0"),
        ("(1260 - OX) * S, 0, (OY - 733) * S",
         "(1088 - OX) * S, 0, (OY - 716) * S"),
        ('2520 * S, 1260, 734', '2176 * S, 1088, 716'),
        ('2700 * S, 1260, 860', '2300 * S, 1260, 860')):
    assert a in code, a
    code = code.replace(a, b)
exec(compile(code, "render_views_m4", "exec"))
