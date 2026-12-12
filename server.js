import {enrich} from './local-nlp.js';
import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import Parser from 'rss-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { assess, rankNews } from './verify.js';
import { searchReference } from './reference.js';
import { searchWikipedia } from './wikipedia.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(express.json({ limit: '16kb' }));

app.use('/api', rateLimit({
    windowMs: 60000,
    limit: 60
}));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, 'public');

app.use(express.static(publicDir));

app.get('/', (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
});

// MongoDB connection
try {
    await mongoose.connect(
        process.env.MONGODB_URI ||
        'mongodb://127.0.0.1:27017/nocap'
    );

    console.log('MongoDB connected successfully');

} catch (error) {
    console.error('MongoDB connection failed:', error.message);
    process.exit(1);
}

// Database models
const Report = mongoose.model(
    'Report',
    new mongoose.Schema({
        claim: String,
        verdict: String,
        score: Number,
        matches: Array,
        references: Array,
        links: Array,
        evidence: { supporting: Array, contradicting: Array, related: Array },
        method: String,
        explanation: String,
        warnings: [String]
    }, { timestamps: true })
);

const Bookmark = mongoose.model(
    'Bookmark',
    new mongoose.Schema({
        owner: String,
        title: String,
        url: String
    }, { timestamps: true })
);

// RSS configuration
const parser = new Parser({
    timeout: 20000,
    headers: {
        'User-Agent': 'Mozilla/5.0',
        'Accept': 'application/rss+xml, application/xml, text/xml'
    }
});

// Supported languages
const langs = {
    en: 'IN',
    te: 'IN',
    hi: 'IN',
    ta: 'IN',
    kn: 'IN',
    ml: 'IN'
};

// Regional category translations
const categories = {
    en: {
        technology: 'technology',
        sports: 'sports',
        business: 'business',
        entertainment: 'entertainment',
        science: 'science',
        health: 'health',
        education: 'education'
    },

    te: {
        technology: 'టెక్నాలజీ',
        sports: 'క్రీడలు',
        business: 'వ్యాపారం',
        entertainment: 'సినిమా',
        science: 'విజ్ఞానం',
        health: 'ఆరోగ్యం',
        education: 'విద్య'
    },

    hi: {
        technology: 'तकनीक',
        sports: 'खेल',
        business: 'व्यापार',
        entertainment: 'मनोरंजन',
        science: 'विज्ञान',
        health: 'स्वास्थ्य',
        education: 'शिक्षा'
    },

    ta: {
        technology: 'தொழில்நுட்பம்',
        sports: 'விளையாட்டு',
        business: 'வணிகம்',
        entertainment: 'சினிமா',
        science: 'அறிவியல்',
        health: 'ஆரோக்கியம்',
        education: 'கல்வி'
    },

    kn: {
        technology: 'ತಂತ್ರಜ್ಞಾನ',
        sports: 'ಕ್ರೀಡೆ',
        business: 'ವ್ಯಾಪಾರ',
        entertainment: 'ಸಿನಿಮಾ',
        science: 'ವಿಜ್ಞಾನ',
        health: 'ಆರೋಗ್ಯ',
        education: 'ಶಿಕ್ಷಣ'
    },

    ml: {
        technology: 'സാങ്കേതികവിദ്യ',
        sports: 'കായികം',
        business: 'വ്യാപാരം',
        entertainment: 'സിനിമ',
        science: 'ശാസ്ത്രം',
        health: 'ആരോഗ്യം',
        education: 'വിദ്യാഭ്യാസം'
    }
};

const cache = new Map();

// Convert RSS articles into JSON
function formatNews(feed, limit = 40) {
    return (feed.items || [])
        .filter(item => item.title && item.link)
        .slice(0, limit)
        .map(item => ({
            title: item.title,
            url: item.link,
            date: item.pubDate || item.isoDate || null,
            source: item.creator || item.source?.title || ''
        }));
}

// =====================================
// DAILY NEWS API
// =====================================

