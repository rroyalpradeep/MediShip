"""Optional text and pagination checks on the fictional Playwright downloads."""
from pathlib import Path
import re
import pymupdf

OUT = Path("/tmp")
for name, preview, lines in [
    ("test", "test", 4),
    ("print", "test", 4),
    ("long", "long", 20),
    ("long-print", "long", 20),
    ("offline", "offline", 1),
    ("letter", None, 1),
]:
    with pymupdf.open(OUT / f"{name}.pdf") as document:
        # Exclude repeated headers and footers from the preview comparison.
        body = " ".join(
            page.get_text(clip=pymupdf.Rect(0, 40, page.rect.width, page.rect.height - 40))
            for page in document
        )
        assert body.count("Dispense") == lines, name
        assert "Prescriber signature" in body, name
        reference = re.search(r"RX-\d{4}-[A-Z0-9]+", body).group()
        for index, page in enumerate(document, 1):
            text = page.get_text()
            assert "DEMO ONLY. FICTIONAL DATA. NOT FOR PATIENT CARE." in text, (name, index)
            assert reference in text, (name, index)
            assert f"{index} / {len(document)}" in text, (name, index)
            if name == "long":
                assert "Fictional Test Person II" in text, index
        if preview:
            expected = (OUT / f"{preview}-preview.txt").read_text()
            assert "".join(body.split()) == "".join(expected.split()), name
        if lines == 20:
            assert len(document) > 1
            assert body.count("instruction") == 250 and "LAST-INSTRUCTION" in body
        if name == "letter":
            assert document[0].rect.width == 612 and document[0].rect.height == 792
            for field in ["1 day\n", "250 MG Oral Capsule", "Dose 0.25 mg", "Dispense 2 capsules"]:
                assert field in body, field
            assert "Private note QA" not in body
        print(f"{name} passed ({len(document)} pages, {lines} medicines)")
