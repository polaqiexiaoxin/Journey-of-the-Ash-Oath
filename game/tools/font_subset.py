# -*- coding: utf-8 -*-
"""EmberOath Serif 子集构建辅助：实例化 wght=700 → 按字符集裁剪 → 输出 woff2。
用法：python tools/font_subset.py <源字体.ttf> <charset.txt> <输出.woff2>
依赖：python -m pip install fonttools brotli
"""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset


def main():
    src, charset_file, out = sys.argv[1], sys.argv[2], sys.argv[3]
    with open(charset_file, "r", encoding="utf-8") as fh:
        text = fh.read()
    font = TTFont(src)
    if "fvar" in font:
        font = instancer.instantiateVariableFont(font, {"wght": 700}, inplace=False)
    opts = subset.Options()
    opts.flavor = "woff2"
    # 标题字体只用于大标题与角色名：去掉 kern/vert 等 GPOS/竖排特性以压到 200KB 以内
    opts.layout_features = []
    opts.name_IDs = [1, 2, 4, 6]
    opts.notdef_outline = True
    opts.recalc_bounds = True
    opts.drop_tables += ["FFTM", "DSIG"]
    sub = subset.Subsetter(options=opts)
    sub.populate(text=text)
    sub.subset(font)
    font.flavor = "woff2"
    font.save(out)


if __name__ == "__main__":
    main()