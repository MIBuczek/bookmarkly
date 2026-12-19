import swaggerJsdoc from 'swagger-jsdoc';
import fs from 'fs';
import path from 'path';
import swaggerOptions from '../config/swagger';

const swaggerSpec = swaggerJsdoc(swaggerOptions);
const outputPath = path.join(__dirname, '../../dist/swagger.json');

// Ensure dist exists
if (!fs.existsSync(path.join(__dirname, '../../dist'))) {
  fs.mkdirSync(path.join(__dirname, '../../dist'));
}

fs.writeFileSync(outputPath, JSON.stringify(swaggerSpec, null, 2));
console.info(`✅ Swagger specification generated at: ${outputPath}`);
