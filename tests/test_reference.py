"""DXF references are synthetic, entirely offline, and never saved to disk."""
from io import StringIO

import ezdxf
import pytest

from backend.geometry import create_plan, export_dxf
from backend.reference import MAX_BYTES, analyze_dxf


def _bytes(doc):
    buffer = StringIO()
    doc.write(buffer)
    return buffer.getvalue().encode(doc.output_encoding)


def _drawing(units=4, walls=True):
    doc = ezdxf.new("R2010", units=units)
    if walls:
        doc.modelspace().add_lwpolyline(
            [(-500, 1200), (9500, 1200), (9500, 8500), (-500, 8500)],
            close=True, dxfattribs={"layer": "A-WALL-EXT"},
        )
    return doc


def _chains(model):
    # Independent, reversed, partially overlapping and redundant measurements.
    for x1, x2 in ((-500, 3800), (9500, 3800), (-500, 9500), (2500, 5600)):
        model.add_linear_dim(base=(0, 100), p1=(x1, 1200), p2=(x2, 1200), text="999999")
    for y1, y2 in ((8500, 2500), (1200, 2500)):
        model.add_linear_dim(base=(10500, 0), p1=(9500, y1), p2=(9500, y2), angle=-90)


def test_modelspace_dimensions_and_room_names():
    doc = _drawing()
    model = doc.modelspace()
    _chains(model)
    model.add_text("卧室", dxfattribs={"insert": (1000, 5500)})
    model.add_text("卧室", dxfattribs={"insert": (1000, 5500)})
    model.add_text("卧室", dxfattribs={"insert": (4000, 5500)})
    model.add_text("卫生间 １", dxfattribs={"insert": (6500, 5500)})
    model.add_mtext(r"{\C2;书房}\P12.50 m²")
    model.add_text("三室两厅住宅平面布置图")
    model.add_text("private note <script>")
    for layer in ("A-WALL-DIM", "墙体轴线", "图框"):
        model.add_line((-90000, 0), (100000, 100000), dxfattribs={"layer": layer})
    for space in (doc.layout(), doc.blocks.new("unused")):
        space.add_text("主卧")
        space.add_line((-100000, 0), (100000, 0), dxfattribs={"layer": "墙体"})
    model.add_blockref("unused", (0, 0))
    result = analyze_dxf(_bytes(doc))
    assert result["units"] == "mm"
    assert (result["width"], result["depth"]) == (10000, 7300)
    assert (result["bedrooms"], result["bathrooms"], result["study"]) == (2, 1, True)
    assert result["labels"] == ["卧室", "卧室", "卫生间1", "书房"]
    assert result["dimensions"] == 6
    assert result["entities"] == len(model)
    assert result["warnings"] == []
    assert "尺寸链一致" in result["basis"]
    assert "private" not in str(result)


@pytest.mark.parametrize("code,unit,factor", [
    (1, "in", 25.4), (2, "ft", 304.8), (4, "mm", 1), (5, "cm", 10),
    (6, "m", 1000), (14, "dm", 100),
])
def test_line_extents_without_dimensions_are_converted_to_mm(code, unit, factor):
    doc = _drawing(code, walls=False)
    model = doc.modelspace()
    for a, b in [((-1, -2), (11.5, -2)), ((11.5, -2), (11.5, 6.25))]:
        model.add_line(a, b, dxfattribs={"layer": "墙体"})
    result = analyze_dxf(_bytes(doc))
    assert result["units"] == unit
    assert result["width"] == round(12.5 * factor)
    assert result["depth"] == round(8.25 * factor)
    assert result["dimensions"] == 0
    assert all(result[k] is None for k in ("bedrooms", "bathrooms", "study"))
    assert any("墙体外包" in w for w in result["warnings"])


def test_dimension_chain_only_without_walls():
    doc = _drawing(walls=False)
    _chains(doc.modelspace())
    result = analyze_dxf(_bytes(doc))
    assert (result["width"], result["depth"]) == (10000, 7300)
    assert any("仅依据尺寸链" in w for w in result["warnings"])


