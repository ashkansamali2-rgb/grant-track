'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT || '3002', 10);
const DB_PATH = path.join(__dirname, 'db.json');
const DATA_DB_PATH = path.join(__dirname, 'data', 'db.json');

const app = express();

app.use(express.json({ limit: '10mb' }));

// Serve static files from the project root (index.html, css/, js/, etc.)
app.use(express.static(__dirname, {
    index: 'index.html',
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
    }
}));

// POST /api/save — persist the database to disk
app.post('/api/save', (req, res) => {
    if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ error: 'Invalid data' });
    }
    try {
        const json = JSON.stringify(req.body, null, 2);
        fs.writeFileSync(DB_PATH, json);
        // Keep data/db.json in sync so the static fetch fallback works
        const dataDir = path.join(__dirname, 'data');
        if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(DATA_DB_PATH, json);
        res.json({ ok: true });
    } catch (e) {
        res.status(500).json({ error: 'Failed to save database' });
    }
});

// GET /api/data — load the database
app.get('/api/data', (req, res) => {
    try {
        const data = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
        res.json(data);
    } catch (e) {
        res.status(404).json({ error: 'Database not found' });
    }
});

app.listen(PORT, () => {
    console.log(`\n  FundFlow running at http://localhost:${PORT}\n`);
});
