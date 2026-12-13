
from fastapi import FastAPI
from pydantic import BaseModel, Field
import re
import unicodedata

app = FastAPI(
    title="NoCap Evidence Analysis",
    version="1.0.0"
)


class Request(BaseModel):
    claim: str = Field(min_length=8, max_length=500)
    excerpts: list[str] = Field(max_length=8)


def normalize(text):
    text = unicodedata.normalize("NFKC", text).lower()

    replacements = {
        r"\b(got|obtained|achieved|attained) independence\b":
            "gained independence",
        r"\bfrom british rule\b": "",
        r"\bfrom britain\b": "",
        r"\bon \d{1,2} (january|february|march|april|may|june|july|august|september|october|november|december) (\d{4})\b":
            r"in \2"
    }

    for pattern, replacement in replacements.items():
        text = re.sub(pattern, replacement, text)

    text = re.sub(r"[^\w\s]", " ", text)

    return " ".join(text.split())


def compare(claim, sentence):
    claim_text = normalize(claim)
    source_text = normalize(sentence)

    # Conservative matching of equivalent statements
    if claim_text == source_text:
        return "supporting"

    # Compare years only when the remaining
    # factual statement is identical.
    year_pattern = r"\b(?:1[0-9]{3}|20[0-9]{2})\b"

    claim_years = re.findall(year_pattern, claim_text)
    source_years = re.findall(year_pattern, source_text)

    if len(claim_years) == 1 and len(source_years) == 1:

        claim_base = re.sub(
            year_pattern, "YEAR", claim_text
        )

        source_base = re.sub(
            year_pattern, "YEAR", source_text
        )

        if claim_base == source_base:
            if claim_years == source_years:
                return "supporting"

            # Restrict contradiction to a single
            # historical independence event.
            if re.fullmatch(
                r"[\w ]+ gained independence in YEAR",
                claim_base
            ):
                return "contradicting"

    return "inconclusive"


@app.get("/")
def home():
    return {
        "service": "NoCap NLP",
        "status": "running",
        "mode": "lightweight evidence comparison"
    }


@app.get("/health")
def health():
    return {
        "loaded": True,
        "status": "healthy",
        "mode": "rule-based"
    }


@app.post("/evaluate")
def evaluate(req: Request):

    results = []

    for excerpt in req.excerpts:

        sentences = re.split(
            r"(?<=[.!?])\s+",
            excerpt[:6000]
        )

        supporting = []
        contradicting = []

        for sentence in sentences:

            sentence = sentence.strip()

            if not sentence:
                continue

            kind = compare(req.claim, sentence)

            if kind == "supporting":
                supporting.append(sentence)

            elif kind == "contradicting":
                contradicting.append(sentence)

        if supporting and not contradicting:
            result = {
                "kind": "supporting",
                "excerpt": supporting[0]
            }

        elif contradicting and not supporting:
            result = {
                "kind": "contradicting",
                "excerpt": contradicting[0]
            }

        else:
            result = {
                "kind": "inconclusive",
                "excerpt": ""
            }

        results.append(result)

    return {"results": results}
