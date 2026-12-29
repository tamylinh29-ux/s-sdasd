import pathlib, zipfile
root = pathlib.Path(__file__).resolve().parent
with zipfile.ZipFile(root / "Upstair_Source.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for f in root.rglob("*"):
        rel = f.relative_to(root)
        if f.is_file() and f.suffix != ".zip" and not {"node_modules", "dist", ".git"} & set(rel.parts):
            z.write(f, rel)
print("Upstair_Source.zip")
