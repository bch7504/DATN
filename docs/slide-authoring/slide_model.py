"""Typed local slide-authoring data. Input is authorized course content; output is inert layout data.
No service, private configuration, database, model API or upload is accessed.
"""
from dataclasses import dataclass, field

@dataclass
class Block:
    """Args: block kind and typed text/formula/table fields. Output: local authoring record; no side effects."""
    kind: str
    text: str = ""
    tex: str = ""
    note: str = ""
    rows: list[list[str]] = field(default_factory=list)

@dataclass
class Slide:
    """Args: title, source section and content blocks. Output: slide specification; no side effects."""
    title: str
    blocks: list[Block]
    section: str = ""
    source: str = ""
    cover: bool = False

@dataclass
class Deck:
    """Args: course/chapter names, filename and slides. Output: PDF authoring scope; no side effects."""
    subject: str
    chapter: str
    filename: str
    slides: list[Slide]

def text(value: str) -> Block:
    """Args: audience-facing paragraph. Returns: text block; no errors/side effects."""
    return Block("text", value)

def math(label: str, tex: str, note: str = "") -> Block:
    """Args: short label, trusted LaTeX math and optional explanation. Returns: separate formula block."""
    return Block("math", label, tex, note)

def table(rows: list[list[str]], note: str = "") -> Block:
    """Args: rectangular header/body strings and optional note. Returns: native table block."""
    return Block("table", note=note, rows=rows)

def diagram(name: str, note: str = "") -> Block:
    """Args: local diagram identifier and caption. Returns: native vector diagram block."""
    return Block("diagram", name, note=note)

def code(value: str, note: str = "") -> Block:
    """Args: code sample and optional explanation. Returns: literal code block; never executes the sample."""
    return Block("code", value, note=note)

def slide(title: str, *blocks: Block, section: str = "", source: str = "", cover: bool = False) -> Slide:
    """Args: audience title, blocks and provenance. Returns: local Slide; no errors/side effects."""
    return Slide(title, list(blocks), section, source, cover)
