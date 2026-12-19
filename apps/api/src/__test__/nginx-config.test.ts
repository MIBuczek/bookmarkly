import fs from 'fs';
import path from 'path';

const config = fs.readFileSync(path.join(__dirname, '../../nginx/default.conf'), 'utf8');

describe('Nginx configuration', () => {
  it('sets edge security headers and hides the server version', () => {
    expect(config).toContain('server_tokens off');
    expect(config).toContain(
      'add_header Strict-Transport-Security "max-age=15552000; includeSubDomains" always'
    );
    expect(config).toContain('add_header X-Content-Type-Options "nosniff" always');
    expect(config).toContain('add_header X-Frame-Options "DENY" always');
    expect(config).toContain('add_header Referrer-Policy "no-referrer" always');
  });

  it('limits request bodies and bounds upstream proxy timeouts', () => {
    expect(config).toContain('client_max_body_size 100k');
    expect(config).toContain('proxy_connect_timeout 5s');
    expect(config).toContain('proxy_send_timeout 30s');
    expect(config).toContain('proxy_read_timeout 30s');
  });
});
