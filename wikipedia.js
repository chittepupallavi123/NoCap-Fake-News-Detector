
import { parseEvent } from './factual.js';

const base = 'https://en.wikipedia.org/w/api.php';

async function request(params) {
    const response = await fetch(
        base + '?' + new URLSearchParams({
            ...params,
            format: 'json'
        }),
        {
            signal: AbortSignal.timeout(10000),
            headers: {
                'User-Agent':
                    'NoCapStudentProject/6.0 (educational project)'
            }
        }
    );

    if (!response.ok) {
        throw new Error('Wikipedia unavailable');
    }

    return response.json();
}

export async function searchWikipedia(claim) {
    const parsed = parseEvent(claim);

    const query = parsed
        ? `${parsed.entity} ${
            parsed.event === 'birth'
                ? 'biography'
                : parsed.event
        }`
        : claim;

    const data = await request({
        action: 'query',
        generator: 'search',
        gsrsearch: query,
        gsrlimit: '8',
        prop: 'extracts|info',
        exintro: '1',
        explaintext: '1',
        exlimit: 'max',
        inprop: 'url'
    });

    const pages = Object.values(data.query?.pages || {});

    if (parsed) {
        try {
            const direct = await request({
                action: 'query',
                titles: parsed.entity,
                redirects: '1',
                prop: 'extracts|info',
                explaintext: '1',
                inprop: 'url'
            });

            pages.unshift(
                ...Object.values(direct.query?.pages || {})
            );
        } catch (error) {
            console.error(error.message);
        }
    }

    const seen = new Set();

    return pages
        .filter(p => {
            if (!p.extract || !p.fullurl || seen.has(p.pageid)) {
                return false;
            }

            seen.add(p.pageid);
            return true;
        })
        .map(p => ({
            title: p.title,
            publisher: 'Wikipedia',
            url: p.fullurl,
            type: 'Reference excerpt — inspect context',
            excerpt: p.extract.slice(0, 12000)
        }));
}
