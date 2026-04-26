# FundFlow - Setup & Running Instructions

## Quick Start

### Option 1: Run with Node.js (Recommended)

1. **Install Node.js** (if not already installed)
   - Download from https://nodejs.org/ (LTS version)

2. **Navigate to the project directory:**
   ```bash
   cd /Users/ashkansamali/granttrack
   ```

3. **Start the server:**
   ```bash
   node server.js
   ```

4. **Open in your browser:**
   ```
   http://localhost:3001
   ```

The server will display:
```
🚀 FundFlow is running at http://localhost:3001
📦 Serving files from /Users/ashkansamali/granttrack
Press Ctrl+C to stop the server
```

### Option 2: Run with npm

1. **Initialize npm (one-time):**
   ```bash
   cd /Users/ashkansamali/granttrack
   npm init -y
   ```

2. **Start the server:**
   ```bash
   npm start
   ```

### Option 3: Use Python's built-in server

```bash
cd /Users/ashkansamali/granttrack
python3 -m http.server 3001
```

Then open: `http://localhost:3001`

---

## Default Login Credentials

The app loads sample data from `data/db.json`. Check that file for:
- Test user accounts
- Sample projects and staff
- Example data

---

## Features Included

✅ **Trend Dashboard** - Chart.js visualizations
✅ **Recommendations Engine** - AI-powered insights
✅ **In-Kind Gift Valuation** - Document non-cash donations
✅ **Direct Mail ROI Tracker** - Campaign cost-to-revenue analysis
✅ **Succession Vault** - Dead man's switch for financial access
✅ **Chat System** - Team messaging & direct messages
✅ **Calendar Integration** - Google/Apple ready
✅ **Financial Reporting** - SORP compliance
✅ **Home Page** - Dedicated user dashboard
✅ **Dark Mode** - Beige & navy minimal design

---

## Project Structure

```
/Users/ashkansamali/granttrack/
├── index.html           # Main app entry point
├── server.js            # Node.js development server
├── package.json         # npm configuration
├── css/
│   └── style.css        # Styling (4,382 lines)
├── js/
│   └── app.js           # Application logic (10,127 lines)
├── data/
│   └── db.json          # Sample database
└── SETUP.md             # This file
```

---

## Browser Compatibility

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

---

## Data Storage

The app uses **localStorage** for data persistence:
- All changes are saved to browser storage
- Data persists between sessions
- No backend server required (unless you add one)

---

## Customization

### Change the Port

Edit `server.js` and change:
```javascript
const PORT = 3001;  // Change this number
```

### Add Database File Support

If you need to serve from `data/db.json`, it will be automatically loaded on app start.

---

## Troubleshooting

**Port 3001 already in use?**
```bash
# Find process using port 3001
lsof -i :3001

# Kill the process (replace PID with the process ID)
kill -9 <PID>
```

**CORS Issues?**
The server has CORS enabled by default for development.

**Page not loading?**
- Check browser console (F12) for errors
- Ensure `index.html`, `css/style.css`, and `js/app.js` exist
- Verify server is running: `http://localhost:3001` in browser

---

## Development Notes

- **No build step required** - Uses vanilla JavaScript
- **Chart.js CDN** - Visualizations loaded from CDN
- **localStorage API** - Data persists in browser
- **Minimal dependencies** - Pure HTML/CSS/JavaScript

---

For questions or issues, check the browser console (F12) for error messages.