def test_conflicting_dimensions_do_not_override_wall_extents():
    doc = _drawing()
    model = doc.modelspace()
    _chains(model)
    model.add_linear_dim(base=(0, 9000), p1=(-500, 1200), p2=(9800, 1200))
    model.add_text("阳台")
    result = analyze_dxf(_bytes(doc))
    assert result["width"] is None
    assert result["depth"] == 7300
    assert any("超出墙体范围" in w for w in result["warnings"])
    assert any("阳台" in w for w in result["warnings"])


def test_disjoint_and_oblique_measurements_do_not_define_a_gross_width():
    doc = _drawing(walls=False)
    model = doc.modelspace()
    model.add_linear_dim(base=(0, 100), p1=(0, 0), p2=(100, 0))
    model.add_linear_dim(base=(0, 100), p1=(500, 0), p2=(9500, 0))
    model.add_linear_dim(base=(0, 100), p1=(0, 0), p2=(9500, 9500), angle=45)
    result = analyze_dxf(_bytes(doc))
    assert result["width"] is result["depth"] is None
    assert result["dimensions"] == 3


def test_unitless_does_not_guess_scale_or_absent_rooms():
    doc = _drawing(0)
    model = doc.modelspace()
    model.add_text("Master Bedroom")
    model.add_text("WC")
    result = analyze_dxf(_bytes(doc))
    assert result["units"] == "unknown"
    assert result["width"] is result["depth"] is result["study"] is None
    assert result["bedrooms"] == result["bathrooms"] == 1
    assert any("绘图单位" in w for w in result["warnings"])


def test_escaped_unicode_and_old_style_polylines():
    doc = _drawing(walls=False)
    model = doc.modelspace()
    model.add_polyline2d([(0, 0), (9000, 0), (9000, 7400)], dxfattribs={"layer": "WALL"})
    model.add_text(r"\U+4E3B\U+5367")
    result = analyze_dxf(b"\xef\xbb\xbf" + _bytes(doc).replace(b"\n", b"\r\n"))
    assert (result["width"], result["depth"]) == (9000, 7400)
    assert result["labels"] == ["主卧"]
    assert result["entities"] == 2


def test_legacy_chinese_code_page_and_missing_dimensions():
    data = (
        "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$DWGCODEPAGE\n3\nANSI_936\n"
        "9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n"
        "0\nTEXT\n10\n0\n20\n0\n1\n主卧\n0\nENDSEC\n0\nEOF\n"
    ).encode("gbk")
    result = analyze_dxf(data)
    assert result["labels"] == ["主卧"]
    assert result["units"] == "mm"
    assert result["width"] is result["depth"] is None


def test_large_label_set_truncates_display_and_warns_without_fitting_counts():
    doc = _drawing()
    for i in range(35):
        doc.modelspace().add_text("客卧", dxfattribs={"insert": (0, i * 1000)})
    result = analyze_dxf(_bytes(doc))
    assert len(result["labels"]) == 32
    assert result["bedrooms"] == 35
    assert any("超出当前模板" in w for w in result["warnings"])


def test_native_export_readback_keeps_template_inputs():
    params = dict(width=14900, depth=9500, bedrooms=3, bathrooms=2, study=True)
    result = analyze_dxf(export_dxf(create_plan(**params)))
    assert {k: result[k] for k in params} == params
    assert result["warnings"] == []


@pytest.mark.parametrize("data", [
    b"", b"not a DXF", b"AutoCAD Binary DXF\r\n\x1a\0", b"x" * (MAX_BYTES + 1),
    b"0\nSECTION\n2\nENTITIES\n0\nEOF\n",
    b"0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n",
    b"0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nWALL\n10\nnan\n20\n0\n11\n1\n21\n0\n0\nENDSEC\n0\nEOF\n",
    b"0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nEOF\n",
    b"0\nSECTION\n2\nENTITIES\n0\nTEXT\n1\n" + b"a" * 9000 + b"\n0\nENDSEC\n0\nEOF\n",
])
def test_reject_invalid_or_oversized_uploads(data):
    with pytest.raises(ValueError):
        analyze_dxf(data)
