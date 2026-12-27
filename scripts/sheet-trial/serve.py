"""HTTPS for the private Drumlet sheet trial. No photo directory is served."""
import argparse
import base64
import json
import os
import re
import ssl
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path.home() / '.local/state/drumlet-0033-trial'
MAX_BODY = 16 * 1024 * 1024
PREFIX = 'data:image/jpeg;base64,'
TYPES = {'.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.wasm': 'application/wasm'}


def validate(data):
    if not isinstance(data, dict) or set(data) != {'timeMs', 'reading', 'corrections', 'photo'}:
        raise ValueError
    photo = data.pop('photo')
    if not isinstance(photo, str) or not photo.startswith(PREFIX):
        raise ValueError
    jpeg = base64.b64decode(photo[len(PREFIX):], validate=True)
    if len(jpeg) < 256 or not jpeg.startswith(b'\xff\xd8\xff') or not jpeg.endswith(b'\xff\xd9'):
        raise ValueError
    if type(data['timeMs']) is not int or data['timeMs'] < 0 or len(json.dumps(data)) > 128000:
        raise ValueError
    result, changes = data['reading'], data['corrections']
    if isinstance(result, str):
        if result not in ('missing', 'corner', 'code', 'quality', 'newer') or changes != []:
            raise ValueError
    else:
        if not isinstance(result, dict) or set(result) != {'setup', 'marks'}:
            raise ValueError
        setup, marks = result['setup'], result['marks']
        if set(setup) != {'paper', 'id', 'page', 'total', 'groove'} or setup['paper'] not in ('A4', 'Letter'):
            raise ValueError
        groove = setup['groove']
        if groove['v'] != 4 or type(groove['sp']) is not int or not isinstance(groove['t'], list):
            raise ValueError
        if not isinstance(marks, list) or not 0 < len(marks) == len(groove['t']) * groove['sp'] <= 800:
            raise ValueError
        for mark in marks:
            if set(mark) != {'hit', 'confidence'} or type(mark['hit']) is not bool or not 0 <= mark['confidence'] <= 1:
                raise ValueError
        if not isinstance(changes, list) or any(type(i) is not int or not 0 <= i < len(marks) for i in changes):
            raise ValueError
    return jpeg


class Trial(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(30)

    def log_message(self, *args):
        pass

    def reply(self, status, body=b'', mime='text/plain'):
        self.send_response(status)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Content-Type', mime)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy',
                         "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data: blob:; "
                         "frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        name = 'sheet-trial.html' if self.path == '/' else self.path.removeprefix('/')
        if name != 'sheet-trial.html' and not re.fullmatch(r'assets/[\w-]+\.(css|js|wasm)', name):
            return self.reply(404)
        path = ROOT / 'site' / name
        if not path.is_file() or path.is_symlink():
            return self.reply(404)
        self.reply(200, path.read_bytes(), TYPES[path.suffix])

    def do_POST(self):
        if self.path != '/trial':
            return self.reply(404)
        if self.headers.get('Origin') != 'https://' + self.headers.get('Host', ''):
            return self.reply(403)
        if self.headers.get('Content-Type') != 'application/json':
            return self.reply(415)
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= MAX_BODY or self.headers.get('Transfer-Encoding'):
                return self.reply(413)
            body = self.rfile.read(length)
            if len(body) != length:
                return self.reply(400)
            data = json.loads(body)
            jpeg = validate(data)
            metadata = json.dumps(data, allow_nan=False)
        except (ValueError, TypeError, KeyError, RecursionError):
            return self.reply(400)
        try:
            photos = ROOT / 'photos'
            photos.mkdir(mode=0o700, parents=True, exist_ok=True)
            folder = Path(tempfile.mkdtemp(dir=photos, prefix='scan-'))
            (folder / 'photo.jpg').write_bytes(jpeg)
            (folder / 'reading.json').write_text(metadata)
        except OSError:
            return self.reply(500)
        self.reply(201)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--host', default='0.0.0.0')
    parser.add_argument('--port', type=int, required=True)
    parser.add_argument('--cert', required=True)
    parser.add_argument('--key', required=True)
    args = parser.parse_args()
    os.umask(0o077)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(args.cert, args.key)
    with ThreadingHTTPServer((args.host, args.port), Trial) as server:
        server.socket = context.wrap_socket(server.socket, server_side=True)
        print('Serving paper grooves on', server.server_address, flush=True)
        server.serve_forever()