app.get('/api/news', async (req, res) => {

    const lang = Object.hasOwn(langs, req.query.lang)
        ? req.query.lang
        : 'en';

    const region = langs[lang];

    const cat = Object.hasOwn(
        categories[lang],
        req.query.cat
    ) ? req.query.cat : '';

    const key = `${lang}:${cat}`;

    try {

        const cached = cache.get(key);

        if (
            cached &&
            Date.now() - cached.time < 300000
        ) {
            return res.json(cached.data);
        }

        const params = new URLSearchParams({
            hl: lang === 'en' ? 'en-IN' : lang,
            gl: region,
            ceid: `${region}:${lang}`
        });

        let url = 'https://news.google.com/rss';

        if (cat) {
            url += '/search';
            params.set('q', categories[lang][cat]);
        }

        url += '?' + params.toString();

        console.log('Fetching news:', url);

        const feed = await parser.parseURL(url);
        const data = formatNews(feed);

        if (!data.length) {
            throw new Error('No news articles returned');
        }

        cache.set(key, {
            time: Date.now(),
            data
        });

        return res.json(data);

    } catch (error) {

        console.error('News provider error:', error.message);

        // Return previously cached news if available
        if (cache.has(key)) {
            res.set('X-News-Stale', 'true');
            return res.json(cache.get(key).data);
        }

        // Fallback to Google News search
        try {

            const fallbackQueries = {
                en: 'latest India news',
                te: 'తాజా వార్తలు',
                hi: 'ताजा समाचार',
                ta: 'சமீபத்திய செய்திகள்',
                kn: 'ಇತ್ತೀಚಿನ ಸುದ್ದಿ',
                ml: 'പുതിയ വാർത്തകൾ'
            };

            const query = cat
                ? categories[lang][cat]
                : fallbackQueries[lang];

            const params = new URLSearchParams({
                q: query,
                hl: lang === 'en' ? 'en-IN' : lang,
                gl: region,
                ceid: `${region}:${lang}`
            });

            const feed = await parser.parseURL(
                'https://news.google.com/rss/search?' +
                params.toString()
            );

            const data = formatNews(feed);

            if (!data.length) {
                throw new Error('Fallback returned no articles');
            }

            cache.set(key, {
                time: Date.now(),
                data
            });

            return res.json(data);

        } catch (fallbackError) {

            console.error(
                'Fallback news error:',
                fallbackError.message
            );

            return res.status(502).json({
                error: 'News provider unavailable. Try again later.'
            });
        }
    }
});

// =====================================
// FACT CHECK SEARCH QUERIES
// =====================================

function generateQueries(claim) {

    const stopWords = new Set([
        'a', 'an', 'the', 'is', 'are', 'was',
        'were', 'that', 'this', 'will', 'be',
        'of', 'in', 'on', 'to', 'with',
        'for', 'has', 'have', 'had', 'and'
    ]);

    const words = claim
        .toLowerCase()
        .match(/[\p{L}\p{M}\p{N}]+/gu) || [];

    const keywords = words.filter(
        word => !stopWords.has(word)
    );

    return [...new Set([
        claim,
        keywords.join(' '),
        keywords.slice(0, 6).join(' ')
    ])].filter(query => query.length >= 8);
}

// =====================================
// GOOGLE FACT CHECK API
// =====================================

async function searchFactChecks(claim) {

    const apiKey = process.env.GOOGLE_FACT_CHECK_KEY;

    if (!apiKey) {
        return {
            items: [],
            warnings: [
                'Google Fact Check API key not configured.'
            ]
        };
    }

    const queries = generateQueries(claim);
    const items = [];
    const warnings = [];
    const seen = new Set();

    for (const query of queries) {

        try {

            const params = new URLSearchParams({
                query,
                key: apiKey,
                pageSize: '20'
            });

            const response = await fetch(
                'https://factchecktools.googleapis.com/v1alpha1/claims:search?' +
                params.toString(),
                {
                    signal: AbortSignal.timeout(12000)
                }
            );

            if (!response.ok) {
                throw new Error(
                    `Fact Check API HTTP ${response.status}`
                );
            }

            const data = await response.json();

            for (const entry of data.claims || []) {

                for (const review of entry.claimReview || []) {

                    const id = `${entry.text}:${review.url}`;

                    if (seen.has(id)) {
                        continue;
                    }

                    seen.add(id);

                    items.push({
                        claim: entry.text,
                        rating: review.textualRating || '',
                        publisher: review.publisher?.name || '',
                        url: review.url,
                        date: review.reviewDate
                    });
                }
            }

        } catch (error) {

            console.error(
                'Fact Check API error:',
                error.message
            );

            warnings.push(
                'Fact-check search failed: ' + error.message
            );

            if (/HTTP (400|401|403|429)/.test(error.message)) {
                break;
            }
        }
    }

    console.log('Published fact checks found:', items.length);

    return {
        items,
        warnings: [...new Set(warnings)]
    };
}

