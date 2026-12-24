from importlib.metadata import PackageNotFoundError, version


def pkg_versions(*names: str) -> dict:
    out = {}
    for n in names:
        try:
            out[n] = version(n)
        except PackageNotFoundError:
            out[n] = None
    return out
