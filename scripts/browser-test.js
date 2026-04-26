/**
 * Browser test: login and dashboard navigation check
 */
const puppeteer = require('puppeteer');

(async () => {
    const browser = await puppeteer.launch({
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();
    const consoleLogs = [];
    const consoleErrors = [];

    page.on('console', msg => {
        const type = msg.type();
        const text = msg.text();
        consoleLogs.push({ type, text });
        if (type === 'error') {
            consoleErrors.push(text);
        }
    });

    page.on('requestfailed', req => {
        consoleErrors.push('REQUEST FAILED: ' + req.url() + ' — ' + req.failure().errorText);
    });

    page.on('response', res => {
        if (res.status() === 404) {
            consoleLogs.push({ type: '404', text: res.url() });
        }
    });

    page.on('pageerror', err => {
        consoleErrors.push('PAGE ERROR: ' + err.message);
    });

    console.log('1. Navigating to http://localhost:3002...');
    await page.goto('http://localhost:3002', { waitUntil: 'networkidle0', timeout: 15000 });

    const title = await page.title();
    console.log('   Page title:', title);

    // Check login screen is visible
    const loginVisible = await page.$eval('#login-screen', el => !el.classList.contains('hidden')).catch(() => false);
    console.log('   Login screen visible:', loginVisible);

    console.log('\n2. Filling login form...');
    await page.type('#login-email', 'finance@cybersafekids.ie');
    await page.type('#login-password', 'grant2024');

    console.log('3. Clicking Sign In...');
    await page.click('#login-btn');

    // Wait a moment for navigation
    await new Promise(r => setTimeout(r, 2000));

    // Check if we're now on the dashboard/home
    const loginHidden = await page.$eval('#login-screen', el => el.classList.contains('hidden')).catch(() => null);
    const sidebarVisible = await page.$eval('#sidebar', el => !el.classList.contains('hidden')).catch(() => null);
    const mainVisible = await page.$eval('#main-content', el => !el.classList.contains('hidden')).catch(() => null);

    console.log('\n4. Post-login state:');
    console.log('   Login screen hidden:', loginHidden);
    console.log('   Sidebar visible:', sidebarVisible);
    console.log('   Main content visible:', mainVisible);

    // Check current view
    const mainContent = await page.$eval('#main-content', el => el.innerHTML.substring(0, 200)).catch(() => '');
    console.log('   Main content preview:', mainContent.replace(/\s+/g, ' ').trim());

    console.log('\n5. Console errors:');
    if (consoleErrors.length === 0) {
        console.log('   No errors!');
    } else {
        consoleErrors.forEach(e => console.log('   ERROR:', e));
    }

    console.log('\n6. All console logs:');
    consoleLogs.forEach(l => {
        if (l.type !== 'log' || l.text.includes('FundFlow') || l.text.includes('error') || l.text.includes('Error')) {
            console.log(`   [${l.type}] ${l.text}`);
        }
    });

    const success = loginHidden && sidebarVisible && mainVisible;
    console.log('\n=== RESULT:', success ? 'SUCCESS - Navigated to dashboard' : 'FAILED - Did not reach dashboard');

    await browser.close();
    process.exit(success ? 0 : 1);
})();