// =====================================
// RELATED NEWS SEARCH
// =====================================

async function searchRelatedNews(claim) {

    const links = [];
    const seen = new Set();

    const queries = [
        claim,
        claim + ' fact check'
    ];

    for (const query of queries) {

        try {

            const params = new URLSearchParams({
                q: query
            });

            const feed = await parser.parseURL(
                'https://news.google.com/rss/search?' +
                params.toString()
            );

            for (const article of feed.items || []) {

                if (!article.title || !article.link) {
                    continue;
                }

                if (seen.has(article.link)) {
                    continue;
                }

                seen.add(article.link);

                links.push({
                    title: article.title,
                    url: article.link,
                    date: article.pubDate || null
                });
            }

        } catch (error) {

            console.error(
                'Related news error:',
                error.message
            );
        }
    }

    return links.slice(0, 16);
}

// =====================================
// MAIN VERIFICATION API
// =====================================

app.post('/api/check', async (req, res) => {

    try {

        const claim = String(
            req.body?.claim || ''
        ).trim();

        if (claim.length < 8 || claim.length > 500) {

            return res.status(400).json({
                error: 'Enter a claim of 8–500 characters.'
            });
        }

        console.log('Checking submitted claim');

        const [factChecks, rawLinks, references] = await Promise.all([
            searchFactChecks(claim),
            searchRelatedNews(claim),
            Promise.all([searchReference(claim).catch(() => []), searchWikipedia(claim).catch(() => [])]).then(x => x.flat())
        ]);
        const links = rankNews(claim, rawLinks);

        const warnings = [...factChecks.warnings];

        if (!factChecks.items.length) {
            warnings.push(
                'No published fact-check results found for this claim.'
            );
        }

        if (!links.length) {
            warnings.push(
                'No relevant news headlines were retrieved.'
            );
        }

        // Evaluate published fact-check evidence
        let result = assess(
            claim,
            factChecks.items,
            links, references
        );

        result = await enrich(result, claim);
        warnings.push(...(result.warnings || []));
        if (result.verdict === 'Unverified' &&
            factChecks.items.length > 0) {

            warnings.push(
                'Published reviews were found, but no conclusive matching verdict was available.'
            );
        }

        // Store verification report
        const doc = await Report.create({
            claim,
            ...result,
            links,
            warnings
        });

        console.log('Verdict:', result.verdict);
        console.log('Score:', result.score);

        return res.json({
            ...doc.toObject(),
            warnings
        });

    } catch (error) {

        console.error(
            'Verification error:',
            error.message
        );

        return res.status(500).json({
            error: 'Verification failed. Please retry.'
        });
    }
});

// =====================================
// SAVED VERIFICATION REPORT
// =====================================

app.get('/api/report/:id', async (req, res) => {

    try {

        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.sendStatus(404);
        }

        const report = await Report.findById(
            req.params.id
        );

        if (!report) {
            return res.sendStatus(404);
        }

        return res.json(report);

    } catch (error) {

        console.error('Report error:', error.message);

        return res.status(500).json({
            error: 'Unable to retrieve report.'
        });
    }
});

// =====================================
// SERVER ERROR HANDLER
// =====================================

app.use((err, req, res, next) => {

    console.error('Server error:', err.message);

    res.status(500).json({
        error: 'Request failed. Please retry.'
    });
});

// Start server
app.listen(PORT, () => {

    console.log('--------------------------------');
    console.log('NoCap server started');
    console.log(`Website: http://localhost:${PORT}`);
    console.log('MongoDB: Connected');

    console.log(
        'Fact Check API:',
        process.env.GOOGLE_FACT_CHECK_KEY
            ? 'Key configured'
            : 'Not configured'
    );

    console.log('--------------------------------');
});
