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


def prose(text):
    """Words on one line, safe for MDX: a tag or a brace outside backticks would be read as markup."""
    parts = " ".join((text or "").split()).split("`")
    for at in range(0, len(parts), 2):
        parts[at] = parts[at].replace("<", "&lt;").replace("{", "\\{")
    return "`".join(parts)


def resolve(spec, schema):
    while True:
        if "$ref" in schema:
            schema = spec["components"]["schemas"][schema["$ref"].rsplit("/", 1)[1]]
            continue
        # A body that may be left out is written as "this object, or nothing": describe the object.
        parts = [part for part in schema.get("anyOf", []) if part.get("type") != "null"]
        if len(parts) == 1 and len(schema["anyOf"]) == 2 and ("$ref" in parts[0] or parts[0].get("type") == "object"):
            schema = parts[0]
            continue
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
    if schema.get("minimum") is not None and schema.get("maximum") is not None:
        return f"{schema['minimum']:g} to {schema['maximum']:g}"
    return ""


def choices(spec, schema):
    """The values a field may take, when it takes only some."""
    for part in schema.get("anyOf", [schema]):
        part = resolve(spec, part)
        if part.get("enum"):
            return "one of " + ", ".join(f"`{value}`" for value in part["enum"])
        if "const" in part:
            return f"always `{part['const']}`"
    return ""


def narrowed(schema):
    """A field that may be null keeps its limits on the part that is not."""
    return next((part for part in schema.get("anyOf", []) if part.get("type") != "null"), schema)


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
        for note in (limits(narrowed(shown)), choices(spec, field)):
            if note:
                notes.append(note)
        if shown.get("default") not in (None, [], "") and schema.get("additionalProperties") is False:
            notes.append(f"default `{json.dumps(shown['default'])}`".replace('"', ""))
        text = prose(shown.get("description") or field.get("description"))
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
            if operation.get("operationId"):
                out += [f"MCP tool: `{operation['operationId']}`, which takes the same fields.", ""]
            for part in operation.get("description", "").split("\n\n"):
                out += [prose(part), ""]
            asked = [parameter for parameter in operation.get("parameters", []) if parameter["in"] == "query"]
            if asked:
                out += ["In the address, after `?`:", ""]
                for parameter in asked:
                    notes = ", ".join(note for note in (kind(spec, parameter["schema"]), choices(spec, parameter["schema"])) if note)
                    text = prose(parameter.get("description"))
                    out.append(f"- `{parameter['name']}` ({notes}){': ' + text if text else ''}")
                out.append("")
            body = operation.get("requestBody", {}).get("content", {}).get("application/json", {}).get("schema")
            if body:
                body = resolve(spec, body)
                out += ["Send a JSON body:", ""] + fields(spec, body) + [""]
                if "example" in body:
                    out += ["```json", json.dumps(body["example"], indent=2, ensure_ascii=False), "```", ""]
            status = next((code for code in ("200", "201", "202") if code in operation["responses"]), None)
            answer = operation["responses"].get(status, {}).get("content", {}).get("application/json", {}).get("schema") if status else None
            if answer:
                answer = resolve(spec, answer)
                out += [f"It answers `{status}` with:", ""] + fields(spec, answer) + [""]
                if "example" in answer:
                    out += ["```json", json.dumps(answer["example"], indent=2, ensure_ascii=False), "```", ""]
            elif "204" in operation["responses"]:
                out += ["It answers `204` with no body.", ""]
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
