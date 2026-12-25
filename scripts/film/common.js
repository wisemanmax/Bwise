// Shared by the film scripts. build.sh starts both servers.
let playwright;
try {
  playwright = require('playwright');
} catch (e) {
  playwright = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
}
exports.chromium = playwright.chromium;
exports.SITE = process.env.FILM_SITE || 'http://localhost:8123/'; // the portfolio, being filmed
exports.FILM = process.env.FILM_STAGE || 'http://localhost:8131/'; // film.html and its footage
