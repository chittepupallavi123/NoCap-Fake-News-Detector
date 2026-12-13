
export async function enrich(
    r,
    claim,
    request = fetch
) {
    if ([
        'Published fact checks',
        'Event and date comparison',
        'Conflicting reference dates'
    ].includes(r.method)) {
        return r;
    }

    const refs = (r.references || [])
        .filter(x => x.excerpt && x.url)
        .slice(0, 8);

    if (!refs.length) {
        return r;
    }
console.log("CLAIM:", claim);

for (const ref of refs) {
    console.log("SOURCE:", ref.title);

    const sentences = ref.excerpt.split(
        /(?<=[.!?])\s+/
    );

    const relevant = sentences.filter(
        sentence => /independen|1947|1950/i.test(sentence)
    );

    console.log(
        "RELEVANT EVIDENCE:",
        relevant.slice(0, 5)
    );
}
    const baseUrl = (
        process.env.NLP_SERVICE_URL ||
        'http://127.0.0.1:8001'
    ).replace(/\/+$/, '');

    try {
        const response = await request(
            `${baseUrl}/evaluate`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    claim,
                    excerpts: refs.map(x => x.excerpt)
                }),
                signal: AbortSignal.timeout(45000)
            }
        );

        if (!response.ok) {
            throw new Error(
                `NLP HTTP ${response.status}`
            );
        }

        const data = await response.json();

        const references = refs.map((x, i) => {
            const e = data.results?.[i];

            const valid =
                e &&
                ['supporting', 'contradicting']
                    .includes(e.kind) &&
                e.excerpt &&
                x.excerpt.includes(e.excerpt);

            return {
                ...x,
                kind: valid
                    ? e.kind
                    : 'inconclusive',
                evaluatedExcerpt: valid
                    ? e.excerpt
                    : ''
            };
        });

        const yes = references.some(
            x => x.kind === 'supporting'
        );

        const no = references.some(
            x => x.kind === 'contradicting'
        );

        return {
            ...r,
            references,
            evidence: {
                supporting: references.filter(
                    x => x.kind === 'supporting'
                ),
                contradicting: references.filter(
                    x => x.kind === 'contradicting'
                ),
                related: references.filter(
                    x => x.kind === 'inconclusive'
                )
            },
            method: 'Lightweight evidence comparison',
            verdict: yes && !no
                ? 'Supported by reference evidence'
                : no && !yes
                    ? 'Contradicted by reference evidence'
                    : 'Unverified',
            score: null,
            explanation:
                'Rule-based comparison of retrieved evidence. Sources are not independently verified.'
        };

    } catch (error) {
        console.error('NLP error:', error.message);

        return {
            ...r,
            warnings: [
                ...(r.warnings || []),
                'NLP service unavailable. Evidence could not be fully evaluated.'
            ]
        };
    }
}
