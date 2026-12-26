// Steht im Image-Test für das Backend: Antwortet auf alles mit dem, was nginx weitergeleitet hat, und wie viele Bytes
// der Body hatte (Upload der Kontoauszüge). Liest ihn erst ganz, sonst bräche nginx beim Weiterleiten ab.
import { createServer } from 'node:http';

createServer((anfrage, antwort) => {
  let bytes = 0;
  anfrage.on('data', (teil) => (bytes += teil.length));
  anfrage.on('end', () => {
    antwort.writeHead(200, { 'Content-Type': 'application/json', 'X-Backend-Attrappe': 'ja' });
    antwort.end(
      JSON.stringify({
        methode: anfrage.method,
        pfad: anfrage.url,
        kopfzeilen: anfrage.headers,
        bytes,
      }),
    );
  });
}).listen(9000, '127.0.0.1');
