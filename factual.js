
const months = (
    'January February March April May June July August September October November December'
).split(' ');

const datePattern =
    `(?:\\d{1,2} (?:${months.join('|')}) \\d{4}|` +
    `(?:${months.join('|')}) \\d{1,2},? \\d{4}|\\d{4})`;

const events = {
    independence:
        '(?:(?:got|gained|obtained|achieved|attained|secured) independence|became independent)',
    republic:
        'became a republic',
    birth:
        'was born'
};

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function dateValue(raw) {
    if (/^\d{4}$/.test(raw)) {
        return raw;
    }

    const parts = raw.replace(',', '').split(' ');

    const month = months.findIndex(
        m => m.toLowerCase() ===
            parts.find(p => /^[a-z]+$/i.test(p))?.toLowerCase()
    ) + 1;

    const day = Number(
        parts.find(p => /^\d{1,2}$/.test(p))
    );

    const year = Number(parts.at(-1));

    const d = new Date(Date.UTC(year, month - 1, day));

    if (
        !month ||
        d.getUTCDate() !== day ||
        d.getUTCMonth() !== month - 1
    ) {
        return null;
    }

    return d.toISOString().slice(0, 10);
}

export function parseEvent(claim) {
    for (const [event, verb] of Object.entries(events)) {

        const pattern = new RegExp(
            `^([\\p{L}][\\p{L} .'-]{0,100}?) ${verb} ` +
            `(?:on|in) (${datePattern})[.!]?$`,
            'iu'
        );

        const match = claim.trim().match(pattern);

        if (match) {
            const date = dateValue(match[2]);

            if (date) {
                return {
                    entity: match[1],
                    event,
                    date
                };
            }
        }
    }

    return null;
}

export function compareReferences(claim, references) {

    const parsed = parseEvent(claim);

    if (!parsed) {
        return null;
    }

    const subject = escapeRegex(parsed.entity);

    const verb = events[parsed.event];

    const patterns = [
        new RegExp(
            `(?:^|[.!?]\\s+|\\bwhen )` +
            `(${subject} ${verb}` +
            `(?: from [\\p{L} .'-]{1,80}?)? ` +
            `(?:on|in) (${datePattern}))` +
            `(?![\\d-])(?=[,.;!? ]|$)`,
            'giu'
        )
    ];

    const found = [];

    for (const ref of references) {

        if (
            ref.publisher !== 'Wikipedia' ||
            !ref.excerpt
        ) {
            continue;
        }

        const sourcePatterns = [...patterns];

        if (parsed.event === 'independence') {

            const expectedTitle =
                `Independence Day (${parsed.entity})`;

            if (
                ref.title?.toLowerCase() ===
                expectedTitle.toLowerCase()
            ) {
                sourcePatterns.push(
                    new RegExp(
                        `([^.!?\\n]*\\bin ${subject}\\s+` +
                        `commemorating the nation['’]s independence` +
                        `(?: from [\\p{L} .'-]{1,80}?)? ` +
                        `(?:on|in) (${datePattern}))` +
                        `(?![\\d-])(?=[,.;!? ]|$)`,
                        'giu'
                    )
                );
            }
        }

        for (const pattern of sourcePatterns) {

            for (const match of ref.excerpt.matchAll(pattern)) {

                const date = dateValue(match[2]);

                if (!date) {
                    continue;
                }

                const excerpt = match[1].trim();

                if (
                    /\b(not|never|allegedly|claimed|proposed|scheduled|would|could|might)\b/i
                        .test(excerpt)
                ) {
                    continue;
                }

                found.push({
                    date,
                    ref,
                    excerpt
                });
            }
        }
    }

    if (!found.length) {
        return null;
    }

    const dates = [
        ...new Set(found.map(x => x.date))
    ];

    const years = new Set(
        dates.map(x => x.slice(0, 4))
    );

    const fullDates = new Set(
        dates.filter(x => x.length === 10)
    );

    if (years.size !== 1 || fullDates.size > 1) {
        return {
            conflict: true
        };
    }

    const actual = dates.sort(
        (a, b) => b.length - a.length
    )[0];

    if (
        actual.length < parsed.date.length &&
        actual === parsed.date.slice(0, actual.length)
    ) {
        return null;
    }

    const supported =
        actual.slice(0, parsed.date.length) ===
        parsed.date;

    return {
        supported,
        actual,
        claimed: parsed.date,
        references: found.map(x => ({
            ...x.ref,
            excerpt: x.excerpt,
            kind: supported
                ? 'supporting'
                : 'contradicting',
            type: 'Event/date reference evidence'
        }))
    };
}
