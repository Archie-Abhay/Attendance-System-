const http = require('http');

function get(path) {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:3000' + path, res => {
      let raw = '';
      res.on('data', chunk => raw += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: raw }));
    }).on('error', reject);
  });
}

async function run() {
  const landing = await get('/');
  console.log('Landing Status:', landing.status);
  console.log('Has REC Bijnor:', landing.body.includes('REC Bijnor'));
  console.log('Has Pitch Deck:', landing.body.includes('Pitch Deck'));
  console.log('Has User Login:', landing.body.includes('User Login'));
  console.log('Has Business Model:', landing.body.includes('Business Model'));
  console.log('Has Institute Login:', landing.body.includes('Institute Login'));
  console.log('Has CampusX:', landing.body.includes('CampusX'));
}

run().catch(console.error);
