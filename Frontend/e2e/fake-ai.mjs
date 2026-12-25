// Stands in for the AI provider: always returns the same inspection wording.
import { createServer } from 'node:http';

const content = JSON.stringify({
  englishGeneralText: 'General Notes\nThe property is tidy (E2E record).',
  englishTenantText: 'Please clean the oven.',
  englishLandlordText: 'The tap needs a new washer.',
  chineseReferenceText: '房屋整洁。',
  summary: 'E2E summary',
});

createServer((request, response) => {
  request.resume();
  request.on('end', () => {
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
}).listen(Number(process.argv[2]), '127.0.0.1');
