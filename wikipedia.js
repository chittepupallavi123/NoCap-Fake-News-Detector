
import { parseEvent } from './factual.js';

export async function searchWikipedia(claim) {
    const base = 'https://en.wikipedia.org/w/api.php';

    const parsed = parseEvent(claim);

    const query = parsed
        ? `${parsed.entity} ${
            parsed.event === 'birth'
                ? 'biography'
                : parsed.event
        }`
        : claim;

    const params = new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrsearch: query,
        gsrlimit: '10',
        prop: 'extracts|info',
        explaintext: '1',
        exlimit: 'max',
        inprop: 'url',
        format: 'json'
    });

    const response = await fetch(
        base + '?' + params,
        {
            signal: AbortSignal.timeout(15000),
            headers: {
                'User-Agent':
                    'NoCapStudentProject/5.0 (educational project)'
            }
        }
    );

    if (!response.ok) {
        throw new Error('Wikipedia unavailable');
    }

    const data = await response.json();

    return Object.values(data.query?.pages || {})
        .filter(p => p.extract && p.fullurl)
        .sort((a, b) => a.index - b.index)
        .map(p => ({
            title: p.title,
            publisher: 'Wikipedia',
            url: p.fullurl,
            type: 'Reference excerpt — inspect context',
            excerpt: p.extract.slice(0, 12000)
        }));
}
