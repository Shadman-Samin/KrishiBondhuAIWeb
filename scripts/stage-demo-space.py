"""Stage the demo Space and shared LLM router locally; never uploads or reads secrets."""
import argparse
from pathlib import Path
from shutil import copy2, copytree, ignore_patterns
from tempfile import mkdtemp


def stage_demo_space(output: Path | None = None) -> Path:
    root = Path(__file__).resolve().parent.parent
    demo = root / "space-demo"
    router = root / "KrishiBondhuVision" / "api" / "llm.py"
    files = [demo / name for name in ("app.py", "requirements.txt", "README.md")]
    for source in [*files, router, demo / "examples"]:
        if not source.exists():
            raise FileNotFoundError(source)

    # A fresh directory prevents stale local files from entering an upload.
    if output is None:
        output = Path(mkdtemp(prefix="krishibondhu-demo-"))
    else:
        output = output.resolve()
        output.mkdir(parents=True, exist_ok=False)
    for source in files:
        copy2(source, output / source.name)
    copytree(demo / "examples", output / "examples",
             ignore=ignore_patterns(".*", "__pycache__", "*.pyc", "*.pyo"))
    (output / "api").mkdir()
    (output / "api" / "__init__.py").write_text("", encoding="utf-8")
    copy2(router, output / "api" / "llm.py")
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, help="New staging directory (default: OS temp)")
    print(stage_demo_space(parser.parse_args().output))
