"""Write the endpoint reference agents read, from the API's own description.

    python3 scripts/agent-reference.py            # rewrite the block in api-reference/overview.mdx
    python3 scripts/agent-reference.py --check    # fail if the block is out of date

`api-reference/v1.json` is written by Platform (`python -m app.public.openapi`). People never
call these endpoints, so they have no pages: this turns each one into Markdown and puts it
between the two markers in Overview and keys, inside the part only agents are shown. The two
calls an agent makes without a key are left out here; that flow is written by hand above them.
"""

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPEC = ROOT / "api-reference" / "v1.json"
PAGE = ROOT / "api-reference" / "overview.mdx"
START, END = "{/* agent-endpoints:start */}", "{/* agent-endpoints:end */}"
WITHOUT_A_KEY = ("/v1/agent/",)


def resolve(spec, schema):
    while "$ref" in schema:
        schema = spec["components"]["schemas"][schema["$ref"].rsplit("/", 1)[1]]
    return schema


def kind(spec, schema):
    """A schema's type in a few words: string, integer | null, list of strings, object."""
    if "anyOf" in schema:
        return " | ".join(dict.fromkeys(kind(spec, part) for part in schema["anyOf"]))
    schema = resolve(spec, schema)
    if schema.get("type") == "array":
        return f"list of {kind(spec, schema.get('items', {}))}s"
    if schema.get("format") == "date-time":
        return "time"
    return schema.get("type", "object")


def limits(schema):
    low, high = schema.get("minLength"), schema.get("maxLength")
    if low is not None and high is not None:
        return f"{low} to {high:,} characters"
    if high is not None:
        return f"up to {high:,} characters"
    if schema.get("maxItems") is not None:
        return f"up to {schema['maxItems']} items"
    return ""


def inner(spec, schema):
    """The object a field holds, if it holds one (directly, as a list, or when it may be null)."""
    for part in schema.get("anyOf", [schema]):
        part = resolve(spec, part)
        if part.get("type") == "array":
            part = resolve(spec, part.get("items", {}))
        if part.get("properties"):
            return part
    return None


def fields(spec, schema, depth=0):
    schema = resolve(spec, schema)
    required = set(schema.get("required", []))
    lines = []
    for name, field in schema.get("properties", {}).items():
        shown = resolve(spec, field) if "$ref" in field else field
        notes = [kind(spec, field)]
        if depth == 0 and "required" in schema and name in required and schema.get("additionalProperties") is False:
            notes.append("required")
        if limits(shown):
            notes.append(limits(shown))
        text = " ".join((shown.get("description") or field.get("description") or "").split())
        lines.append(f"{'  ' * depth}- `{name}` ({', '.join(notes)}){': ' + text if text else ''}")
        nested = inner(spec, field)
        if nested and depth < 3:
            lines += fields(spec, nested, depth + 1)
    return lines


def block(spec):
    out = []
    for path, item in spec["paths"].items():
        if path.startswith(WITHOUT_A_KEY):
            continue
        for method, operation in item.items():
            out += [f"### {operation['summary']}", "", f"`{method.upper()} {path}`", ""]
            for part in operation.get("description", "").split("\n\n"):
                out += [" ".join(part.split()), ""]
            body = operation.get("requestBody", {}).get("content", {}).get("application/json", {}).get("schema")
            if body:
                out += ["Send a JSON body:", ""] + fields(spec, body) + [""]
            answer = operation["responses"].get("200", {}).get("content", {}).get("application/json", {}).get("schema")
            if answer:
                answer = resolve(spec, answer)
                out += ["It answers `200` with:", ""] + fields(spec, answer) + [""]
                if "example" in answer:
                    out += ["```json", json.dumps(answer["example"], indent=2), "```", ""]
    return "\n".join(out).rstrip() + "\n"


def main():
    spec = json.loads(SPEC.read_text())
    page = PAGE.read_text()
    before, rest = page.split(START)
    _, after = rest.split(END)
    wanted = f"{before}{START}\n\n{block(spec)}\n{END}{after}"
    if "--check" in sys.argv:
        if wanted != page:
            sys.exit("The agents' endpoint reference is out of date. Run: python3 scripts/agent-reference.py")
        return
    PAGE.write_text(wanted)


if __name__ == "__main__":
    main()
